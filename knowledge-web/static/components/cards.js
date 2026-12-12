import { el, linkTo } from "./dom.js";

export function sectionHeading(eyebrow, title, description = "") {
  return el("div", { className: "section-heading" },
    el("span", { className: "eyebrow", text: eyebrow }),
    el("h2", { text: title }),
    description && el("p", { text: description })
  );
}

export function contentCard({ eyebrow, title, summary, href, badge }) {
  return el("a", { className: "content-card", href },
    el("div", { className: "card-meta" }, el("span", { text: eyebrow }), badge && el("span", { className: "badge", text: badge })),
    el("h3", { text: title }),
    el("p", { text: summary }),
    el("span", { className: "card-arrow", "aria-hidden": "true" }, "查看内容 →")
  );
}

export function conceptLinks(ids, concepts) {
  return el("div", { className: "concept-links" }, ids.map((id) => {
    const concept = concepts.find((item) => item.slug === id);
    return concept && el("a", { href: linkTo("concept", id), className: "concept-chip" }, concept.title);
  }));
}

export function sourceList(sources = [], demo = false, fictional = false) {
  const box = el("section", { className: "sources" }, el("h3", { text: fictional ? "案例说明" : "资料与标注" }));
  if (demo) box.append(el("p", { text: "这是用于展示学习方式的演示内容，不是当天的真实新闻。" }));
  if (fictional) box.append(el("p", { text: "人物、对话和情节为情景演绎，用于帮助理解知识点。" }));
  if (!sources.length) {
    if (!fictional) box.append(el("p", { text: "本篇暂无外部资料链接；正式时事内容发布前须填写来源和日期。" }));
    return box;
  }
  box.append(el("ul", {}, sources.map((source) => el("li", {},
    el("a", { href: source.url, target: "_blank", rel: "noopener noreferrer" }, source.title),
    source.publisher && ` · ${source.publisher}`,
    source.date && ` · ${source.date}`
  ))));
  return box;
}
