// Registration / Doctor interface.
import { api, onChanged } from "./api.js";
import {
  STATUS, STATUS_ORDER, formatNumber, validatePatient, registerPatient,
  callAppointment, setStatus, deleteAppointment, sortByNumber,
} from "./appointments.js";
import { el, timeOf, startClock, showToast } from "./ui.js";

const state = { rows: [], filter: "All", search: "" };

const $ = (id) => document.getElementById(id);
const form = $("register-form");

// ---------- Rendering ----------
function render() {
  const rows = sortByNumber(state.rows);
  renderStats(rows);
  renderNowServing(rows);
  renderTable(rows);
}

function renderStats(rows) {
  const count = (s) => rows.filter((r) => r.status === s).length;
  $("stats").replaceChildren(
    statTile("Total today", rows.length),
    statTile("Waiting", count(STATUS.WAITING)),
    statTile("Called", count(STATUS.CALLED)),
    statTile("Completed", count(STATUS.COMPLETED)),
  );
}

const statTile = (label, value) =>
  el("div", { class: "stat" }, [el("span", {}, label), el("span", { class: "badge" }, String(value))]);

function renderNowServing(rows) {
  const current = rows.find((r) => r.status === STATUS.CALLED);
  const waiting = rows.filter((r) => r.status === STATUS.WAITING).length;
  $("call-next").disabled = waiting === 0;

  if (!current) {
    $("now-serving").replaceChildren(
      el("p", { class: "muted" }, waiting ? `${waiting} waiting. Press “Call next”.` : "No one in the queue."),
    );
    return;
  }
  $("now-serving").replaceChildren(
    el("div", { class: "token" }, formatNumber(current.appointmentNo)),
    el("div", {}, [
      el("div", { class: "now-name" }, current.patientName),
      el("div", { class: "muted" }, `Called at ${timeOf(current.calledAt)} · ${waiting} waiting`),
      el("div", { class: "row-actions" }, [
        actionButton("Recall", "btn-outline", () => callAppointment(current.id)),
        actionButton("Complete", "btn-success", () => setStatus(current.id, STATUS.COMPLETED)),
      ]),
    ]),
  );
}

function renderTable(rows) {
  const q = state.search.trim().toLowerCase();
  const visible = rows.filter(
    (r) =>
      (state.filter === "All" || r.status === state.filter) &&
      (!q || r.patientName.toLowerCase().includes(q) || String(r.mobile).includes(q)),
  );

  $("rows").replaceChildren(...visible.map(rowView));
  $("empty").hidden = visible.length > 0;
  $("empty").textContent = rows.length
    ? "No appointments match this filter."
    : "No appointments yet. Register a patient to get started.";
}

function rowView(r) {
  return el("tr", { class: r.status === STATUS.CALLED ? "is-called" : "" }, [
    el("td", { class: "num" }, formatNumber(r.appointmentNo)),
    el("td", { class: "name" }, r.patientName),
    el("td", {}, r.mobile),
    el("td", { class: "muted" }, timeOf(r.createdAt)),
    el("td", { class: "col-status" }, statusTrack(r.status)),
    el("td", { class: "col-actions" }, rowActions(r)),
  ]);
}

// Waiting ──● Called ──● Completed progress track (like the reference UI's status line).
function statusTrack(status) {
  const reached = STATUS_ORDER.indexOf(status);
  return el(
    "div",
    { class: "track", "aria-label": `Status: ${status}` },
    STATUS_ORDER.map((s, i) =>
      el("div", { class: `step ${i <= reached ? "done" : ""} ${i === reached ? "current" : ""}` }, [
        el("span", { class: "step-label" }, s),
        el("span", { class: "dot" }),
      ]),
    ),
  );
}

function rowActions(r) {
  const buttons = [];
  if (r.status === STATUS.WAITING) buttons.push(actionButton("Call", "btn-primary", () => callAppointment(r.id)));
  if (r.status === STATUS.CALLED) {
    buttons.push(actionButton("Recall", "btn-outline", () => callAppointment(r.id)));
    buttons.push(actionButton("Complete", "btn-success", () => setStatus(r.id, STATUS.COMPLETED)));
  }
  if (r.status === STATUS.COMPLETED) buttons.push(actionButton("Reopen", "btn-outline", () => setStatus(r.id, STATUS.WAITING)));

  // Explicit status change (Waiting / Called / Completed) as required by the spec.
  const select = el(
    "select",
    { class: "status-select", "aria-label": `Change status of ${formatNumber(r.appointmentNo)}` },
    STATUS_ORDER.map((s) => el("option", { value: s, ...(s === r.status ? { selected: "" } : {}) }, s)),
  );
  select.addEventListener("change", () => run(() => setStatus(r.id, select.value)));

  const del = actionButton("Delete", "btn-ghost", () => {
    if (confirm(`Delete appointment ${formatNumber(r.appointmentNo)} (${r.patientName})?`)) return deleteAppointment(r.id);
  });
  return el("div", { class: "row-actions" }, [...buttons, select, del]);
}

function actionButton(label, variant, handler) {
  const b = el("button", { class: `btn btn-sm ${variant}`, type: "button" }, label);
  b.addEventListener("click", () => run(handler));
  return b;
}

// ---------- Data flow ----------
async function refresh() {
  try {
    state.rows = await api.list();
    render();
  } catch (err) {
    showToast(`Could not load appointments: ${err.message}`);
  }
}

// Runs a mutation, then reloads from the JSON file so the UI always mirrors saved data.
async function run(action) {
  try {
    await action();
  } catch (err) {
    showToast(err.message);
  }
  await refresh();
}

// ---------- Events ----------
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  const errors = validatePatient(data);
  form.querySelectorAll("[data-error-for]").forEach((n) => (n.textContent = errors[n.dataset.errorFor] ?? ""));
  if (Object.keys(errors).length) return;

  try {
    const created = await registerPatient(data);
    $("form-result").textContent = `Registered ${created.patientName} — appointment ${formatNumber(created.appointmentNo)}`;
    form.reset();
    form.patientName.focus();
  } catch (err) {
    showToast(err.message);
  }
  await refresh();
});

form.mobile.addEventListener("input", () => {
  form.mobile.value = form.mobile.value.replace(/\D/g, "").slice(0, 10);
});

$("call-next").addEventListener("click", () => {
  const next = sortByNumber(state.rows).find((r) => r.status === STATUS.WAITING);
  if (next) run(() => callAppointment(next.id));
});

$("filter-tabs").addEventListener("click", (e) => {
  const tab = e.target.closest("[data-filter]");
  if (!tab) return;
  state.filter = tab.dataset.filter;
  document.querySelectorAll("#filter-tabs [data-filter]").forEach((t) => t.setAttribute("aria-selected", t === tab));
  render();
});

$("search").addEventListener("input", (e) => {
  state.search = e.target.value;
  render();
});

onChanged(refresh); // another doctor tab changed something
setInterval(refresh, 5000);
startClock($("clock"));
refresh();
