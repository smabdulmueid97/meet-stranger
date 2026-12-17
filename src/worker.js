import { cleanMessage, GENDERS, pickMatch } from "./rules.js";

function send(socket, data) {
  try {
    socket.send(JSON.stringify(data));
  } catch {
    // Socket already closed. Cleanup runs on close.
  }
}

export class Matchmaker {
  constructor() {
    this.waiting = [];
    this.people = new Map();
  }

  async fetch(request) {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("WebSocket only", { status: 426 });
    }
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();
    const person = {
      id: crypto.randomUUID(),
      socket: server,
      gender: null,
      country: null,
      partnerId: null,
      joined: false,
      blocked: new Set(),
    };
    this.people.set(person.id, person);
    server.addEventListener("message", (event) => this.onMessage(person, event.data));
    server.addEventListener("close", () => this.leave(person, true));
    server.addEventListener("error", () => this.leave(person, true));
    return new Response(null, { status: 101, webSocket: client });
  }

  onMessage(person, raw) {
    let data;
    try {
      data = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (data.type === "join") return this.join(person, data);
    if (!person.joined) return;
    if (data.type === "message") return this.relay(person, data.text, data.id);
    if (data.type === "reaction") return this.relayReaction(person, data);
    if (data.type === "typing") return this.relayTyping(person, Boolean(data.typing));
    if (data.type === "seen") return this.relaySeen(person);
    if (data.type === "active") return this.relayActive(person, Boolean(data.active));
    if (data.type === "skip") return this.skip(person);
    if (data.type === "report") return this.report(person);
  }

  join(person, data) {
    const gender = String(data.gender || "").toLowerCase();
    const country = String(data.country || "").trim().slice(0, 60);
    if (!GENDERS.includes(gender) || !country || data.adult !== true) {
      send(person.socket, { type: "error", message: "Add gender, country and confirm 18 plus." });
      return;
    }
    person.gender = gender;
    person.country = country;
    person.joined = true;
    this.broadcastOnline();
    this.queue(person);
  }

  queue(person) {
    this.removeWaiting(person.id);
    person.partnerId = null;
    person.queuedAt = Date.now();
    const eligible = this.waiting.filter((item) => !person.blocked.has(item.id) && !item.blocked.has(person.id));
    const match = pickMatch(eligible, person);
    if (!match) {
      this.waiting.push(person);
      send(person.socket, { type: "waiting" });
      setTimeout(() => this.fallbackMatch(person), 800);
      return;
    }
    this.removeWaiting(match.id);
    person.partnerId = match.id;
    match.partnerId = person.id;
    send(person.socket, { type: "matched", strangerCountry: match.country, strangerGender: match.gender });
    send(match.socket, { type: "matched", strangerCountry: person.country, strangerGender: person.gender });
  }

  fallbackMatch(person) {
    if (person.partnerId || !this.waiting.includes(person)) return;
    const eligible = this.waiting.filter(
      (item) => item.id !== person.id && !person.blocked.has(item.id) && !item.blocked.has(person.id),
    );
    const match = pickMatch(eligible, person, true);
    if (!match) return;
    this.removeWaiting(person.id);
    this.removeWaiting(match.id);
    person.partnerId = match.id;
    match.partnerId = person.id;
    send(person.socket, { type: "matched", strangerCountry: match.country, strangerGender: match.gender });
    send(match.socket, { type: "matched", strangerCountry: person.country, strangerGender: person.gender });
  }

  relay(person, text, id) {
    const partner = this.people.get(person.partnerId);
    if (!partner) {
      send(person.socket, { type: "error", message: "No stranger connected yet." });
      return;
    }
    const clean = cleanMessage(text);
    if (!clean.ok) {
      send(person.socket, { type: "blocked", message: "Links are not allowed here." });
      return;
    }
    send(partner.socket, { type: "message", text: clean.value, id: String(id || "").slice(0, 80) });
    send(person.socket, { type: "delivered" });
  }

  relayReaction(person, data) {
    const partner = this.people.get(person.partnerId);
    const allowed = ["❤️", "😂", "😮", "😢", "🙏", "👍"];
    if (!partner || !allowed.includes(data.emoji)) return;
    send(partner.socket, { type: "reaction", messageId: String(data.messageId || "").slice(0, 80), emoji: data.emoji });
  }

  relayTyping(person, typing) {
    const partner = this.people.get(person.partnerId);
    if (partner) send(partner.socket, { type: "typing", typing });
  }

  relaySeen(person) {
    const partner = this.people.get(person.partnerId);
    if (partner) send(partner.socket, { type: "seen" });
  }

  relayActive(person, active) {
    const partner = this.people.get(person.partnerId);
    if (partner) send(partner.socket, { type: "active", active });
  }

  skip(person) {
    const partner = this.people.get(person.partnerId);
    person.partnerId = null;
    if (partner) {
      partner.partnerId = null;
      send(partner.socket, { type: "stranger_left" });
      this.queue(partner);
    }
    this.queue(person);
  }

  report(person) {
    const partner = this.people.get(person.partnerId);
    if (partner) {
      person.blocked.add(partner.id);
      partner.blocked.add(person.id);
    }
    person.partnerId = null;
    if (partner) {
      partner.partnerId = null;
      send(partner.socket, { type: "stranger_left" });
      this.queue(partner);
    }
    send(person.socket, { type: "reported" });
    this.queue(person);
  }

  leave(person, notify) {
    this.removeWaiting(person.id);
    const partner = this.people.get(person.partnerId);
    this.people.delete(person.id);
    this.broadcastOnline();
    if (partner && notify) {
      partner.partnerId = null;
      send(partner.socket, { type: "stranger_left" });
      this.queue(partner);
    }
  }

  broadcastOnline() {
    const count = [...this.people.values()].filter((item) => item.joined).length;
    for (const item of this.people.values()) {
      if (item.joined) send(item.socket, { type: "online", count });
    }
  }

  removeWaiting(id) {
    this.waiting = this.waiting.filter((item) => item.id !== id);
  }
}

export default {
  async fetch(request, env) {
    const host = new URL(request.url).hostname;
    if (host === "meet.nemonit.com") {
      return Response.redirect("https://2stranger.meet.nemonit.com/", 301);
    }
    const url = new URL(request.url);
    if (url.pathname === "/geo") {
      const code = request.cf && request.cf.country ? request.cf.country : "";
      return Response.json({ countryCode: code }, { headers: { "cache-control": "no-store" } });
    }
    if (url.pathname === "/ws") {
      const id = env.MATCHMAKER.idFromName("global");
      return env.MATCHMAKER.get(id).fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};
