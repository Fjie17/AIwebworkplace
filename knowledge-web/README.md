# 情景知识库脚手架

这是与 `pwa-push-test` 分开的新项目。手机和平板访问同一个 `/knowledge/`，读取同一份内容。现阶段提供可复用页面组件、情景案例、知识卡片、早晚报、朗读入口和按时间发布的内容文件。示例早晚报是**演示内容，不是实时新闻**。

## 文件位置

| 路径 | 用途 |
| --- | --- |
| `app.py` | 提供网页、内容接口、PWA 清单 |
| `content/library.json` | 早晚报、案例、知识点及其关联 |
| `static/components/` | 可复用的导航、卡片、资料、视角、播放器组件 |
| `static/app.js` | 将内容组合成首页与详情页 |
| `static/styles.css` | 手机和平板布局 |
| `validate_content.py` | 发布前检查日期、来源和关联 |

## 本地运行

在 `knowledge-web` 文件夹中运行：

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python validate_content.py
python -m uvicorn app:local_app --host 127.0.0.1 --port 8767
```

然后打开 `http://127.0.0.1:8767/knowledge/`。本地 HTTP 可以预览页面；手机安装 PWA 仍需服务器上的有效 HTTPS。

## 怎样添加内容

编辑 `content/library.json`。`reports` 是早晚报，`cases` 是案例，`concepts` 是知识点。每个项目使用稳定且唯一的 `id` 或 `slug`，关联字段填写对应的标识；保存后先运行 `python validate_content.py`。

- `publish_at` 可选，例如 `2026-12-13T07:30:00+08:00`。到点前接口不会返回该项目；时间按中国标准时间理解。
- 正式早晚报需把 `demo` 设为 `false`，并在 `sources` 中填写标题、HTTPS 链接、发布机构和日期。事实与情景演绎应分别写清。
- 案例的 `fictional` 用于提示读者哪些人物、对话属于情景演绎。`perspectives` 是人物视角；`analysis`、`reflection` 是知识拆解与开放问题。
- 默认 `audio_url` 为 `null`，页面使用设备自带中文朗读。以后把生成的音频放进 `static/audio/`，把字段改成 `/knowledge/static/audio/文件名.mp3`，页面会自动改用音频播放器。
- 图片和完整教材内容应确认使用权限；时事稿件记录原始资料链接和日期。

当前内容直接从 JSON 文件读取，不需要数据库或管理后台。修改文件后刷新页面即可看到内容。未来可把内容入口替换成数据库、编辑后台或自动采集流程，前端组件和内容结构仍可复用。

## 部署到现有服务器时

此项目建议独立部署为 `/opt/knowledge-web`，单独监听 `127.0.0.1:8767`。原旅游站 `/` 和原测试 PWA `/pwa-test/` 可以保持原样。在目前的 IP 站点 Nginx `server` 块中增加一个单独的路径：

```nginx
location = /knowledge { return 301 /knowledge/; }
location ^~ /knowledge/ {
    proxy_pass http://127.0.0.1:8767/;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Real-IP $remote_addr;
}
```

服务启动命令为 `uvicorn app:app --host 127.0.0.1 --port 8767`，工作目录为 `/opt/knowledge-web`，使用该项目自己的虚拟环境。手机入口是 `https://121.40.145.1/knowledge/`。部署前先在服务器检查 Nginx 配置，再重载；不要覆盖原旅游站配置。

现有 IP HTTPS 证书曾显示 **2026-12-18 到期**。正式使用前需确认自动续期成功，并让 Nginx 在续期后重新加载证书。

## 当前范围

已完成阅读框架和演示内容。跨设备笔记同步、自动采集、人工审核后台、稳定的服务端音频生成、定时提醒仍属于下一阶段。MacroDroid 可以在手机本地定时提醒并打开固定的 `/knowledge/report/morning` 或 `/knowledge/report/evening`；提醒本身不依赖 PWA 推送。
