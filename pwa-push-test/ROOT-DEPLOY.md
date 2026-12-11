# 已通过 root SSH 登录的云服务器：部署步骤

> 当前版本已改为使用现有网站的 `/pwa-test/` 路径。请改看 [PATH-DEPLOY.md](PATH-DEPLOY.md)。本页此前的 `nip.io` 独立域名方案已在这台阿里云内地服务器上被备案拦截，不应继续用于外网部署。

你的服务器已确认是 **Ubuntu 22.04.5 LTS**，使用 root SSH 登录，目前只有公网 IP。目录中有 `/www`，但这不能证明是否装了宝塔或已运行网站。先在服务器终端执行下面的只读检查：

```bash
cat /etc/os-release
command -v python3
command -v nginx
command -v certbot
ss -lntp | grep -E ':(80|443)[[:space:]]' || true
test -d /www/server/panel && echo '可能安装了宝塔面板'
```

若 80/443 已有网站服务或安装了宝塔，保留现有配置，在该服务里为新站点添加反向代理；不要直接替换原有网站。

## 1. 准备测试网址和上传包

**只有公网 IP 时**，可先尝试免费的动态解析域名。先到云服务器控制台复制这台机器的**真实公网 IPv4**；不要直接使用下面的 `1.2.3.4` 示例。假设真实公网 IP 是 `1.2.3.4`，测试网址才写成 `1-2-3-4.nip.io`。它会把网址里的 IP 解析回公网 IP；不需要购买域名。先在服务器上验证：

```bash
getent ahostsv4 1-2-3-4.nip.io
```

把示例 IP 换成你的真实公网 IP，并核对输出等于云控制台显示的 IP。如果输出没有解析到该 IP，就不要继续证书步骤，改用自己控制的域名。这个第三方域名只适合临时测试；将来换正式域名后，手机需要重新安装 PWA 并订阅通知。

云平台安全组开放 TCP 80、443。注意截图中的 `i-bp...` 是服务器主机名，上传时要用公网 IP 或已配置的 SSH 别名。

在本机 Windows PowerShell 执行（替换 IP）：

```powershell
scp E:\code\workplace1\pwa-push-test-upload.zip root@服务器公网IP:/root/
```

也可以用当前远程文件管理器把 ZIP 上传到服务器 `/root/`。

## 2. 安装测试程序（Ubuntu/Debian）

以下均在服务器的 root 终端执行：

```bash
apt update
apt install -y python3 python3-venv python3-pip unzip
useradd --system --home-dir /opt/pwa-push-test --shell /usr/sbin/nologin pwatest
mkdir -p /opt/pwa-push-test
unzip -o /root/pwa-push-test-upload.zip -d /opt/pwa-push-test
cd /opt/pwa-push-test
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
chown -R pwatest:pwatest /opt/pwa-push-test
```

若 `useradd` 显示 `user already exists`，确认这个用户确实是之前为本项目建立的，再继续。

生成测试口令：

```bash
python3 -c 'import secrets; print(secrets.token_urlsafe(18))'
nano /opt/pwa-push-test/.env
```

在 `.env` 写入两行，替换邮箱和口令：

```dotenv
VAPID_SUBJECT=mailto:你的邮箱@example.com
TEST_ACCESS_CODE=刚生成的口令
```

保存后执行：

```bash
chown pwatest:pwatest /opt/pwa-push-test/.env
chmod 600 /opt/pwa-push-test/.env
cp /opt/pwa-push-test/deploy/pwa-push-test.opt.service.example /etc/systemd/system/pwa-push-test.service
systemctl daemon-reload
systemctl enable --now pwa-push-test
systemctl status pwa-push-test --no-pager
curl http://127.0.0.1:8766/api/config
```

`curl` 应返回 `publicKey`。服务只监听服务器本机 8766 端口，不需要对公网放行此端口。失败时运行 `journalctl -u pwa-push-test -n 50 --no-pager` 查看错误。

## 3. 发布 HTTPS 网站

**如果服务器已用宝塔或其他面板管理网站**：在面板的“网站”中新增测试站点，例如 `1-2-3-4.nip.io`，站点类型选纯静态；进入该站点“设置 → 反向代理”，添加代理，目标地址填 `http://127.0.0.1:8766`；再到“设置 → SSL”申请 Let's Encrypt 证书并启用强制 HTTPS。面板版本的菜单名称可能略有差异。确保新站点不覆盖已有域名，也不要另外安装一份 Nginx。

**如果没有现有网站服务，且是 Ubuntu/Debian**：

```bash
apt install -y nginx certbot python3-certbot-nginx
cp /opt/pwa-push-test/deploy/nginx.conf.example /etc/nginx/sites-available/pwa-push-test
nano /etc/nginx/sites-available/pwa-push-test
```

把文件中的 `server_name push.example.com;` 换成测试域名，例如 `server_name 1-2-3-4.nip.io;`，再执行：

```bash
ln -s /etc/nginx/sites-available/pwa-push-test /etc/nginx/sites-enabled/pwa-push-test
nginx -t
systemctl reload nginx
certbot --nginx -d 1-2-3-4.nip.io
```

最后一条命令也要换成自己的测试域名。证书签发需要域名已解析，且公网能访问服务器的 80 端口。临时域名是否可签发证书要以 Certbot 的结果为准。没有可信 HTTPS 时，手机 Chrome 无法完成网页推送测试。

## 4. 手机测试

在一加 15T 的 Chrome 打开 `https://你的域名/`：

1. 确认页面显示“安全连接：通过”“浏览器推送：支持”；
2. Chrome 菜单里选“添加到主屏幕/安装应用”，从桌面图标重新打开；
3. 输入 `.env` 中的测试口令，点“开启通知”并允许权限；
4. 点“发送测试通知”，点击收到的通知，确认进入帖子详情；
5. 再做一次锁屏测试，检查后台到达情况。

如果页面说“已交给 Chrome 推送通道”但手机没有通知，先查 Chrome/网页应用通知权限、ColorOS 后台和省电设置，再检查手机当前网络是否能连接 Google 推送服务。

## 5. 可选：每天 20:30 自动发测试晚报

```bash
cp /opt/pwa-push-test/deploy/pwa-daily.opt.service.example /etc/systemd/system/pwa-daily.service
cp /opt/pwa-push-test/deploy/pwa-daily.timer.example /etc/systemd/system/pwa-daily.timer
systemctl daemon-reload
systemctl enable --now pwa-daily.timer
systemctl list-timers pwa-daily.timer --all
```

定时任务使用北京时间；应先完成即时通知测试，再启用。更新程序时保留 `/opt/pwa-push-test/data/` 中的数据库和 VAPID 密钥。
