const $ = (id) => document.getElementById(id);
const setup = $("setup");
const chat = $("chat");
const messages = $("messages");
let socket = null;
let matched = false;
let typingTimer = null;
let pendingSeen = false;

const fallbackCountries = ["Bangladesh", "India", "Pakistan", "Nepal", "Sri Lanka", "Malaysia", "Indonesia", "Philippines", "Thailand", "Vietnam", "Singapore", "United States", "United Kingdom", "Canada", "Australia", "New Zealand", "Germany", "France", "Italy", "Spain", "Netherlands", "United Arab Emirates", "Saudi Arabia", "Qatar", "Kuwait", "Oman", "Bahrain", "Turkey", "Egypt", "Nigeria", "Kenya", "South Africa", "Brazil", "Mexico", "Japan", "South Korea", "China"];

function fillCountries() {
  const select = $("country");
  select.innerHTML = '<option value="">Select country</option>';
  let names = fallbackCountries;
  try {
    const codes = Intl.supportedValuesOf("region");
    const display = new Intl.DisplayNames(["en"], { type: "region" });
    names = codes.map((code) => display.of(code)).filter(Boolean).sort();
  } catch {
    // Older browser. Use the short list above.
  }
  for (const name of names) {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    select.appendChild(option);
  }
}

const FLAGS = {"Bangladesh":"🇧🇩","India":"🇮🇳","Pakistan":"🇵🇰","Nepal":"🇳🇵","Sri Lanka":"🇱🇰","Malaysia":"🇲🇾","Indonesia":"🇮🇩","Philippines":"🇵🇭","Thailand":"🇹🇭","Vietnam":"🇻🇳","Singapore":"🇸🇬","United States":"🇺🇸","United Kingdom":"🇬🇧","Canada":"🇨🇦","Australia":"🇦🇺","New Zealand":"🇳🇿","Germany":"🇩🇪","France":"🇫🇷","Italy":"🇮🇹","Spain":"🇪🇸","Netherlands":"🇳🇱","United Arab Emirates":"🇦🇪","Saudi Arabia":"🇸🇦","Qatar":"🇶🇦","Kuwait":"🇰🇼","Oman":"🇴🇲","Bahrain":"🇧🇭","Turkey":"🇹🇷","Türkiye":"🇹🇷","Egypt":"🇪🇬","Nigeria":"🇳🇬","Kenya":"🇰🇪","South Africa":"🇿🇦","Brazil":"🇧🇷","Mexico":"🇲🇽","Japan":"🇯🇵","South Korea":"🇰🇷","China":"🇨🇳"};
function flagFor(country){return FLAGS[country] || "🌍";}

function setActive(text, away) {
  const el = $("activeState");
  el.textContent = text;
  el.classList.toggle("away", Boolean(away));
}
function markReceipt(text) {
  document.querySelectorAll(".seen").forEach((item) => item.remove());
  const item = document.createElement("div");
  item.className = "seen";
  item.textContent = text;
  messages.appendChild(item);
  messages.scrollTop = messages.scrollHeight;
}
function addMessage(text, kind) {
  const item = document.createElement("div");
  item.className = "msg " + kind;
  item.textContent = text;
  messages.appendChild(item);
  messages.scrollTop = messages.scrollHeight;
}

function hasLink(text) {
  return /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|co|me|app|dev|xyz|info|site|online|link|gg|tv|bd|in|pk|uk|us)\b|\b\S+@\S+\.\S+\b)/i.test(text);
}

function send(data) {
  if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data));
}

function start() {
  const gender = $("gender").value;
  const country = $("country").value;
  const adult = $("adult").checked;
  if (!gender || !country || !adult) {
    $("setupError").textContent = "Add gender, country and confirm 18 plus.";
    return;
  }
  $("setupError").textContent = "";
  setup.classList.add("hidden");
  chat.classList.remove("hidden");
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  socket = new WebSocket(protocol + "//" + location.host + "/ws");
  socket.addEventListener("open", () => {
    send({ type: "join", gender, country, adult });
  });
  socket.addEventListener("message", (event) => onServer(JSON.parse(event.data)));
  socket.addEventListener("close", () => {
    matched = false;
    $("strangerTitle").textContent = "Disconnected";
    $("strangerMeta").textContent = "Refresh to start again.";
  });
  socket.addEventListener("error", () => {
    $("chatError").textContent = "Connection failed. Refresh and try again.";
  });
}

function onServer(data) {
  if (data.type === "waiting") {
    matched = false;
    $("strangerTitle").textContent = "Finding a stranger";
    $("strangerMeta").textContent = "Waiting for opposite gender";
    setActive("Searching", true);
    addMessage("Waiting for a stranger.", "system");
  }
  if (data.type === "matched") {
    matched = true;
    $("strangerTitle").textContent = "Chatting with a stranger";
    $("strangerMeta").textContent = flagFor(data.strangerCountry) + " From " + data.strangerCountry;
    messages.innerHTML = "";
    addMessage("Connected to a stranger " + flagFor(data.strangerCountry), "system");
    setActive("Active now", false);
    send({ type: "active", active: !document.hidden });
    $("text").focus();
  }
  if (data.type === "delivered") markReceipt("Delivered");
  if (data.type === "seen") markReceipt("Seen");
  if (data.type === "active") setActive(data.active ? "Active now" : "Away", !data.active);
  if (data.type === "online") $("onlineCount").textContent = Number(data.count || 0).toLocaleString("en-GB");
  if (data.type === "message") { addMessage(data.text, "theirs"); if (!document.hidden) send({ type: "seen" }); else pendingSeen = true; }
  if (data.type === "typing") $("typing").textContent = data.typing ? "● ● ●  Stranger is typing" : ""; if(data.typing) $("strangerTitle").textContent = "Stranger is typing..."; else if(matched) $("strangerTitle").textContent = "Chatting with a stranger";
  if (data.type === "stranger_left") {
    matched = false;
    $("typing").textContent = "";
    addMessage("Stranger left. Finding a new stranger.", "system");
    setActive("Searching", true);
  }
  if (data.type === "reported") addMessage("Reported. Finding a new stranger.", "system");
  if (data.type === "blocked" || data.type === "error") $("chatError").textContent = data.message;
}

$("start").addEventListener("click", start);
$("skip").addEventListener("click", () => {
  messages.innerHTML = "";
  $("chatError").textContent = "";
  send({ type: "skip" });
});
$("report").addEventListener("click", () => {
  messages.innerHTML = "";
  send({ type: "report" });
});
$("composer").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = $("text").value.trim();
  if (!text) return;
  if (!matched) {
    $("chatError").textContent = "Wait for a stranger first.";
    return;
  }
  if (hasLink(text)) {
    $("chatError").textContent = "Links are not allowed here.";
    return;
  }
  $("chatError").textContent = "";
  addMessage(text, "mine");
  send({ type: "message", text });
  send({ type: "typing", typing: false });
  $("text").value = "";
});
$("text").addEventListener("input", () => {
  send({ type: "typing", typing: true });
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => send({ type: "typing", typing: false }), 900);
});

document.addEventListener("visibilitychange", () => {
  send({ type: "active", active: !document.hidden });
  if (!document.hidden && pendingSeen) {
    pendingSeen = false;
    send({ type: "seen" });
  }
});
setInterval(() => send({ type: "active", active: !document.hidden }), 15000);
fillCountries();

// Games inside chat
let myRps = null;
let theirRps = null;
let wyrMine = null;
let wyrTheirs = null;
let tttBoard = Array(9).fill("");
let tttMine = "X";
let tttTurn = "X";
const WYR = [
  ["A: Live by the sea", "B: Live in the mountains"],
  ["A: Always early", "B: Always relaxed"],
  ["A: Tea every morning", "B: Coffee every morning"],
  ["A: Travel the world", "B: Build a dream home"],
  ["A: Read minds", "B: Fly"],
  ["A: Summer forever", "B: Winter forever"],
];
function gameSend(game) { send({ type: "game", game }); }
function rpsResult() {
  if (!myRps || !theirRps) return;
  let text = "Draw. Both picked " + myRps + ".";
  const wins = { rock: "scissors", paper: "rock", scissors: "paper" };
  if (wins[myRps] === theirRps) text = "You win. " + myRps + " beats " + theirRps + ".";
  if (wins[theirRps] === myRps) text = "Stranger wins. " + theirRps + " beats " + myRps + ".";
  $("gameResult").textContent = text;
  myRps = null; theirRps = null;
}
function wyrResult() {
  if (wyrMine && wyrTheirs) $("wyrResult").textContent = "You picked " + wyrMine + ". Stranger picked " + wyrTheirs + ".";
}
function tttWinner() {
  const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  for (const [a,b,c] of lines) if (tttBoard[a] && tttBoard[a] === tttBoard[b] && tttBoard[a] === tttBoard[c]) return tttBoard[a];
  return tttBoard.every(Boolean) ? "draw" : null;
}
function drawTtt() {
  const box = $("ttt");
  box.innerHTML = "";
  tttBoard.forEach((value, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = value;
    button.addEventListener("click", () => {
      if (value || tttTurn !== tttMine || tttWinner()) return;
      tttBoard[index] = tttMine;
      tttTurn = tttMine === "X" ? "O" : "X";
      gameSend({ kind: "ttt_move", index, mark: tttMine });
      drawTtt();
    });
    box.appendChild(button);
  });
  const winner = tttWinner();
  $("tttResult").textContent = winner === "draw" ? "Draw." : winner ? winner + " wins." : "Turn: " + tttTurn + ". You are " + tttMine + ".";
}
function onGame(game) {
  $("games").classList.remove("hidden");
  if (game.kind === "rps") { theirRps = game.choice; $("gameResult").textContent = "Stranger picked. Your turn."; rpsResult(); }
  if (game.kind === "wyr_new") { $("wyrText").textContent = game.a + "  |  " + game.b; wyrMine = null; wyrTheirs = null; $("wyrResult").textContent = ""; }
  if (game.kind === "wyr_vote") { wyrTheirs = game.vote; wyrResult(); }
  if (game.kind === "ttt_start") { tttBoard = Array(9).fill(""); tttMine = "O"; tttTurn = "X"; drawTtt(); }
  if (game.kind === "ttt_move" && !tttBoard[game.index]) { tttBoard[game.index] = game.mark; tttTurn = game.mark === "X" ? "O" : "X"; drawTtt(); }
}
const oldOnServer = onServer;
onServer = function(data) {
  if (data.type === "game") { onGame(data.game); return; }
  oldOnServer(data);
};
$("gamesBtn").addEventListener("click", () => $("games").classList.toggle("hidden"));
$("closeGames").addEventListener("click", () => $("games").classList.add("hidden"));
document.querySelectorAll("[data-rps]").forEach((button) => button.addEventListener("click", () => {
  myRps = button.dataset.rps;
  $("gameResult").textContent = "You picked " + myRps + ". Waiting for stranger.";
  gameSend({ kind: "rps", choice: myRps });
  rpsResult();
}));
$("wyrNew").addEventListener("click", () => {
  const pair = WYR[Math.floor(Math.random() * WYR.length)];
  $("wyrText").textContent = pair[0] + "  |  " + pair[1];
  wyrMine = null; wyrTheirs = null; $("wyrResult").textContent = "";
  gameSend({ kind: "wyr_new", a: pair[0], b: pair[1] });
});
$("wyrA").addEventListener("click", () => { wyrMine = "A"; gameSend({ kind: "wyr_vote", vote: "A" }); wyrResult(); });
$("wyrB").addEventListener("click", () => { wyrMine = "B"; gameSend({ kind: "wyr_vote", vote: "B" }); wyrResult(); });
$("tttStart").addEventListener("click", () => {
  tttBoard = Array(9).fill(""); tttMine = "X"; tttTurn = "X";
  gameSend({ kind: "ttt_start" });
  drawTtt();
});
drawTtt();
