# 与现有网站共用公网 IP 的路径

当前测试版可以放在现有旅游攻略网站的 `/pwa-test/` 路径下。旅游攻略仍保留在 `/`。本文件只描述路径共存；`http://121.40.145.1/pwa-test/` 可测试页面和帖子跳转，**网页推送仍需要可信 HTTPS**。

## 更新服务器程序

先重新上传最新版 `pwa-push-test-upload.zip` 到服务器 `/root/`。保留 `/opt/pwa-push-test/data/` 和 `.env`；它们存有订阅数据库、VAPID 密钥和测试口令。然后在服务器执行：

```bash
unzip -o /root/pwa-push-test-upload.zip -d /opt/pwa-push-test
chown -R pwatest:pwatest /opt/pwa-push-test
chmod -R go-w /opt/pwa-push-test
systemctl restart pwa-push-test
curl -fsS http://127.0.0.1:8766/api/config
```

## 修改现有网站的 Nginx 配置

要找到**正在服务旧旅游攻略首页的 server 块**，在其中插入 `deploy/nginx-path-location.conf.example` 的两段 `location`。不要把它们直接写入 `/www/server/panel/vhost/nginx/` 下一个新的 `.conf` 文件，因为 Nginx 在 `http` 层加载这些文件，单独的 `location` 会报错。也不要把旧站的 `server_name` 改成新项目，或覆盖旧站的 `location /`。

保存后先检查，再重载：

```bash
/www/server/nginx/sbin/nginx -t -c /www/server/nginx/conf/nginx.conf
/www/server/nginx/sbin/nginx -s reload -c /www/server/nginx/conf/nginx.conf
```

第一条必须显示 `test is successful` 才能重载。接着检查：

```bash
curl -fsS -H 'Host: 121.40.145.1' http://127.0.0.1/pwa-test/api/config
```

返回 `publicKey` 后，分别打开 `http://121.40.145.1/` 和 `http://121.40.145.1/pwa-test/`，确认旧站和测试站都正常。前者不应变化。

## 关于通知

Chrome 在公网 IP 的 HTTP 页面上不会开放 Service Worker/Push API。路径后缀解决的是网站共存，不能替代 HTTPS。若要沿用 IP，需要一张被 Chrome 信任且包含 `121.40.145.1` 的 IP 证书；也可把测试应用放在独立的可信 HTTPS 域名或临时通道上。
