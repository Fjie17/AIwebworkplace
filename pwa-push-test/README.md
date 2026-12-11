# 晚报 PWA 推送测试

> 当前版本已改为与现有旅游攻略网站共用公网 IP 的 `/pwa-test/` 路径。请优先阅读 [PATH-DEPLOY.md](PATH-DEPLOY.md)。下方独立域名部署说明是此前测试方案，不适用于这台阿里云内地服务器上的 `nip.io` 域名；该域名已被备案拦截。

这是给 Android Chrome 使用的独立测试版。它能添加到桌面、订阅网页推送、立即发送一条测试通知，并在点击通知后打开 `/post/demo`。也提供每天 20:30（北京时间）发送同一篇测试帖子的可选定时任务。

**当前只是测试产品**：帖子内容固定，没有账号、编辑后台或正式的每日内容管理。Chrome 使用的网页推送通道是 Google FCM；国内网络和 ColorOS 后台策略可能影响到达率，必须在一加手机上实测。服务器“已发送”仅表示推送服务接受请求，不等于手机已显示通知。

## 上传前准备

需要：

1. 一台可 SSH 登录的 Ubuntu 22.04/24.04 云服务器（其他 Linux 可参照调整）；
2. 一个指向这台服务器的域名，例如 `push.example.com`；
3. 云平台安全组放行 TCP 80、443，服务器能向外访问 `https://fcm.googleapis.com`；
4. 一个可接收邮件的联系邮箱，用作 VAPID 联系地址；
5. 手机 Chrome 与正常网络连接。

PWA 的推送需要 HTTPS。直接用公网 IP 的普通 HTTP 地址，手机浏览器无法订阅推送。服务器的 8766 端口只监听本机，不需要在安全组开放。

先在域名控制台添加 **A 记录**：`push` → 云服务器公网 IPv4。如果你的完整域名不是 `push.example.com`，下面所有示例都换成自己的域名。

## 1. 从电脑上传

在 Windows PowerShell 中，假设 SSH 用户是 `ubuntu`，服务器 IP 是 `1.2.3.4`：

```powershell
scp E:\code\workplace1\pwa-push-test-upload.zip ubuntu@1.2.3.4:~/
ssh ubuntu@1.2.3.4
```

仓库根目录的 `pwa-push-test-upload.zip` 已包含所有要上传的程序、页面、图标和配置样例。**不用上传**工作区的其他项目或根目录 `.env`。首次部署时也不要上传 `data/`；程序会在服务器上生成数据库和 VAPID 密钥。

## 2. 在 Ubuntu 安装程序

以下命令在服务器的 SSH 窗口执行。若 SSH 用户不是 `ubuntu`，后面的配置样例中也要同步更换用户名与 `/home/用户名/` 路径。

```bash
sudo apt update
sudo apt install -y python3-venv python3-pip unzip nginx certbot python3-certbot-nginx
mkdir -p ~/pwa-push-test
unzip -o ~/pwa-push-test-upload.zip -d ~/pwa-push-test
cd ~/pwa-push-test
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

创建服务器专用配置。先生成随机口令：

```bash
python3 -c 'import secrets; print(secrets.token_urlsafe(18))'
nano .env
```

在 `.env` 中写两行，替换成自己的邮箱和刚生成的口令：

```dotenv
VAPID_SUBJECT=mailto:you@example.com
TEST_ACCESS_CODE=把随机口令粘贴到这里
```

保存后限制读取权限：

```bash
chmod 600 .env
```

这个口令只用于防止别人通过公开测试站点注册设备或反复发送通知。手机页面会要求输入它。不要把 `.env` 上传到公开代码仓库。

## 3. 启动后台服务

把样例复制到 systemd 目录并编辑：

```bash
sudo cp deploy/pwa-push-test.service.example /etc/systemd/system/pwa-push-test.service
sudo nano /etc/systemd/system/pwa-push-test.service
```

把文件里的所有 `YOUR_USER` 改成真实 SSH 用户名。例如 `ubuntu` 用户应有 `User=ubuntu`、`WorkingDirectory=/home/ubuntu/pwa-push-test`，并对应修改 `EnvironmentFile` 与 `ExecStart`。

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now pwa-push-test
sudo systemctl status pwa-push-test --no-pager
curl http://127.0.0.1:8766/api/config
```

最后一条应返回一段 `publicKey`。若服务没有启动，查看：

```bash
sudo journalctl -u pwa-push-test -n 50 --no-pager
```

## 4. 配置域名和 HTTPS

```bash
sudo cp deploy/nginx.conf.example /etc/nginx/sites-available/pwa-push-test
sudo nano /etc/nginx/sites-available/pwa-push-test
```

把 `server_name push.example.com;` 改成你的完整域名。然后：

```bash
sudo ln -s /etc/nginx/sites-available/pwa-push-test /etc/nginx/sites-enabled/pwa-push-test
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d push.example.com
```

在 `certbot` 命令里也替换成自己的域名。证书成功后，在电脑浏览器访问 `https://你的域名/`，应能看到“晚报测试”页面。证书验证要求域名已解析到该服务器，并且 80 端口可从公网访问。

## 5. 在一加 15T 上测试

1. 用 **Chrome** 打开 `https://你的域名/`。确认地址栏有安全连接，页面状态“安全连接：通过”“浏览器推送：支持”。
2. 点 Chrome 右上角 **⋮ → 添加到主屏幕 / 安装应用**。部分 Chrome 版本会直接在页面显示“添加到桌面”按钮。安装后从桌面图标重新打开。
3. 输入服务器 `.env` 里的 `TEST_ACCESS_CODE`，点 **开启通知**，在系统弹窗里点 **允许**。页面应显示“通知权限：已允许”“设备订阅：已订阅”。
4. 点 **发送测试通知**，等候手机通知栏出现“晚报测试消息”。点击它，应打开“这是一篇可从通知直达的晚报”详情页。
5. 再做一次锁屏测试：等待 30 秒后重复发送，立刻锁屏，观察是否收到。再隔一段时间测试 Chrome 没在前台时的情况。

页面在窄屏、系统字体放大、深色模式和底部手势区域都做了自适应布局。真正的显示效果仍以你的手机实测为准。

## 6. 可选：每天 20:30 自动发测试晚报

立即从服务器手动向已订阅设备发送一次（先完成手机订阅）：

```bash
cd ~/pwa-push-test
set -a
. ./.env
set +a
.venv/bin/python send_daily.py
```

它会显示 `sent=... failed=... expired=...`。要设成每天北京时间 20:30：

```bash
sudo cp deploy/pwa-daily.service.example /etc/systemd/system/pwa-daily.service
sudo cp deploy/pwa-daily.timer.example /etc/systemd/system/pwa-daily.timer
sudo nano /etc/systemd/system/pwa-daily.service
```

把 service 文件中的全部 `YOUR_USER` 改成真实用户名，然后：

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now pwa-daily.timer
systemctl list-timers pwa-daily.timer --all
```

确认列表里的下次执行时间正确。这个定时任务发送的是固定测试帖，正式内容需要后续接入帖子数据源。`Persistent=true` 表示服务器在定时点离线时，恢复后会补发一次。

## 常见问题

| 现象 | 检查点 |
|---|---|
| “需要 HTTPS” | 使用 `https://` 域名，完成证书配置；公网 HTTP 不支持网页推送。 |
| “浏览器推送：不可用” | 确认用的是 Chrome，浏览器已更新，网页不是微信内置浏览器。 |
| “通知未获允许” | Chrome 网站设置里允许该域名的通知；ColorOS 的应用通知设置中也允许 Chrome 或已安装的网页应用通知。 |
| 点开启通知失败，提示推送服务不可用 | 手机 Chrome 可能连不上 Google FCM；换网络重试。国内环境是本方案最需要验证的风险。 |
| 页面显示“已交给 Chrome 推送通道”，手机却没弹出 | 检查 Chrome/网页应用通知权限、勿扰模式、ColorOS 省电或后台限制，再做锁屏和不同网络测试。 |
| 发送时提示 502 | 云服务器无法正常连接推送通道；查看 `journalctl` 和服务器对 `fcm.googleapis.com` 的连通性。 |
| 发送时提示 403 | 页面输入的测试口令与服务器 `.env` 不一致。 |
| 更新代码后旧手机收不到 | 必须保留服务器 `data/` 内的 VAPID 密钥和订阅数据库。密钥丢失时需在手机上清除旧网站数据并重新订阅。 |

## 上传清单与数据位置

上传包包含：`app.py`、`send_daily.py`、`requirements.txt`、`static/`（页面、脚本、样式、图标、PWA 清单）、`deploy/`（配置样例）和本说明。服务器首次运行后会新建 `data/`，其中的 `vapid_private.pem` 与 `subscriptions.sqlite3` 必须保密并妥善备份。更新代码时不要覆盖或删除 `data/`。
