// Small DOM helpers shared by both screens (standard browser APIs only).

// el("button", { class: "btn" }, "Save")  ->  <button class="btn">Save</button>
// Text is always set via textContent, so patient names can never inject HTML.
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  for (const child of [].concat(children)) {
    if (child == null) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

export const timeOf = (iso) =>
  iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—";

export function startClock(node) {
  const tick = () => {
    node.textContent = new Date().toLocaleString([], {
      weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
    });
  };
  tick();
  setInterval(tick, 15000);
}

let toastTimer;
export function showToast(message) {
  const toast = document.getElementById("toast");
  if (!toast) return console.error(message);
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.hidden = true), 4000);
}
