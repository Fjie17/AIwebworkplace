import { BASE, el } from "./dom.js";

const items = [
  ["首页", `${BASE}/`, "home"],
  ["早报", `${BASE}/report/morning`, "morning"],
  ["晚报", `${BASE}/report/evening`, "evening"],
  ["情景学习", `${BASE}/#cases`, "cases"],
  ["知识点", `${BASE}/#concepts`, "concepts"],
];

function navigation(active, className) {
  return el("nav", { className, "aria-label": "主导航" }, items.map(([label, href, id]) =>
    el("a", { href, className: id === active ? "active" : "", "aria-current": id === active ? "page" : null }, label)
  ));
}

export function shell(active, content) {
  return el("div", { className: "site" },
    el("header", { className: "topbar" },
      el("a", { className: "brand", href: `${BASE}/` }, el("span", { className: "brand-mark", "aria-hidden": "true" }, "知"), "情景知识库"),
      el("span", { className: "topbar-note" }, "从案例理解世界")
    ),
    el("div", { className: "workspace" },
      el("aside", { className: "sidebar" },
        navigation(active, "side-nav"),
        el("div", { className: "sidebar-tip" }, el("strong", { text: "学习路径" }), el("p", { text: "一个知识点，先从两个短案例开始，再进入综合情境。" }))
      ),
      el("main", { className: "main-content", id: "main" }, content)
    ),
    navigation(active, "bottom-nav")
  );
}
