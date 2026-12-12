import { el } from "./dom.js";

/** Reusable reader. An audio file takes priority; otherwise use device speech. */
export function audioPlayer(readingArea, audioUrl = null) {
  const box = el("section", { className: "audio-player", "aria-label": "朗读控制" },
    el("div", {}, el("strong", { text: "听这篇内容" }), el("p", { className: "audio-hint", text: audioUrl ? "音频版 · 可使用系统播放器控制" : "试用设备自带中文语音；点击播放后开始朗读" }))
  );
  if (audioUrl) {
    box.append(el("audio", { controls: "", preload: "none", src: audioUrl, "aria-label": "内容音频" }));
    return box;
  }
  if (!("speechSynthesis" in window)) {
    box.append(el("p", { className: "audio-status", text: "当前浏览器没有提供朗读功能。" }));
    return box;
  }

  const synth = window.speechSynthesis;
  const status = el("span", { className: "audio-status", role: "status", text: "准备就绪" });
  const play = el("button", { type: "button", className: "primary", text: "播放" });
  const pause = el("button", { type: "button", text: "暂停" });
  const stop = el("button", { type: "button", text: "停止" });
  const speed = el("select", { "aria-label": "朗读语速" }, [0.8, 1, 1.2, 1.5].map((rate) =>
    el("option", { value: rate, selected: rate === 1 ? "" : null }, `${rate} 倍速`)
  ));
  let nodes = [];
  let index = 0;
  let session = 0;
  let active = false;

  function clearHighlight() {
    nodes.forEach((node) => node.classList.remove("speaking"));
  }
  function cancel() {
    session += 1;
    active = false;
    synth.cancel();
    clearHighlight();
    status.textContent = "已停止";
  }
  function speakNext(ticket) {
    if (!active || ticket !== session) return;
    if (index >= nodes.length) {
      active = false;
      clearHighlight();
      status.textContent = "朗读完成";
      return;
    }
    clearHighlight();
    const node = nodes[index];
    node.classList.add("speaking");
    const utterance = new SpeechSynthesisUtterance(node.textContent.trim());
    utterance.lang = "zh-CN";
    utterance.rate = Number(speed.value);
    utterance.onend = () => {
      if (ticket !== session) return;
      index += 1;
      speakNext(ticket);
    };
    utterance.onerror = (event) => {
      if (ticket !== session) return;
      if (event.error === "interrupted" || event.error === "canceled") return;
      active = false;
      clearHighlight();
      status.textContent = "朗读失败，请检查设备的中文语音设置";
    };
    synth.speak(utterance);
  }
  play.addEventListener("click", () => {
    if (synth.paused && active) {
      synth.resume();
      status.textContent = "正在朗读";
      return;
    }
    if (active) return;
    synth.cancel();
    nodes = [...readingArea.querySelectorAll("[data-speak]")].filter((node) => node.textContent.trim());
    if (!nodes.length) {
      status.textContent = "没有可朗读的内容";
      return;
    }
    index = 0;
    active = true;
    session += 1;
    status.textContent = "正在朗读";
    speakNext(session);
  });
  pause.addEventListener("click", () => {
    if (!active || synth.paused) return;
    synth.pause();
    status.textContent = "已暂停";
  });
  stop.addEventListener("click", cancel);
  window.addEventListener("pagehide", cancel, { once: true });
  box.append(el("div", { className: "audio-controls" }, play, pause, stop, speed, status));
  return box;
}
