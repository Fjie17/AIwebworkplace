const $ = (id) => document.getElementById(id);
const BASE = "/pwa-test";
const onPost = window.location.pathname === `${BASE}/post/demo`;
$("homeView").hidden = onPost;
$("postView").hidden = !onPost;

if (!onPost) {
  const supported = window.isSecureContext && "serviceWorker" in navigator &&
    "PushManager" in window && "Notification" in window;
  let deviceId = localStorage.getItem("pwaTestDeviceId");
  $("accessCode").value = localStorage.getItem("pwaTestAccessCode") || "";
  let deferredInstallPrompt = null;

  const say = (message) => { $("feedback").textContent = message; };
  const permissionText = () => {
    $("permissionStatus").textContent = "Notification" in window
      ? ({ granted: "已允许", denied: "已拒绝", default: "尚未选择" }[Notification.permission] || Notification.permission)
      : "不支持";
  };
  const refresh = () => {
    $("secureStatus").textContent = window.isSecureContext ? "通过 · HTTPS" : "需要 HTTPS";
    $("supportStatus").textContent = supported ? "支持" : "不可用";
    permissionText();
    $("subscriptionStatus").textContent = deviceId ? "已订阅" : "未订阅";
    $("testButton").disabled = !deviceId;
    $("subscribeButton").disabled = !supported || Notification.permission === "denied";
  };
  const readJson = async (response) => {
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || `服务器错误 ${response.status}`);
    return data;
  };
  const registerOnServer = async (subscription) => {
    const code = $("accessCode").value.trim();
    if (!code) throw new Error("请先输入测试口令");
    const data = await readJson(await fetch(`${BASE}/api/subscribe`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-Test-Code": code },
      body: JSON.stringify(subscription.toJSON()),
    }));
    deviceId = data.deviceId;
    localStorage.setItem("pwaTestAccessCode", code);
    localStorage.setItem("pwaTestDeviceId", deviceId);
    refresh();
  };

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    $("installButton").hidden = false;
  });
  $("installButton").addEventListener("click", async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    $("installButton").hidden = true;
  });
  window.addEventListener("appinstalled", () => say("已添加到桌面。现在可以开启通知。"));

  $("subscribeButton").addEventListener("click", async () => {
    try {
      $("subscribeButton").disabled = true;
      say("正在向 Chrome 申请通知权限…");
      const permission = await Notification.requestPermission();
      permissionText();
      if (permission !== "granted") throw new Error("通知未获允许，请在 Chrome 的网站设置中开启通知权限");
      const registration = await navigator.serviceWorker.ready;
      const config = await readJson(await fetch(`${BASE}/api/config`));
      const key = config.publicKey.replace(/-/g, "+").replace(/_/g, "/");
      const binary = atob(key.padEnd(Math.ceil(key.length / 4) * 4, "="));
      const applicationServerKey = Uint8Array.from(binary, (char) => char.charCodeAt(0));
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
      }
      await registerOnServer(subscription);
      say("通知已开启。现在点击“发送测试通知”。");
    } catch (error) {
      say(`开启失败：${error.message}`);
    } finally {
      refresh();
    }
  });

  $("testButton").addEventListener("click", async () => {
    try {
      $("testButton").disabled = true;
      say("正在发送测试通知…");
      const data = await readJson(await fetch(`${BASE}/api/test`, {
        method: "POST", headers: { "Content-Type": "application/json", "X-Test-Code": $("accessCode").value.trim() },
        body: JSON.stringify({ deviceId }),
      }));
      say(data.message);
    } catch (error) {
      if (/失效/.test(error.message)) {
        deviceId = null;
        localStorage.removeItem("pwaTestDeviceId");
      }
      say(`发送失败：${error.message}`);
    } finally {
      refresh();
    }
  });

  refresh();
  if (!supported) {
    say("当前环境不支持网页推送。请确认使用 Chrome，且网址以 HTTPS 开头。");
  } else {
    navigator.serviceWorker.register(`${BASE}/sw.js`, { scope: `${BASE}/` }).then(async (registration) => {
      const existing = await registration.pushManager.getSubscription();
      if (existing && $("accessCode").value.trim()) {
        try { await registerOnServer(existing); say("这台手机已订阅，可以发送测试通知。"); }
        catch (error) { say(`恢复订阅失败：${error.message}`); }
      } else if (existing) {
        say("浏览器已有通知订阅。输入测试口令，再点“开启通知”即可恢复。");
      } else {
        deviceId = null;
        localStorage.removeItem("pwaTestDeviceId");
        refresh();
        say("浏览器已就绪。请添加到桌面并开启通知。");
      }
    }).catch((error) => say(`后台服务注册失败：${error.message}`));
  }
}
