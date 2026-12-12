// Display interface: shows the currently called appointment and announces new calls.
// Any number of display screens can be open; each polls the same JSON-backed API.
import { api, onChanged, POLL_MS } from "./api.js";
import { STATUS, formatNumber, sortByNumber, currentAppointment } from "./appointments.js";
import { el, timeOf, startClock } from "./ui.js";

const $ = (id) => document.getElementById(id);

// Key of the last call we announced. null = first load: show it, but stay silent,
// so refreshing the display recovers the current appointment without re-announcing it.
let lastCallKey = null;
let soundOn = localStorage.getItem("display.sound") === "on";

async function refresh() {
  try {
    const rows = await api.list();
    $("live").classList.remove("offline");
    render(rows);
  } catch {
    $("live").classList.add("offline");
  }
}

function render(rows) {
  const current = currentAppointment(rows);
  renderCurrent(current);

  const sorted = sortByNumber(rows);
  const upNext = sorted.filter((r) => r.status === STATUS.WAITING).slice(0, 5);
  const recent = rows
    .filter((r) => r.status === STATUS.COMPLETED && r.id !== current?.id)
    .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt))
    .slice(0, 4);

  $("up-next").replaceChildren(...(upNext.length ? upNext.map(queueItem) : [emptyItem("Queue is empty")]));
  $("recent").replaceChildren(...(recent.length ? recent.map(queueItem) : [emptyItem("—")]));

  // A new call (different appointment, or the same one re-called) changes calledAt.
  const key = current ? `${current.id}|${current.calledAt}` : "";
  if (lastCallKey !== null && key && key !== lastCallKey && current.status === STATUS.CALLED) {
    announce(current);
  }
  lastCallKey = key;
}

function renderCurrent(current) {
  const status = $("call-status");
  if (!current) {
    $("call-number").textContent = "—";
    $("call-name").textContent = "Waiting for the doctor to call…";
    $("call-time").textContent = "";
    status.hidden = true;
    return;
  }
  $("call-number").textContent = formatNumber(current.appointmentNo);
  $("call-name").textContent = current.patientName;
  $("call-time").textContent = `Called at ${timeOf(current.calledAt)}`;
  status.hidden = false;
  status.textContent = current.status;
  status.dataset.status = current.status;
}

const queueItem = (r) =>
  el("li", {}, [el("span", { class: "q-num" }, formatNumber(r.appointmentNo)), el("span", {}, r.patientName)]);
const emptyItem = (text) => el("li", { class: "muted" }, text);

// ---------- Notification: highlight + chime + spoken announcement ----------
function announce(appt) {
  const card = $("call-card");
  card.classList.remove("flash");
  void card.offsetWidth; // restart the CSS animation
  card.classList.add("flash");

  if (!soundOn) return;
  playChime();
  speak(`Appointment number ${appt.appointmentNo}, ${appt.patientName}, please proceed to the doctor.`);
}

let audioCtx;
function playChime() {
  audioCtx ??= new AudioContext();
  const t = audioCtx.currentTime;
  // Two-tone "ding-dong" generated with the Web Audio API (no audio files needed).
  [[880, 0], [660, 0.35]].forEach(([freq, offset]) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t + offset);
    gain.gain.exponentialRampToValueAtTime(0.4, t + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.6);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t + offset);
    osc.stop(t + offset + 0.65);
  });
}

function speak(text) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.rate = 0.95;
  setTimeout(() => speechSynthesis.speak(utter), 900); // after the chime
}

// Browsers block audio until the user interacts with the page once,
// so the display needs one click on "Enable sound".
function updateSoundButton() {
  $("sound-toggle").textContent = soundOn ? "🔊 Sound on" : "🔇 Enable sound";
}
$("sound-toggle").addEventListener("click", () => {
  soundOn = !soundOn;
  localStorage.setItem("display.sound", soundOn ? "on" : "off");
  updateSoundButton();
  if (soundOn) playChime(); // also unlocks the AudioContext
});

updateSoundButton();
startClock($("clock"));
onChanged(refresh);            // instant update from a doctor tab in this browser
setInterval(refresh, POLL_MS); // works for displays on other devices too
refresh();
