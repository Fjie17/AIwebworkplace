import { BASE, el, linkTo, textBlock } from "./components/dom.js";
import { shell } from "./components/shell.js";
import { sectionHeading, contentCard, conceptLinks, sourceList } from "./components/cards.js";
import { perspectives } from "./components/perspectives.js";
import { audioPlayer } from "./components/audio-player.js";

const root = document.getElementById("app");

function latestReport(data, kind) {
  return [...data.reports].filter((item) => item.kind === kind)
    .sort((a, b) => (b.publish_at || "").localeCompare(a.publish_at || ""))[0];
}

function reportCard(report, kind) {
  return report ? contentCard({
    eyebrow: kind === "morning" ? "每日早报" : "每日晚报",
    title: report.title,
    summary: report.summary,
    href: linkTo("report", kind),
    badge: report.demo ? "演示" : report.date,
  }) : el("div", { className: "empty-card", text: `${kind === "morning" ? "早报" : "晚报"}尚未发布。` });
}

function home(data) {
  const hero = el("section", { className: "hero" },
    el("span", { className: "eyebrow", text: "情景学习 · 每日解读" }),
    el("h1", { text: "从一个故事出发，理解一个知识点。" }),
    textBlock(data.site.intro),
    el("a", { className: "hero-link", href: `${BASE}/#cases` }, "开始看案例 ↓")
  );
  const reports = el("section", {}, sectionHeading("TODAY", "早报与晚报", "先看事实，再看背景和不同角度。"),
    el("div", { className: "card-grid" }, reportCard(latestReport(data, "morning"), "morning"), reportCard(latestReport(data, "evening"), "evening"))
  );
  const cases = el("section", { id: "cases" }, sectionHeading("LEARN", "情景案例", "先从短案例理解概念，再进入综合情境。"),
    el("div", { className: "card-grid" }, data.cases.map((item) => contentCard({
      eyebrow: item.level, title: item.title, summary: item.summary,
      href: linkTo("case", item.slug), badge: item.fictional ? "情景演绎" : null,
    })))
  );
  const concepts = el("section", { id: "concepts" }, sectionHeading("MAP", "知识点", "每个概念都连接到可以反复对照的案例。"),
    el("div", { className: "card-grid" }, data.concepts.map((item) => contentCard({
      eyebrow: "知识卡片", title: item.title, summary: item.plain, href: linkTo("concept", item.slug),
    })))
  );
  return shell("home", el("div", { className: "page" }, hero, reports, cases, concepts));
}

function reportPage(data, kind, slug = null) {
  const report = slug ? data.reports.find((item) => item.kind === kind && item.id === slug) : latestReport(data, kind);
  if (!report) return notFound("这份报告还未发布。", kind);
  const archive = [...data.reports]
    .filter((item) => item.kind === kind && item.id !== report.id)
    .sort((a, b) => (b.publish_at || "").localeCompare(a.publish_at || ""));
  const body = el("div", { className: "reading-area" },
    report.sections.map((section) => el("section", { className: "reading-section" },
      el("h2", { text: section.heading }), textBlock(section.body, "reading-text")
    ))
  );
  body.querySelectorAll("p.reading-text").forEach((node) => node.setAttribute("data-speak", ""));
  const article = el("article", { className: "article" },
    el("a", { className: "back-link", href: `${BASE}/` }, "← 返回首页"),
    el("span", { className: "eyebrow", text: kind === "morning" ? "每日早报" : "每日晚报" }),
    el("h1", { text: report.title }),
    el("p", { className: "article-summary", text: report.summary }),
    el("div", { className: "article-meta" }, el("span", { text: report.date }), report.demo && el("span", { className: "badge", text: "演示内容" })),
    audioPlayer(body, report.audio_url), body,
    sourceList(report.sources, report.demo),
    el("section", { className: "related" }, el("h2", { text: "接着探索" }),
      conceptLinks(report.related_concepts || [], data.concepts),
      el("div", { className: "card-grid" }, (report.related_cases || []).map((id) => {
        const item = data.cases.find((entry) => entry.slug === id);
        return item && contentCard({ eyebrow: item.level, title: item.title, summary: item.summary, href: linkTo("case", id) });
      }))
    ),
    archive.length ? el("section", { className: "report-archive" },
      el("h2", { text: "往期内容" }),
      el("div", { className: "archive-links" }, archive.map((item) =>
        el("a", { href: `${BASE}/report/${kind}/${encodeURIComponent(item.id)}` }, `${item.date} · ${item.title}`)))
    ) : null
  );
  return shell(kind, el("div", { className: "page" }, article));
}

function casePage(data, slug) {
  const item = data.cases.find((entry) => entry.slug === slug);
  if (!item) return notFound("没有找到这个案例。", "cases");
  const story = el("section", { className: "story reading-area" },
    el("h2", { text: "走进情境" }), item.story.map((paragraph) => textBlock(paragraph, "reading-text"))
  );
  story.querySelectorAll("p").forEach((node) => node.setAttribute("data-speak", ""));
  const views = perspectives(item.perspectives || []);
  const explanation = el("section", { className: "explanation reading-area" },
    el("h2", { text: "拆解这个案例" }), textBlock(item.analysis, "reading-text"),
    el("h3", { text: "带着问题继续想" }), textBlock(item.reflection, "reading-text")
  );
  explanation.querySelectorAll("p").forEach((node) => node.setAttribute("data-speak", ""));
  const spoken = el("div", { className: "case-main" }, story, views, explanation);
  const context = el("aside", { className: "case-context" },
    el("h2", { text: "这篇涉及" }),
    conceptLinks(item.concept_ids, data.concepts),
    el("p", { text: "先看故事，再切换人物视角。读完后可点知识点查看解释与其他案例。" })
  );
  const article = el("article", { className: "article case-article" },
    el("a", { className: "back-link", href: `${BASE}/#cases` }, "← 返回情景案例"),
    el("span", { className: "eyebrow", text: item.level }),
    el("h1", { text: item.title }),
    el("p", { className: "article-summary", text: item.summary }),
    item.fictional && el("p", { className: "notice", text: "情景演绎：人物和对话用于解释知识，不代表真实事件。" }),
    audioPlayer(spoken, item.audio_url),
    el("div", { className: "case-layout" }, spoken, context),
    sourceList(item.sources, false, item.fictional),
    el("section", { className: "related" }, el("h2", { text: "涉及的知识点" }), conceptLinks(item.concept_ids, data.concepts))
  );
  return shell("cases", el("div", { className: "page" }, article));
}

function conceptPage(data, slug) {
  const item = data.concepts.find((entry) => entry.slug === slug);
  if (!item) return notFound("没有找到这个知识点。", "concepts");
  return shell("concepts", el("div", { className: "page" },
    el("article", { className: "article" },
      el("a", { className: "back-link", href: `${BASE}/#concepts` }, "← 返回知识点"),
      el("span", { className: "eyebrow", text: "知识卡片" }),
      el("h1", { text: item.title }),
      el("p", { className: "article-summary", text: item.plain }),
      el("section", { className: "explanation" }, el("h2", { text: "怎样理解" }), textBlock(item.detail, "reading-text")),
      el("section", { className: "related" }, el("h2", { text: "从案例中理解" }),
        el("div", { className: "card-grid" }, item.case_ids.map((id) => {
          const entry = data.cases.find((candidate) => candidate.slug === id);
          return entry && contentCard({ eyebrow: entry.level, title: entry.title, summary: entry.summary, href: linkTo("case", id) });
        }))
      )
    )
  ));
}

function notFound(message, active = "home") {
  return shell(active, el("div", { className: "page" },
    el("h1", { text: message }), el("a", { href: `${BASE}/` }, "返回首页")
  ));
}

async function start() {
  try {
    const response = await fetch(`${BASE}/api/library`, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const path = decodeURIComponent(location.pathname.slice(BASE.length)).split("/").filter(Boolean);
    const view = path.length === 0 ? home(data)
      : path[0] === "report" && ["morning", "evening"].includes(path[1]) ? reportPage(data, path[1], path[2])
      : path[0] === "case" && path[1] ? casePage(data, path[1])
      : path[0] === "concept" && path[1] ? conceptPage(data, path[1])
      : notFound("页面不存在");
    root.replaceChildren(view);
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  } catch (error) {
    root.replaceChildren(el("div", { className: "load-error" },
      el("h1", { text: "暂时无法读取知识库" }),
      textBlock("请检查网络，或稍后重试。"),
      el("button", { type: "button", onClick: () => location.reload(), text: "重试" })
    ));
    console.error(error);
  }
}

start();
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register(`${BASE}/sw.js`, { scope: `${BASE}/` }).catch(console.warn);
}
