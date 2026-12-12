export const BASE = "/knowledge";

export function el(tag, options = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(options)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "className") node.className = value;
    else if (key === "onClick") node.addEventListener("click", value);
    else if (key === "text") node.textContent = value;
    else if (key === "hidden") node.hidden = Boolean(value);
    else node.setAttribute(key, String(value));
  }
  function append(value) {
    if (value === undefined || value === null || value === false) return;
    if (Array.isArray(value)) value.forEach(append);
    else if (value instanceof Node) node.append(value);
    else node.append(document.createTextNode(String(value)));
  }
  children.forEach(append);
  return node;
}

export function linkTo(type, slug) {
  return `${BASE}/${type}/${encodeURIComponent(slug)}`;
}

export function textBlock(text, className = "") {
  return el("p", { className, text });
}
