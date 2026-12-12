// Appointment business rules shared by the doctor screen and the display screen.
import { api, notifyChanged } from "./api.js";

export const STATUS = Object.freeze({
  WAITING: "Waiting",
  CALLED: "Called",
  COMPLETED: "Completed",
});
export const STATUS_ORDER = [STATUS.WAITING, STATUS.CALLED, STATUS.COMPLETED];

export const formatNumber = (n) => `A-${String(n).padStart(3, "0")}`;

export function validatePatient({ patientName, mobile }) {
  const errors = {};
  if (!patientName || patientName.trim().length < 2) errors.patientName = "Enter the patient's name.";
  if (!/^[6-9]\d{9}$/.test(mobile ?? "")) errors.mobile = "Enter a valid 10-digit mobile number.";
  return errors;
}

// Next appointment number = highest existing number + 1.
export function nextAppointmentNo(rows) {
  return rows.reduce((max, r) => Math.max(max, Number(r.appointmentNo) || 0), 0) + 1;
}

export async function registerPatient({ patientName, mobile }) {
  const rows = await api.list();
  const created = await api.create({
    appointmentNo: nextAppointmentNo(rows),
    patientName: patientName.trim(),
    mobile,
    status: STATUS.WAITING,
    createdAt: new Date().toISOString(),
    calledAt: null,
    completedAt: null,
  });
  notifyChanged();
  return created;
}

// Calling an appointment completes whoever is currently with the doctor,
// so only one appointment is ever "Called" at a time.
export async function callAppointment(id) {
  const rows = await api.list();
  const now = new Date().toISOString();
  for (const r of rows) {
    if (r.status === STATUS.CALLED && String(r.id) !== String(id)) {
      await api.update(r.id, { status: STATUS.COMPLETED, completedAt: now });
    }
  }
  // A fresh calledAt lets displays detect a new call (or a re-call) and play the chime.
  const updated = await api.update(id, { status: STATUS.CALLED, calledAt: now, completedAt: null });
  notifyChanged();
  return updated;
}

export async function setStatus(id, status) {
  const patch = { status };
  if (status === STATUS.COMPLETED) patch.completedAt = new Date().toISOString();
  if (status === STATUS.WAITING) Object.assign(patch, { calledAt: null, completedAt: null });
  if (status === STATUS.CALLED) return callAppointment(id);
  const updated = await api.update(id, patch);
  notifyChanged();
  return updated;
}

export async function deleteAppointment(id) {
  await api.remove(id);
  notifyChanged();
}

export function sortByNumber(rows) {
  return [...rows].sort((a, b) => a.appointmentNo - b.appointmentNo);
}

// The appointment the display should show: the most recently called one
// (it may since have been completed — the display shows that status too).
export function currentAppointment(rows) {
  return rows
    .filter((r) => r.calledAt)
    .sort((a, b) => new Date(b.calledAt) - new Date(a.calledAt))[0] ?? null;
}
