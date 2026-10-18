# ChatGPT 链路监控

本地后台程序。它按固定间隔探测系统代理和 OpenAI 相关域名，在网页上显示延迟、连通状态和操作建议。

面板地址：http://127.0.0.1:8765/

## 它测什么

每次探测都会走当前 Windows 系统代理（例如超实惠的 `127.0.0.1:7892`），依次请求：

| 目标 | 用途 |
|------|------|
| chatgpt.com | ChatGPT 网页 / 桌面端所依赖的站点 |
| api.openai.com | OpenAI API |
| openai.com | OpenAI 主站 |
| api.ipify.org | 确认代理出口是否可用，并显示出口 IP |

HTTP 401、403、421 仍记为**可达**。这些状态说明 TCP、TLS 和 HTTP 已经打到对端；curl 被 Cloudflare 拦成 403 很常见，桌面端有时仍能用。超时或连接失败记为不可达。

总体状态：

- **良好**：代理可用，OpenAI 域名可达，平均延迟低于约 3.5 秒
- **降级**：能连上但很慢，或代理通、OpenAI 不通
- **断开**：代理或外网不通

建议会根据上述结果生成，例如换节点、打开远程 DNS、把 Codex 的 reasoning 从 `high` 调低。

## 使用方法

在 `chatgptmonitor` 目录下执行。需要本机已安装 Python 3.12（或兼容的 3.10+）。

### 一键启动（推荐）

```powershell
cd e:\code\workplace1\chatgptmonitor
.\run.ps1
```

脚本会：

1. 若没有 `.venv`，自动创建并安装 `requirements.txt`
2. 若 8765 端口未被占用，最小化窗口启动服务
3. 打开浏览器访问面板

首次启动会先完成一轮探测再开始监听，可能要等十几秒。

### 前台启动（方便看日志）

```powershell
cd e:\code\workplace1\chatgptmonitor
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe main.py
```

然后打开 http://127.0.0.1:8765/ 。

### 面板操作

- 页面通过 SSE 自动刷新，约每 5 秒一轮
- 点「立即探测」会马上再测一次
- 趋势图保留最近约 60 次结果

### 停止

在运行 `main.py` 的窗口按 `Ctrl+C`。若是用 `run.ps1` 后台启动的，在 PowerShell 里结束占用 8765 的进程：

```powershell
$conn = Get-NetTCPConnection -LocalPort 8765 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($conn) { Stop-Process -Id $conn.OwningProcess -Force }
```

## 目录

```
chatgptmonitor/
  main.py          服务入口（FastAPI + SSE）
  probe.py         代理检测、探测、建议
  static/          网页面板
  run.ps1          一键启动
  requirements.txt
  .venv/           本地虚拟环境（自动生成，不必提交）
```

接口：

- `GET /` 面板
- `GET /api/status` 最新一次结果
- `GET /api/history` 历史样本
- `POST /api/probe` 立刻再测
- `GET /api/stream` 实时推送（SSE）

## 可能的问题

### 浏览器打不开，或提示无法连接

服务还在做第一次探测，尚未监听端口。等 10–40 秒再刷新。四个目标超时上限各 10 秒，代理很差时启动会偏慢。

确认端口：

```powershell
Get-NetTCPConnection -LocalPort 8765 -State Listen
```

没有监听记录时，用前台方式重新运行 `main.py`，看控制台报错。

### 端口已被占用（WinError 10048）

已经有一份监控在跑。直接打开 http://127.0.0.1:8765/ 即可。若要重启，先按上面的「停止」结束旧进程，再运行 `run.ps1`。

### 总体状态一直是「断开」，出口 IP 为空

系统代理没开，或本地代理进程没在听。

1. 打开代理客户端，确认系统代理已开启
2. 在「设置 → 网络和 Internet → 代理」里看地址是否为 `127.0.0.1:端口`
3. 重启代理客户端后再点「立即探测」

本程序只读 WinINET 系统代理（以及 `HTTP_PROXY` / `HTTPS_PROXY` 环境变量）。只开了 TUN、但系统代理是关的，面板会显示未开代理。

### 出口正常，但 chatgpt.com / api.openai.com 超时

代理能出国，当前节点到不了 OpenAI。

1. 换标注可用 ChatGPT 的节点（优先香港、日本、新加坡）
2. 在代理里打开远程 DNS 或 Fake-IP，避免本机 DNS 污染
3. 确认规则里 `openai.com`、`chatgpt.com`、`*.openai.com` 走代理而不是直连

### 状态是「良好」，桌面端仍停在 Thinking

链路通不代表界面一定刷新。可以再检查：

1. 模型是否选了 Astra，或 reasoning 是否为 `high`（更慢、更耗 Plus 额度）
2. 完全退出 ChatGPT（含托盘）后重开
3. 真实 Codex 配置在环境变量 `CODEX_HOME` 指向的目录（本机是 `D:\codex`），不是空的 `%USERPROFILE%\.codex\config.toml`
4. 任务管理器里结束卡住的 `codex.exe`（带 `app-server` 的那个）后再开桌面端

403（Cloudflare）对这个探测程序是预期现象，单独出现时不代表桌面端一定坏了。

### 页面不自动刷新

看右上角是否显示「实时推送中」。若是「SSE 重连中」，刷新页面。公司代理或浏览器插件拦截 EventSource 时，仍可用「立即探测」手动更新。

### 依赖安装失败

确认 `python` 指向 3.10+，然后：

```powershell
Remove-Item -Recurse -Force .\.venv
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

### 修改探测间隔

`probe.py` 里的 `DEFAULT_INTERVAL_SEC` 默认是 `5.0`（秒）。改完后需要重启服务。
