# Cloudflare Pages 部署指南

## 当前运行时约定

2026-11-02：用户确认遇到依赖运行时不兼容时升级运行时，而非继续暂缓依赖更新。
项目升级到 chokidar 6；它要求 Node >=22.22。项目 `engines.node` 因此为
`>=22.22.0`，不再宣称支持 Node 20 或旧 Node 22。

`.node-version` 和 `.nvmrc` 均固定为 `22.23.4`；GitHub Actions 读取
`.node-version`，Docker 使用 `node:22.23.4-slim`。这是
[Node 官方发行索引](https://nodejs.org/dist/index.json) 中截至 2026-11-02 的
最新 Node 22 LTS 安全补丁（2026-10-20），保持既有 22.x 主版本而非跳至新主版本。

保留 `.npmrc` 的 `engine-strict=true`。不要用 `--force`、关闭引擎检查或忽略
安装错误来绕过不兼容。用 npm 与仓库 lockfile 安装，不盲目补装旧 native 包。

## 安装与验证

```bash
nvm install
nvm use
node --version # v22.23.4
npm ci
npm run check
npm test
npm run build:cf
```

`postinstall` 会验证 native git binding 并安装仓库 hooks。正式构建输出为
`public`；生产分支为 `v4`。更改应经隔离分支、独立审查、最新 SHA CI 与预览验收，
再普通合并；不要直接推送生产分支或重写已有内容分支。

## Cloudflare 配置边界

仓库版本文件不是已读取的 Cloudflare 控制台配置。平台可能存在显式
`NODE_VERSION` 覆盖；若有，预览与生产应与已验证的 `22.23.4` 对齐。
需要从实际构建日志确认 Node 版本及安装结果，不能仅凭提交版本文件宣称平台已升级。
若控制台未登录，停在具体登录/配置确认处，不新建凭据或绕过授权。

建议配置：构建命令 `npm run build:cf`、输出目录 `public`、生产分支 `v4`。
这是仓库推荐值，并非声称已自动修改线上设置。保留现有 Git 集成部署流程，
无需额外手动部署；不要为验证反复触发生产发布。

## 故障定位与发布验收

- `EBADENGINE`：比较实际 Node、`.node-version` 和依赖 engines；升级到受支持且
  已验证的版本，不关闭 `engine-strict`。
- lockfile 不一致：在隔离分支正规更新 lock，核 diff 后执行 `npm ci`；不要删除
  平台可选依赖元数据来“修复”安装。
- 字体或其他远程资源 fetch 失败：保留原始错误，区分网络环境限制与代码问题；
  不关闭 TLS 校验，不把失败构建算作通过。
- Cloudflare 部署成功后，核部署对应的 commit SHA、正式站 build 标识，验证搜索、
  SPA 跳转与实际 WebMCP 搜索/阅读/当前文章调用。合并不等于已部署。

WebMCP 继续默认开启，只提供公开只读工具；本运行时升级不扩大数据、权限或发布内容范围。

## `www.xiaohui.cool` 重定向（#113）

2026-12-05 15:34 UTC 复查：公网 GET 到 `www` 首页、带查询参数的现有文章路径都返回
522，主域对应 URL 返回 200。Google 公共 DNS 给两个主机返回了相同的 Cloudflare
IPv4，未公开 CNAME。代理后的 DNS 结果不暴露真实源站或项目绑定，不能据此断定
哪个源站、记录或项目导致超时。

1. **只读确认。** 在 Cloudflare 的 `xiaohui.cool` 区域对照两条 DNS 记录的类型、
   目标和代理状态、证书对 `www` 的覆盖，以及 Pages 自定义域名、Worker 路由、
   Single/Bulk Redirect 和旧 Page Rules。记录当前值、规则顺序和规则 ID，
   核对是否已有预期跳转，避免新增冲突规则。如果无法进入配置页面，不猜测绑定或改 DNS。
2. **变更候选。** 若确认 `www` 已代理且 TLS 可用、没有其他用途，并且缺失或未命中
   跳转，用区域的 Single Redirect 在到达源站前匹配精确主机
   `http.host eq "www.xiaohui.cool"`，动态目标
   `concat("https://xiaohui.cool", http.request.uri.path)`，开启 **Preserve query string**。
   优先纠正已存在的同目的规则，不建立第二条。不要改主域 DNS、内容、canonical、
   站点地图，也不要指望 Pages 产物的 `_redirects` 修复尚未到达 Pages 的流量。
3. **先用 302 验收。** 获得适用授权后，保存原规则设置及顺序，先以 302 应用同一规则。
   对首页、带 `?redirect_probe=%E4%B8%AD&repeat=1&repeat=2` 的编码文章路径、以及
   `/agent-audit` 用普通 GET（不要跟随重定向），确认 `www` 首跳为 302，Location
   精确指向主域的原路径和查询，再单独确认该主域 URL 直接返回 200。使用无旧跳转缓存
   的浏览器打开 `www` 下的旧文章链接
   `/society/judge/为什么事实讨论会变成人格攻击#为什么事实讨论会变成人格攻击`，
   确认最终 URL 保留 fragment，且确实滚动到唯一的旧锚点；再验证 `www/agent-audit`
   经由主域短地址最终抵达原文。不要把短地址页面的跳转误算成边缘规则的首跳。
4. **切换 301 并复验。** 以上通过后，仅把该规则的 302 改为 301，运行下述严格检查：
   `www` 首跳必须是 301 或 308、Location 精确匹配主域路径和查询，主域直接返回 200。
   再复验短地址、旧锚点、canonical 与 Sitemap。Google Search Console 的实时抓取、
   Validate fix 和是否重新收录是独立验收，不能从普通公网状态推断。未获适用授权
   不提交 Validate fix。
5. **回滚边界。** 若出现环路、路径或查询丢失，或主域受影响，仅禁用新规则或恢复
   原规则并复测两个主机。规则回滚不能清除访客浏览器已经缓存的 301 或 308，因此
   不跳过 302 阶段。如果发现未代理或证书未覆盖，先用单独的变更计划处理，不默认
   替换现有记录。

```bash
node --test scripts/check-www-redirect.test.mjs # 无外部网络；覆盖 522、环路及查询丢失
node scripts/check-www-redirect.mjs            # 公网只读 GET，失败时返回非零
```

参考：[Cloudflare 的 www 跳转示例](https://developers.cloudflare.com/rules/url-forwarding/examples/redirect-www-to-root/)、
[Single Redirect 状态码与缓存](https://developers.cloudflare.com/rules/url-forwarding/single-redirects/settings/#dynamic-url-redirect)、
[规则执行顺序](https://developers.cloudflare.com/ruleset-engine/reference/phases-list/#request-phases)、
[HTTP fragment 继承](https://www.rfc-editor.org/rfc/rfc9110.html#section-10.2.2)、
[522 的含义](https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-522/)。
