# 免费 15 分钟预约（仅本地／预览）

与现有付费诊断分开。不付款、不发自动消息、不读日历。访问者选已开放的时段，在表单里仅留一种可联系的方式；提交显示北京时间及「待确认」。站主在鉴权后的 API 查看并确认，再自行联系。重复预约由 D1 的时段主键阻止。提交后网络中断且未收到回执时，保留当前页面和表单内容，重试同一次请求；同一请求只返回原来的最小回执，其他占用请求返回 409。表单不会把联系人信息写入浏览器存储。

## 取舍

复用 [Cloudflare 的本地 D1 与预编译语句](https://developers.cloudflare.com/d1/best-practices/local-development/)，表单放入 Quartz 既有静态页发布路径，预约数据和管理操作不混入博客构建。[Cal.com 自托管](https://cal.com/docs/self-hosting/docker) 可承担完整日历系统，但其 Docker 服务与 PostgreSQL 栈对于只需预先开槽、手动确认的首版额外增加服务维护。本实现不复刻日历同步、付款或自动通知。

## 本地验证

在仓库根目录构建（Node/npm 用仓库版本）：

```sh
npm ci
QUARTZ_ENABLE_INTRO_BOOKING=1 npm run build
npm run test:booking
cd services/intro-booking
npx --yes wrangler@4.148.0 d1 execute intro-booking-local --local --file schema.sql
npx --yes wrangler@4.148.0 dev --ip 127.0.0.1 --port 8787
```

在启动 Wrangler 前，创建仅自己可读的 `.dev.vars`，用随机值设置 `BOOKING_OWNER_TOKEN`，至少 32 个字符。该文件不进入 Git。公开接口默认拒绝请求，直到配置 `TURNSTILE_SITE_KEY` 和 `TURNSTILE_SECRET_KEY`。无真实挑战配置时，仍可本地验收管理端、SQLite 业务逻辑及模拟的 Siteverify 响应；正常浏览器提交需使用下述预览设置。仓库配置为本地测试：数据库 ID 是占位值，未绑定真实数据库、域名或线上路由。所有 API 和页面在同一来源，打开 `http://localhost:8787/intro/`；如果沿用命令中 IP 启动，`http://127.0.0.1:8787/intro/` 也可访问。没有刚创建的未来时段时，表单不可提交。

仅使用合成联系人数据进行本地或预览验证。以下例子使用当前 shell 已安全设置的 `BOOKING_OWNER_TOKEN`，不要把真实令牌写进命令历史、PR 或截图：

```sh
base=http://127.0.0.1:8787
# startsAt 是未来 30 天内的 UTC 时间，以 15 分钟为单位。替换成自己的测试时段。
curl -fsS -H "Authorization: Bearer $BOOKING_OWNER_TOKEN" \
  -H 'Content-Type: application/json' --data '{"startsAt":"2026-12-06T01:00:00.000Z"}' \
  "$base/api/intro/owner/slots"
curl -fsS -H "Authorization: Bearer $BOOKING_OWNER_TOKEN" "$base/api/intro/owner/bookings"
curl -fsS -H "Authorization: Bearer $BOOKING_OWNER_TOKEN" \
  -H 'Content-Type: application/json' --data '{"id":"替换成收到的预约 ID"}' \
  "$base/api/intro/owner/confirm"
```

## 人机验证与独立预览

- 使用 [Turnstile 全局挂件](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/) 和独立预览主机。只允许挂件访问对应主机；使用独立 D1 和合成联系人。公开 site key 可通过时段接口返回；secret key 只作为 Worker 密钥配置，不能提交到 Git。后端只向 Siteverify 发送 secret 和挑战 token，校验成功、主机和操作名 `intro_booking` 后才写 D1，不发送联系信息。网络或供应商报错不会放行，也不会记录挑战 token。
- 从实际境内浏览器路径跑一次真实全局挂件，记录脚本和 iframe 可达、挑战完成以及 Worker 回执。加验验证码过期、网络中断后同一预约请求保留 UUID、生成新挑战 token、D1 最终只有一条记录；保留窄屏、键盘与重试验证。只在可用的境外路径或模拟运输层测试，不视为境内验收通过。不要把 [Cloudflare 中国版](https://developers.cloudflare.com/turnstile/get-started/turnstile-in-china/) 域名当作全局版故障回退：中国版是独立 Enterprise 权益，验证请求要求中国大陆源 IP。
- 在有空余规则时，使用 zone 的 [Free WAF 路径级速率限制](https://developers.cloudflare.com/waf/rate-limiting-rules/#availability)，计数按 IP，仅匹配 `/api/intro/bookings`，上线前核对同 zone 其他主机是否使用该路径，并验证预约详情、首页及管理端不被影响。无空余时先验证替代限流，不占用现有规则，不自动升级套餐。 模拟已写入但客户端没收到回执、下次 POST 收到 429（包括非 JSON 拦截页）：页面保留字段和同一 UUID，等待 `Retry-After` 后才允许手动重验。不带该头时默认等待 10 秒，与计划中的 Free WAF 缓解窗口一致；若上线规则改变，复核此回退。最后仍须在隔离环境确认返回原回执且 D1 只有一条。

## 上线门槛与回退

- 先用独立的测试环境验收。生产需要经批准后设置真实 D1、有限的同域 Worker 路由 `xiaohui.cool/api/intro/*`、密钥管理、定时清理及请求速率限制和真实人机验证。公开表单的同源校验不能代替反滥用控制。只限定预约路由，保留原 Cloudflare Pages 域名和网站内容；不要部署提交里的本地配置。
- 对公众开放前核对空时段、重叠提交、管理端拒绝未授权访问、北京时间、窄屏可操作性和约 30 天从活动数据库删除的策略。D1 [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) 始终保留可恢复历史（Free 7 天，Paid 30 天），活动记录删除后不能承诺恢复副本立即抹除。除站主外不能读联系人；公开状态不含联系人。管理请求也需禁用响应缓存；不要把包含联系信息的管理响应或请求体送入日志。
- 首页入口、预约页及其静态资源在默认构建里均关闭。API 和保护措施都通过后才设置构建变量 `QUARTZ_ENABLE_INTRO_BOOKING=1`。关闭变量并重新构建可移除入口和预约页；停用 API 路由可停止新请求，表单此时不能提交。停用不等于已删除数据，保留清理能力并独立审阅已存记录。
