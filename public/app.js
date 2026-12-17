const $ = (id) => document.getElementById(id);
const setup = $("setup");
const chat = $("chat");
const messages = $("messages");
let socket = null;
let matched = false;
let typingTimer = null;
let pendingSeen = false;
let ownCountryName = "";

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
function genderIcon(gender){return gender === "female" ? "♀" : gender === "male" ? "♂" : "";}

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
const REACTIONS = ["❤️", "😂", "😮", "😢", "🙏", "👍"];
function setReaction(messageId, emoji) {
  const item = messages.querySelector('[data-message-id="' + CSS.escape(messageId) + '"]');
  if (!item) return;
  let badge = item.querySelector(".reaction");
  if (!badge) {
    badge = document.createElement("span");
    badge.className = "reaction";
    item.appendChild(badge);
  }
  badge.textContent = emoji;
  item.classList.add("has-reaction");
}
function showReactionPicker(item) {
  document.querySelectorAll(".reaction-picker").forEach((el) => el.remove());
  const picker = document.createElement("div");
  picker.className = "reaction-picker";
  for (const emoji of REACTIONS) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = emoji;
    button.addEventListener("click", () => {
      setReaction(item.dataset.messageId, emoji);
      send({ type: "reaction", messageId: item.dataset.messageId, emoji });
      picker.remove();
    });
    picker.appendChild(button);
  }
  document.body.appendChild(picker);
  const rect = item.getBoundingClientRect();
  picker.style.left = Math.max(8, Math.min(rect.left, innerWidth - picker.offsetWidth - 8)) + "px";
  picker.style.top = Math.max(8, rect.top - picker.offsetHeight - 8) + "px";
  setTimeout(() => document.addEventListener("click", () => picker.remove(), { once: true }), 0);
}
function addMessage(text, kind, id) {
  const item = document.createElement("div");
  item.className = "msg " + kind;
  item.textContent = text;
  if (id && kind !== "system") {
    item.dataset.messageId = id;
    let pressTimer = null;
    item.addEventListener("click", () => showReactionPicker(item));
    item.addEventListener("touchstart", () => { pressTimer = setTimeout(() => showReactionPicker(item), 450); }, { passive: true });
    item.addEventListener("touchend", () => clearTimeout(pressTimer));
  }
  messages.appendChild(item);
  messages.scrollTop = messages.scrollHeight;
  return item;
}

function hasLink(text) {
  return /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|co|me|app|dev|xyz|info|site|online|link|gg|tv|bd|in|pk|uk|us)\b|\b\S+@\S+\.\S+\b)/i.test(text);
}

function send(data) {
  if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data));
}

const PROFILE_KEY = "meetStrangerProfile";
function saveProfile(gender, country, adult) {
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify({ gender, country, adult })); } catch {}
}
function loadProfile() {
  try {
    const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null");
    if (!saved) return false;
    if (saved.gender) $("gender").value = saved.gender;
    if (saved.country) $("country").value = saved.country;
    if (saved.adult === true) $("adult").checked = true;
    return Boolean($("gender").value && $("adult").checked);
  } catch { return false; }
}
function saveCurrentProfile() {
  saveProfile($("gender").value, $("country").value, $("adult").checked);
}
async function guessCountryFromIp() {
  try {
    const response = await fetch("/geo", { cache: "no-store" });
    const data = await response.json();
    if (!data.countryCode) return;
    const name = new Intl.DisplayNames(["en"], { type: "region" }).of(data.countryCode);
    if (name) {
      $("country").value = name;
      saveCurrentProfile();
      ownCountryName = name;
      const own = $("ownCountry");
      if (own) own.textContent = flagFor(name) + " You are from " + name + " according to your IP.";
    }
  } catch {}
}
async function start() {
  await guessCountryFromIp();
  const gender = $("gender").value;
  const country = $("country").value;
  const adult = $("adult").checked;
  if (!gender || !country || !adult) {
    $("setupError").textContent = "Add gender and confirm 18 plus. Country is automatic.";
    return;
  }
  $("setupError").textContent = "";
  saveProfile(gender, country, adult);
  setup.classList.add("hidden");
  $("faq").classList.add("hidden");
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
    if (ownCountryName) addMessage(flagFor(ownCountryName) + " You are from " + ownCountryName + " according to your IP.", "system");
    addMessage("Waiting for a stranger.", "system");
  }
  if (data.type === "matched") {
    matched = true;
    $("strangerTitle").textContent = "Chatting with a stranger";
    $("strangerMeta").textContent = flagFor(data.strangerCountry) + " " + genderIcon(data.strangerGender) + " From " + data.strangerCountry;
    messages.innerHTML = "";
    addMessage("Connected to a stranger " + flagFor(data.strangerCountry), "system");
    setActive("Active now", false);
    send({ type: "active", active: !document.hidden });
    $("text").focus();
  }
  if (data.type === "reaction") setReaction(data.messageId, data.emoji);
  if (data.type === "delivered") markReceipt("Delivered");
  if (data.type === "seen") markReceipt("Seen");
  if (data.type === "active") setActive(data.active ? "Active now" : "Away", !data.active);
  if (data.type === "online") $("onlineCount").textContent = Number(data.count || 0).toLocaleString("en-GB");
  if (data.type === "message") { addMessage(data.text, "theirs", data.id); if (!document.hidden) send({ type: "seen" }); else pendingSeen = true; }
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
let nextConfirmTimer = null;
$("skip").addEventListener("click", () => {
  const button = $("skip");
  if (button.dataset.confirm !== "1") {
    button.dataset.confirm = "1";
    button.textContent = "Confirm?";
    nextConfirmTimer = setTimeout(() => {
      button.dataset.confirm = "";
      button.textContent = "Next";
    }, 3000);
    return;
  }
  clearTimeout(nextConfirmTimer);
  button.dataset.confirm = "";
  button.textContent = "Next";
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
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  addMessage(text, "mine", id);
  send({ type: "message", text, id });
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


$("changeProfile").addEventListener("click", () => {
  if (socket) socket.close();
  socket = null;
  matched = false;
  messages.innerHTML = "";
  chat.classList.add("hidden");
  setup.classList.remove("hidden");
  $("faq").classList.remove("hidden");
});
for (const id of ["gender", "country", "adult"]) {
  $(id).addEventListener("change", saveCurrentProfile);
}
if (loadProfile()) start();
else guessCountryFromIp();

function fitViewport() {
  const height = window.visualViewport ? window.visualViewport.height : innerHeight;
  document.documentElement.style.setProperty("--app-height", height + "px");
  messages.scrollTop = messages.scrollHeight;
}
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", fitViewport);
  window.visualViewport.addEventListener("scroll", fitViewport);
}
addEventListener("resize", fitViewport);
$("text").addEventListener("focus", () => setTimeout(fitViewport, 80));
fitViewport();
