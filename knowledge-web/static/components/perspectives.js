import { el } from "./dom.js";

export function perspectives(items) {
  if (!items.length) return el("div");
  const panel = el("div", { className: "perspective-panel", role: "tabpanel", id: "perspective-panel" });
  const buttons = items.map((item, index) => {
    const button = el("button", {
      type: "button",
      role: "tab",
      "aria-controls": "perspective-panel",
      "aria-selected": index === 0 ? "true" : "false",
      tabindex: index === 0 ? "0" : "-1",
      text: item.role,
    });
    button.addEventListener("click", () => select(index));
    button.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const next = (index + (event.key === "ArrowRight" ? 1 : -1) + items.length) % items.length;
      select(next);
      buttons[next].focus();
    });
    return button;
  });
  function select(index) {
    buttons.forEach((button, position) => {
      button.setAttribute("aria-selected", position === index ? "true" : "false");
      button.tabIndex = position === index ? 0 : -1;
    });
    panel.replaceChildren(el("h4", { text: items[index].question }), el("p", { text: items[index].view, "data-speak": "" }));
  }
  const box = el("section", { className: "perspectives" },
    el("h2", { text: "换个角度看" }),
    el("div", { className: "tabs", role: "tablist", "aria-label": "人物视角" }, buttons),
    panel
  );
  select(0);
  return box;
}
