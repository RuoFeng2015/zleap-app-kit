---
name: zleap-cloud-app
description: Build, modify, debug and deploy zleapOS 云开发 (App Cloud) apps — manifest.json with "schema":"zleap.app/2", Cloud SDK (zl.cloud database / files / callFunction), sandboxed iframe UI, and the zleap-app CLI (check / pack / publish / install / diagnose). Use when a project contains a zleap.app/2 manifest or src/zleap-sdk, imports zl from the zleap SDK, or the user mentions zleapOS, 云开发, App Cloud, 应用中心, 云开发控制台, create-zleap-app or zleap-app, or asks to create a new zleapOS app.
---

# zleapOS 云开发应用：开发、调试、部署到自己桌面

zleapOS 云开发应用 = 一个网页（运行在 zleapOS 桌面的沙箱 iframe 里）+ 一份 `manifest.json`。
数据库、文件、后台任务都由平台代管，前端通过 Cloud SDK 调用。上线到生产、给同事用、云函数签名激活，见 skill `zleap-cloud-app-release`。

## 0. 先判断项目形态

| 看到 | 说明 | 构建/打包目录 |
| --- | --- | --- |
| `vite.config.ts` + `src/cloud/` + `scripts/zleap.mjs` | create-zleap-app 的 React 模板（组件化、复杂界面） | `dist/`（构建产物） |
| `package.json` 里 `"zleap": { "packageDir": "app" }` + `app/main.js` + `scripts/zleap.mjs` | create-zleap-app 的 vanilla 模板（原生 HTML/JS，不用构建，表单 / 列表 / 统计类首选） | `app/` |
| 根目录 `index.html` + `main.js` + `sdk/`，没有 package.json | `zleap-app init hosted-package` 的原生模板 | 项目根目录 |
| 都没有 | 新建项目，见第 1 节 | — |

几种形态的 SDK 是同一套 API，只是来源不同：React 模板从 npm 包 `@zleap-ai/app-sdk` 导入（`/host` 宿主能力、`/workspace` 工作区），
以 `node_modules/@zleap-ai/app-sdk/dist/types/*.d.ts` 为准（SDK 与 `@zleap-ai/app-cli` 各自独立发版，版本号不必相同）；vanilla 模板用 `app/sdk/*.js`（`npm install` / `npm run deploy` 从同一个 npm 包复制，不要手改）；原生模板用项目里的 `./sdk/*.js`。
参考资料里写 `./sdk/index.js` / `./sdk/zleap-sdk.js` 的地方，在 React 模板里分别对应 `@zleap-ai/app-sdk` / `@zleap-ai/app-sdk/host`。

## 开发路线：先查现成能力，再补云函数（所有模板都一样）

React 模板、vanilla 模板、原生模板走同一条路线。目的是不重复造轮子、少踩运行时限制：

1. **先查当前用户能用什么**（项目里已配好 MCP 服务 `zleap-app`，见 `.mcp.json`；没登录时 MCP 工具会报未登录，请用户先 `npm run login`）：
   - 当前会话没有加载 MCP 工具时，用等价的命令行（都在项目目录运行）：`npx zleap-app business search --query 待办`、
     `npx zleap-app business get --operation "GET /api/v1/todos"`、`npx zleap-app business call --operation "POST /api/v1/todos" --input-file in.json --dry-run`
     （`in.json` 按 `business get` 返回的 `input_schema` 写，形如 `{"query": {...}}` / `{"body": {...}}`）；
   - `os_business_search(query)`：按需求搜索当前账号有权限的 OS 接口（待办、文件、日程、项目、AI 生成文字、定时任务……），中文、英文关键词各搜一次。**先看返回的 `page_api.enabled`**：`false` 表示这个部署没开放页面 API，页面里 `api.fetch` 一律失败，改用 SDK 能力、集合或云函数，并告诉用户；
   - `os_business_get(operation)`：读契约和页面写法 `page_call`（`page_unavailable` 非空表示页面不能直接调，结果里给替代方案）。操作键是「方法 + 完整路径」，如 `POST /api/v1/agents/complete`，写错时报错里会给出可能的键；字段的取值和单位看 Schema 里的 `description`（如待办 `status` 只有 todo / done，OS 接口的时间是**秒级**时间戳，而 `Date.now()` 和云数据库是毫秒）；
   - `os_business_call(operation, input)`：用用户自己的账号试调。读接口直接调；**写 / 删接口先传 `dry_run: true`**（只校验参数、预览请求，不写数据），真正调用会改用户的真实数据，要调就先告诉用户、试完删掉；
   - 页面里要 AI 生成内容或扫描件/图片视觉 OCR：用 `POST /agents/complete`（指定 `agent_id` 时先调 `GET /agents` 取有效**整数** `id`，不可传字符串；多模态视觉 OCR 可传 `images` 最多 5 张 PNG/JPEG/WebP Base64 Data URI；要 JSON 传 `output_schema`，结果在 `data.result`；涉及日期把今天和两周日历写进提示词；Schema 会随 system 发给模型，可选值用 `enum` 限定、代码再核对；模型耗时波动大，界面写「通常 30–90 秒」并显示已等待秒数，`timeout_ms` 是整次上限（服务端最多 110 秒，超时 40049、`data.reason=timeout`），`max_retries` 0–1，失败给「重试」按钮；生成不写数据，超时提示「生成超时」即可，不要说「保存结果未知」）。没有页面参与（定时、触发器）才用后台能力 `os.agent.complete`。写法见文档「Cloud SDK 使用 → 调用 AI 生成内容」；
   - **已开放的多维表格与只读通讯录**：`GET /auth/me`、`GET /departments`、`GET /departments/{dept_id}/members` 以及多维表格 `/bitable/bases`（必传 `space_id`，可从 `GET /auth/me` 取 `home_space_id`）、`tables`、`fields`（字段类型键名为 `type`，不是 `field_type`）、`records` 已对页面开放；仅管理员写接口与平台控制接口不开放；
   - `app_capabilities_search` / `app_capability_get`：平台后台能力；`app_sdk_get` / `zleap://sdk/guide`：SDK 能力与类型；`app_spec_get(section=model)`：Manifest 字段。
2. **OS 已有的数据和功能直接用**：页面里 `zl.cloud.os.api.fetch('/路径')`（不带 `/api/v1`），按使用者权限执行，不要在应用里另存一份。
   `api.fetch` 不依赖云环境：**只调 OS 接口、没有集合 / 云函数 / 云文件的应用，不要调用 `zl.cloud.init` 和 `zl.cloud.os.ready()`**（这类应用平台不准备云环境，`ready()` 会报 `ENV_FORBIDDEN`），连接状态以第一次 `api.fetch` 成功为准。模板里的 `init`/`ready` 是给云数据库用的，删掉集合时一并删掉。集合和 OS 接口混用时两边分开降级：数据库没就绪时 OS 数据照常显示，只在用到集合的区块提示稍后重试。
3. **应用自己产生的数据才建集合**（`db.collection`，在 manifest 声明）。
4. **以上都没有的后端逻辑才写云函数**（references/cloud-functions.md）。云函数不能调 OS 接口，需要 OS 数据时由页面取到后传入。
   新建用 `npm run fn -- new <名称> [--collection 集合 --effect write]`（生成代码、类型声明，并写好 manifest 三处声明），不要手写这三处；`npm run fn -- list` 检查声明，`npm run fn -- run <名称> --event '{...}'` 在本机运行（数据落在 `.zleap/fn-data.json`，权限按声明核对，不连 OS）。

一个接口不可用时先找替代接口，搜不到再判断 OS 没有；不要猜接口路径，也不要读平台源码。

## 1. 新建项目（非交互，适合 AI 执行）

```bash
npm create zleap-app@latest <目录> -- --appid <appid> --name "<应用名>" -y
# 已知 OS 地址时加：--target https://os.example.com
# 表单 / 列表 / 统计这类不需要组件化的应用，加 --template vanilla：不装 React/Vite，不用构建，部署更快
```

`appid` 由平台生成，**不能自己编**。还没有应用时**不带 `--appid`** 生成项目，然后请用户运行 `npm run login`：浏览器授权页会写明「新建应用「<应用名>」」，
用户核对确认码点允许后，平台创建应用（用户是管理员，一次授权只建一个），CLI 把 `appid`（`zl` + 16 位小写十六进制）写进 manifest。
用户已经有应用时，用 `--appid <appid>` 生成（或填进 manifest），不要再建新的。
要在平台示例应用（同事圈 `moments`、报销记录 `expense` 等）基础上改造时：**只有超级管理员**能用 MCP `app_examples_list` / `app_examples_pull`（或 `npx zleap-app examples list|pull`）拉完整源码，拉下来已去掉原 appid，`npm install` 后同样 `npm run login` 新建成自己的应用；非超级管理员会被拒绝，此时改用上面的脚手架从模板开始。
manifest 里写 `"appid": "<appid>"`，不要写 `app_key` 和 `publisher`。CLI 登录参数名是 `--app-key`，填的就是 appid；CLI 输出里的 `app_key` 字段也是 appid。
同事要一起开发，请管理员在控制台「团队」→「成员」里把他加为开发者。每个成员的每次上传都是一个开发版本，在控制台「版本管理」里可见；
成员可以在「版本管理」用「切换到此版本」运行同事上传、未发布的版本（只切自己的安装；非成员看不到开发版本）。带云函数的版本上传时平台自动签名、安装 / 切换 / 允许后台运行时自动绑定，appid 应用不需要签名激活操作。给全企业用 = 在「版本管理」里「发布为线上版本」，见 skill `zleap-cloud-app-release`。

### 新建应用时主动准备图标

图标是可选项，不得因为用户没有提供图标而阻断开发、检查或上传。新建应用或首次完善应用时，agent 应根据产品名称、目标用户、核心功能和整体视觉方向，主动生成一个简洁、辨识度高、适合小尺寸显示的应用图标，并把它作为应用包资源附上；不要长期使用平台默认图标。

- 优先使用可用的图像生成能力生成图标；没有图像生成能力时，创建一个简洁的本地 `icon.svg`，保证缩小到启动台图标尺寸仍清晰，避免细碎文字、复杂渐变和与产品无关的通用图案。
- 按项目形态把图标放进最终上传包的根目录。React 项目通常放在 `public/icon.svg`，确认构建后出现在 `dist/icon.svg`；vanilla 项目放在 `app/icon.svg`；其他项目放在实际上传目录的 `icon.svg`。不要只放在源码目录而遗漏构建产物。
- 图标应与应用概念、名称和界面主色协调。生成后先查看或预览图标，确认透明背景、边缘清楚、尺寸合适，再继续 `check` 和 `deploy`。
- 若 Manifest 需要填写 `icon` 字段，使用随包资源的相对路径，例如 `icon.svg`。字段和资源都不是必填项，无法生成或用户明确不需要时保留默认图标即可。

## 2. 硬性约束（违反就会在运行时失败）

1. **一切先在 manifest 声明**：集合 `data.collections` + 结构 `data.schemas`；权限 `runtime.capabilities.requires`。没声明的拿不到。
2. **集合结构上线即固定**：已建集合不随新版本更新 Schema；`additionalProperties` 缺省按 `false`；集合键 `^[a-z][a-z0-9_]{0,63}$`，不能用 `sys_`/`ac_`/`t_` 前缀。要改字段 → 新集合 + 迁移。动手改 schema 前先告诉用户这一点。
3. **沙箱**：opaque origin（无 `allow-same-origin`、`allow-popups`；桌面端含 `allow-downloads`，手机小程序仅 `allow-scripts`），CSP `connect-src 'none'`、`worker-src 'none'`、脚本/样式/字体只能来自包内。所以：不能 `fetch`/XHR/WebSocket、不能用 CDN 或在线字体、**禁止直接访问 `localStorage`/`sessionStorage`/`indexedDB`**（连 `try/catch` 外的 `typeof localStorage` 也会抛 `SecurityError`，兜底须整体包在 `try/catch` 内）、不能 `alert/confirm/prompt`、不能开 Worker、不能弹新窗口，`navigator.clipboard` 也不可用（复制用 `zl.app.setClipboardData({ data })`，manifest `host_api.requires` 声明 `clipboard.write`，在用户点击时调用，单次上限 32,768 字；大表导出优先写 OS 文件 `POST /files/write`、多维表格或桌面端 `Blob` 下载，走剪贴板须按 `<= 30,000` 字保留表头分片）。状态放内存或云数据库。
4. **环境由宿主决定**：用云数据库 / 云函数 / 云文件时 `zl.cloud.init({ env: zl.cloud.DYNAMIC_CURRENT_ENV })`，绝不写死 `'dev'`/`'prod'`；只用 OS 接口的应用不调 `init`/`ready()`（见上文开发顺序第 2 条）。
5. **容量、原件存储与内置能力红线**：单次 `limit` ≤ 100，`skip` ≤ 1000；单文档平台硬上限 **256 KiB**（业务建议 ≤ **240 KiB**）**且递归路径数 `maxDocumentPaths ≤ 256`（所有对象键与数组元素各计 1，嵌套深度 ≤ 16，超限报 `DOCUMENT_TOO_COMPLEX`）**——台账/数组型文档**严禁直接存多层嵌套对象数组**，须把每条记录 `JSON.stringify(item)` 存为 `string[]`（1 条记录仅占 1 路径）或按单条建档，总配额宽松（单绑定 10 GiB / 单环境 50 GiB / 单应用 100 GiB），**严禁把 PDF/图片按 Base64 分片存入云数据库集合**（原件必须存 App Cloud 存储或 OS 文件空间，库只存 `file` 元数据引用）；`partition: "shared"` 共享集合严禁按文档创建者（如 `stored.operator !== openid`）锁死整张台账，请用应用内 RBAC 表鉴权 + `expectedVersion` 乐观锁；`zl.cloud.callFunction({ data })` 传参须为纯 JSON 且 **≤ 256 KiB**（不可含 `undefined`/`NaN`/`Date`/类实例，建议在封装层统一递归剥离 `undefined`，否则本地报 `SCHEMA_INVALID`），**新增任何 `op` 或入参字段须同步更新 `manifest.json` 的 `input_schema`（`additionalProperties: false` 会直接 422 拒收）**，返回值须 **≤ 256 KiB**（大列表分页或按级合并，批量导出大文件前须校验体积防 `OUTPUT_INVALID`），同步等待上限 25 秒；**`zl.cloud.os.api.fetch` 必须同时校验 `response.ok` 与 `json.code === 0`（平台业务错误常返 HTTP 200 + 非零 `code`），且严禁经 `os.api.fetch` 直调二进制 `/spaces/.../objects/.../download`（网关返 HTTP 406，须先调 `GET /spaces/.../objects/.../url` 取签名地址）**；App Cloud `uploadFile` 单文件上限 **100 MiB**（400 片 × 256 KiB，单空间 50 GiB / 单应用 100 GiB）；云函数须顶层捕获写库/配额/`DOCUMENT_TOO_COMPLEX` 异常返回结构化错误（勿裸抛 `USER_EXCEPTION`），`output_schema.properties.reason` 推荐用正则 `{ "type": "string", "pattern": "^[A-Z0-9_]{1,64}$" }` 而非封闭 `enum`（避免 `OUTPUT_INVALID`）；PDF 预览勿用 `<iframe src={blobUrl}>`/`<object>`/`window.open(blobUrl)`，首选 `zl.app.openFilePreview`（若自绘 `pdfjs-dist` 须关闭 Web Worker）；文档/扫描件 OCR 统一走 `POST /files/upload`（带 `space_id` 与 `sync_to_knowledge_flag: false`）→ `POST /docs/to-md` → `POST /files/read`；发邮件/企微/飞书/钉钉通知用 `os.notify.dispatch`（云函数无公网），固定 Word/Excel 模板用 `os.doc.render_template`，表格/PDF 提取用 `os.doc.parse_table`/`extract`，知识检索用 `os.rag.search`，定时触发器入口须兼容调度事件格式。
6. **打包与 `appid` 边界（单一全功能应用包）**：上传应用包根目录必须是构建后的 `dist/` 产物（严禁把包含 `/src/main.tsx` 的开发源码直接放在包根目录，否则浏览器白屏且平台拒绝）；推荐使用 **`npm run pack:zip`** 生成**单一全功能包**（根目录为构建后运行态 `manifest.json`/`index.html`/`assets/`/`cloudfunctions/`，同时在保留目录 **`.zleap-source/`** 内附带完整可编辑源码，排除 `node_modules`/`dist`/`out`/`.git`/`.zleap`/`.env*`/密钥文件）。控制台「上传应用包」收到该单包时，服务端自动剥离 `.zleap-source/` 写入独立源码库（运行态 Nginx 0 暴露源码），版本直接标记「含源码」无需「补传源码」，导出或离线发给同事/Agent 均可直接基于 `.zleap-source/` 继续开发（严禁魔改压缩后的 `assets/index-*.js`）。删除应用后原 `appid` 永久不可复用（报「该应用已删除，不能使用原应用标识重新上传」），跨节点或重建须换新 `appid`。
7. **乐观锁**：`update`/`remove` 带 `agentos: { expectedVersion: doc._version }`；冲突 `VERSION_CONFLICT` → 重读再改。
8. **结果未知不重试**：`COMMIT_UNKNOWN`（CLI 退出码 6）→ 先重读或查询原操作，绝不自动重复提交。
9. **明确失败优于假成功**：在 zleapOS 里不要用 mock 数据、假登录、吞错误让界面「看起来能用」。唯一例外是**预览模式**：浏览器直接打开（`npm run preview`）没有宿主时，模板用 `preview` 模块的示例数据渲染界面并显示「预览模式」横幅；不要把示例数据用到宿主里的失败兜底上。
10. **凭据**：登录只能由用户在浏览器确认（`npm run login`），不要索要或输入密码，不要读取/打印 `~/.config/zleap-app/` 下的会话文件。会话按「OS 地址 + appid」分别保存：同时开发多个应用时，每个项目目录各登录一次，之后切换项目不用重新登录。

## 手机小程序（在 zleap-app 里运行）

**目前只支持「仅 PC」或「仅移动端」二选一**（不同时支持 PC + 移动端）：
- 仅移动端：`runtime.ui.platform: "mobile"` 且 `runtime.ui.mobile.enabled: true`，只出现在 **zleap-app**（手机 App）「消息」页下拉的小程序面板里，PC 桌面/浏览器不展示、不打开；
- 仅 PC：不写 `mobile`（或显式 `runtime.ui.platform: "pc"`），只在 zleapOS 桌面/浏览器打开，不出现在 zleap-app 小程序面板/移动端应用列表；
- `platform` 与 `mobile.enabled` 冲突会被 `MANIFEST_UNSUPPORTED` 拒绝；旧 manifest 不写 `platform` 时按 `mobile.enabled` 推断。
两端代码共用 `runtime.ui.entry`，但入口互斥：PC 应用中心/已安装列表不展示仅移动端应用，移动端小程序面板/应用列表也不展示仅 PC 应用。完整指南 `references/miniprogram.md`，宿主 API 全表 `references/mini-host-api.md`。

**一键生成并部署**（已有项目在 `runtime.ui` 里加 `"platform": "mobile"` 和 `"mobile": { "enabled": true }` 即可）：

```bash
npm create zleap-app@latest my-mini -- --mobile --name "我的小程序" --target <OS 地址> -y
cd my-mini && npm run login && npm run deploy
```

- `--mobile` 写入 `runtime.ui.platform: "mobile"`、`runtime.ui.mobile.enabled: true`、`viewport-fit=cover`、`--zl-safe-area-inset-bottom` 底部留白，并在窄屏隐藏桌面用的 `.zl-titlebar`。不加 `--mobile` 生成的是仅 PC 应用。
- **在 zleap-app 里验收**：同一账号登录 →「消息」页顶部下拉 →「常用的小程序 / 我的小程序」→ 点开。开发版本不用发布，只有本人和开发者可见；
  面板目录缓存 60 秒，刚部署完等一会重新展开。仅移动端应用不能用 `npm run open` 在 PC 浏览器打开（命令会提示去 zleap-app）。
- 第一次打开会弹「获取云数据访问权限」面板（Cloud 数据授权），不勾选保存读写会 `SCOPE_FORBIDDEN`。

**写手机界面**

- 安全区 / 状态栏 / 胶囊 / 窗口高度用宿主写的 CSS 变量：`var(--zl-safe-area-inset-bottom)`、`--zl-safe-area-inset-top/right/left`、`--zl-status-bar-height`、`--zl-menu-button-*`、`--zl-window-height`……**不要用 `env(safe-area-inset-*)`**；未握手时是 0px，桌面端无变化。
- `navigationStyle` 缺省 `default`：宿主画导航栏（标题 + 返回 / 回首页）和右上角胶囊，**不要在内容区再加返回按钮**；`custom` 时 WebView 顶到屏幕，自己画头部，用 `await zl.system.getLayoutInfo()` 的 `navigationBarBottom` / `menuButton.reservedRight` 给胶囊让位。
- 桌面自绘顶栏 `.zl-titlebar` 在手机上（`default` 导航）不要显示：宿主已经有导航栏，且它的左内距是给桌面交通灯的 120px。窄屏隐藏：`@media (max-width: 560px) { .zl-titlebar { display: none; } }`（`--mobile` 已带）。
- 启动先 `await zl.system.getWindowInfo()` 完成握手，之后 `zl.system.canIUse('ui.showModal')` 才有结果；手机宿主 API 只在仅移动端小程序里可用（PC 端不打开仅移动端应用），不可用能力返回 `UNSUPPORTED_OPERATION`、`canIUse` 为 `false`——按能力分支，不要假设两端同时可用。
- `zl.ui` 的界面只画在内容区，不覆盖原生导航栏与胶囊；`showLoading` 忘记 `hideLoading` 时宿主会兜底关闭，但仍应在 `finally` 里收尾。

**手机宿主 API（`zl.*`，命名对齐微信 `wx.*`）**

| 模块 | 能做什么 |
| --- | --- |
| `zl.system` | `getWindowInfo` / `getDeviceInfo` / `getAppBaseInfo` / `getMenuButtonBoundingClientRect` / `getLaunchOptions` / `getSystemSetting` / `canIUse` / `getLayoutInfo`；事件 `onWindowResize` / `onThemeChange` / `onAppShow` / `onAppHide` / `onKeyboardHeightChange` |
| `zl.ui` | `showToast` / `hideToast` / `showLoading` / `hideLoading` / `showModal` / `showActionSheet` / `setNavigationBarTitle` / `setNavigationBarColor` |
| `zl.nav` | `exit` / `restart`；`managed` 路由：`navigateTo` / `redirectTo` / `reLaunch` / `switchTab` / `navigateBack` / `getCurrentPages` / `goHome` / `onPageChange`；`history` 路由：`bindHistory` / `reportRoute` / `onBackRequest` / `completeBack`；`setLeaveAlert` |
| `zl.storage` | `get` / `set` / `remove` / `clear` / `getInfo`（按账号 + 安装隔离的本地存储，**不是 `localStorage`**） |
| `zl.media` / `zl.file` | `chooseImage` / `takePhoto`；`chooseFile` / `exportFile` / `openDocument` |
| `zl.device` / `zl.ai` / `zl.notification` / `zl.social` | `scanCode` / `vibrate`；`recognizeText` / `chat`；`send`；`shareToConversation` |
| `zl.widget` / `zl.quickActions` / `zl.miniProgram` | `update`；`set`；`navigateTo` / `invoke` / `navigateBack`（跨小程序） |
| `zl.auth` / `zl.app` | `getSetting()`（只返回已同意项）；`setClipboardData`、`getUpdateManager` / `checkUpdate`（与桌面共用） |

**manifest 手机字段**（都在 `runtime.ui.mobile`，严格模式，多写一个未知字段就 `MANIFEST_UNSUPPORTED`）

- `navigationStyle`（`default` / `custom`）、`navigationBar`（默认样式的 title / backgroundColor / textStyle）、`backgroundColor`、`orientation`（`portrait` / `auto`）、`maxWidth`（宽屏限宽，PC 窗口也按它，缺省 375）；
- `routing`：`mode: "managed"` + `initialRoute` + `tabBarRoutes` + `pages`（`title` / `navigationStyle` / `backgroundColor` / `presentation: push|modal|none`）——新的多页应用首选；`single` 是旧行为；`history` 接应用自己的路由；
- `minHostApi`（如 `1.2.0`，低于它启动失败 `HOST_TOO_OLD`）、`requiredApis`（启动预检的**宿主方法名**数组：`ui.showToast`、`system.getLaunchOptions`、`nav.switchTab`、`storage.get`……缺一个启动失败 `FEATURE_UNAVAILABLE`，写错名等于缺能力）；
- `quickActions` / `widgets` / `actions`：入口声明（应用内绝对路径，不带查询串，不授予任何数据权限）；`actions` 的 `allowFrom` / `assistant` / `effect` / `mode` / `input` 决定跨应用和助手怎么调；
- `pullDownRefresh` 当前不生效。

**门槛与坑**：需要声明的能力（`clipboard.write`、`device.vibrate`）写进 `host_api.requires`，否则 `SCOPE_FORBIDDEN`；
「需要手势」的方法必须在用户点击后立即调用，否则 `GESTURE_REQUIRED`（`auth.*` → `AUTH_GESTURE_REQUIRED`，`clipboard.*` → `CLIPBOARD_GESTURE_REQUIRED`）；
App Store 渠道关闭 `native` 级（选图、选文件、扫码、振动、剪贴板、通知、分享等），以 `canIUse` 为准；超频 `RATE_LIMITED`；模态互斥 `UI_BUSY`。
改了 `routing` / `requiredApis` 等新字段要用新版 CLI 检查（`npm i -D @zleap-ai/app-cli@latest`），旧 CLI 不认识会校验失败。

## 界面：用官方样式，做完整的状态（外观与功能同样要验收）

应用跑在 zleapOS 桌面窗口里，要和桌面其他应用看起来是一套。**不要写浏览器默认样式的输入框加按钮就交差。**

1. **用官方样式 `zleap.css`**：模板已引入（vanilla `app/sdk/zleap.css`，React `import '@zleap-ai/app-sdk/zleap.css'`）。颜色、圆角、字号与桌面同源，**自动跟随桌面亮 / 暗**。
   页面骨架 `zl-titlebar` → `zl-page` → `zl-section`；控件用 `zl-btn`（`--primary` 每屏最多一个）、`zl-input` / `zl-textarea`、`zl-segmented`、`zl-list` / `zl-list-item`、`zl-card`、`zl-stats`、`zl-tag`、`zl-alert`、`zl-empty`、`zl-skeleton`、`zl-toast`。
   全部类与常用版式见 references/ui.md。自己的样式写在 `style.css` / `index.css`，颜色只用 `var(--zl-*)`，**不要写死色值**（暗色会坏）。
1a. **窗口是沉浸式的：默认页面全幅，推荐应用自绘顶栏**。窗口没有浏览器标签栏、也没有壳层单独的一行标题：交通灯浮在左上角 120px、右上角 44px 是宿主的「⋯」菜单（权限 / 重新加载应用）。新应用一律在页面最前放 `<header class="zl-titlebar" data-zleap-drag>`（底色一直铺到窗口最上沿，交通灯就落在自己的顶栏里；模板已带），并用 `--zl-titlebar-bg` / `zl-titlebar--brand` 做品牌色；顶栏里不要重复放页面标题。不做顶栏的应用至少要保证左上 `120px × 44px`、右上 `44px × 44px` 不放可交互控件。详见 references/ui.md「窗口与顶栏」。
2. **每块数据四种状态都要有**：加载中（`zl-skeleton`，不要空白）、出错（`zl-alert--danger` + 中文说明 + 重试）、空（`zl-empty`：图标 + 一句话 + 下一步）、有数据。
   操作时按钮 `aria-busy="true"` 防重复提交；成功用 `zl-toast` 轻提示；危险操作行内二次确认（不能用 `confirm`）。AI 生成这类耗时操作要显示进度文字。
3. **信息层次**：主操作放在最显眼处；次要信息用 `zl-muted` / `zl-item-meta`；数字用 `zl-num`；长文本（AI 结果）用 `zl-prose`。不要所有东西同一个字号、同一个颜色堆在一起。
4. **原生 `<select>` 在沙箱窗口里体验差**：选项少（≤ 5）用 `zl-segmented`，多的用一组按钮或列表。
5. **看一眼再交付**：改完界面运行 `npm run preview`（浏览器直接打开，示例数据，亮 / 暗都看），能截图的工具截图自查布局、对齐、空状态；
   新增集合或 OS 接口时在 `preview` 模块补一份示例数据。功能仍以 `npm run deploy` 后在 zleapOS 里打开为准。

## 3. 开发一个功能的标准流程

**一次只做一个功能**：用户给了一组需求时，先拆成几条能单独验收的小功能（每条写清「做完后界面上能看到什么」），按依赖顺序排好（先存数据，后台任务 / 定时触发放最后）。
每条走完下面 0–7，请用户在 zleapOS 里验收通过后再做下一条；不要一口气写完全部需求再部署，也不要在用户没要求时发布。人读的完整说明见文档站 guide/local-dev。

0. **先查现成能力**：按上面「开发路线」用 MCP 查 OS 接口与 SDK，能直接调的就不建集合、不写云函数。
1. **建模**：在 `manifest.json` 加集合与 strict schema（类型只支持 object/array/string/number/integer/boolean/null，关键字子集见 references/manifest.md）。日期用 `number` 存毫秒，或 `integer` + `"x-agentos-value-type": "date_ms"`。
2. **权限**：需要的能力加进 `requires`（`cloud.database.read/write`、`cloud.storage.read/write`、`os.agent.complete` 等，白名单外的非可选能力会让应用「暂不可用」）。`reason` 会展示给用户，写具体用途。
3. **数据层**：React 模板在 `src/cloud/` 下按集合写一个模块（参照 `src/cloud/todos.ts`），组件只调用这些函数；错误用 `describeError()` 展示。OS 接口用 `osFetch()`（vanilla 用 `zl.cloud.os.api.fetch`），预览模式会自动换成示例数据。
4. **界面与本地验证**：按上面「界面」一节写界面，`npm run preview` 看效果；再 `npm run typecheck && npm run check`（`check` 通过只代表静态契约，`runtime_test=not_checked`）。
5. **部署到自己桌面**：`npm run deploy`（构建 → 检查 → 上传开发版本（appid 应用仅本人和开发人员可见）→ 安装/切换本人安装 → 按平台诊断准备资源；内容变化时自动递增补丁号）。上传之后的步骤由 `zleap-app deploy` 完成，可重复执行，部署记录在 `.zleap/state.json`；不要再手动 publish / install / update 另起一套记录。
   - 报未登录/会话过期 → 请用户运行 `npm run login -- --target <OS 地址>` 并在浏览器核对确认码。
   - 报 `DATA_MIGRATION_REQUIRED` → 新版本改了 data/storage 声明，见第 5 节。
6. **请用户验收**（按这条功能的「做完能看到」逐条核对，并顺手回归之前做好的功能）：安装时平台会自动创建开发环境、开通数据库并按声明建集合，`npm run deploy` 结束时会打印状态；显示未就绪时，请用户在「云开发控制台」选中应用 →「概览」按提示处理。然后运行 `npm run open`（在浏览器打开 zleapOS 并直接拉起本人已装的版本，开发版本不用发布就能测；没装会提示先 deploy），或从启动台打开（已打开的点「重新加载应用」）。
7. **排查**：`npm run status`（安装、权限、版本）、`npm run logs`（24h 页面结构化错误 + 本人云函数日志，自动选当前所在环境）、控制台「运行体检」。云函数可以不经界面直接测：`npm run fn -- invoke <函数名> --event '{...}'`（默认开发环境），再 `npm run fn -- logs <编号>`。返回 `CAPABILITY_NOT_ACTIVE` 时不需要 prepare：请用户打开应用 →「权限」勾选该后台能力 →「保存并重新加载」→ 确认框「确定」（结果里的 `open_url` / `next` 有链接和步骤），开发工具不能代为开启。改完回到第 4 步。

**换电脑 / 接手同事的应用**：
- **在线同步**：`npm run deploy` 会自动附带源码快照（不含依赖、构建产物、密钥类文件；`--no-source` 可关）。应用成员先 `npx @zleap-ai/app-cli auth login --target <OS> --app-key <appid>`，再 `npx @zleap-ai/app-cli source pull <appid> <新目录>` 导出（保留原 appid），`npm install` 后照常开发，`npm run deploy` 更新的就是同一个应用；MCP 里对应 `app_sources_list` / `app_source_pull`。
- **离线单包流转**：`npm run pack:zip` 生成的单一 ZIP 同时包含根目录运行态和 `.zleap-source/` 完整源码——直接上传控制台「上传应用包」会自动拆分并归档源码（控制台点击「导出工程文件」即得完整 `src/` 工程）；离线发给同事或外部 Agent 解压 `.zleap-source/` 即可直接开发。

`npx zleap-app …` 只在装了 `@zleap-ai/app-cli` 的项目里可用；项目外或原生模板（没有 package.json）请用 `npx @zleap-ai/app-cli …`。原生模板没有 npm 脚本时，用 CLI 等价命令：`npx @zleap-ai/app-cli check .`、`publish .`、`install <app_id>`、`diagnose <app_id>`、`update <app_id> --expected-version-id <当前> --version-id <新>`。

### 版本更新提示与授权登录（不需要云资源）

- **提示新版本**：`zl.app.getUpdateManager()` → `onCheckForUpdate` / `onUpdateReady` / `onUpdateFailed` / `applyUpdate()`（切到线上版本并重新加载）。
  非成员下次打开时宿主会自动跟随线上版本，这里只是让开着的窗口也能及时更新。提示 UI 要自己画（沙箱里不能用 `confirm`）。
- **拿用户信息**：先在 manifest `host_api.requires` 声明 `user.profile` / `user.phone` / `user.email`（没声明 `AUTH_SCOPE_UNDECLARED`），
  再在**按钮点击事件里**调用 `zl.auth.authorize({ scopes: ['profile' | 'phone' | 'email'], reason: '用途说明' })`（不在点击里调用 `AUTH_GESTURE_REQUIRED`），
  返回 `{ openid, scopes, profile?, phone?, email? }`——用户可以只勾选一部分、没绑定的不返回，**以 `scopes` 判断拿到了什么**；
  拒绝时 `AUTH_DENIED`（拒绝过的项 24 小时内不再弹框，直接 `AUTH_DENIED`）。`zl.auth.getIdentity()` 静默拿 `openid`（每个应用不同、开发与线上一致）。
  云函数里用 `await zl.cloud.auth.getOpenId()` 取调用者 openid（平台给出，可信），`getUserInfo()` 取用户同意过的信息；节点较旧的部署没有 `zl.cloud.auth`，用 `zl.cloud.auth?.getOpenId` 判断后回退到页面传入的 openid 或文档自带的 `_openid`。不要用 `getContext().userId`（平台内部 ID，已废弃）。
  不要自己做登录页或索要账号。
- 都从 `@zleap-ai/app-sdk` 导入（`import { zl, AppError } from '@zleap-ai/app-sdk'`），完整说明见 references/app-runtime.md。

## 4. 只有用户能做的事（明确告诉用户，不要假装已完成）

| 事项 | 在哪里 | 真实文案 |
| --- | --- | --- |
| 浏览器授权登录 | `npm run login` 打开的网页 | 核对确认码后允许 |
| 开发环境未自动创建时 | 云开发控制台 → 概览 | 「创建开发环境」 |
| 创建应用拿 `appid` | 云开发控制台 → 侧栏顶部应用切换下拉 | 「创建应用」 |
| 添加协作开发者 | 云开发控制台 →「团队」→「成员」（管理员） | 「添加成员」，输入登录名、手机号或邮箱 |
| 调整数据/文件/后台权限 | 应用窗口右上角「⋯」 | 「权限」→「应用权限」对话框 →「保存并重新加载」（KV / 空间 / 通知在底部「管理其他权限」） |
| 看数据、建索引、备份 | 云开发控制台 → 数据库 | 「同步 Manifest 中的集合」、索引页 |
| 签名、激活、上生产、分享 | 见 skill `zleap-cloud-app-release` | — |
| 发布为线上版本 / 回退（appid 应用） | 云开发控制台 →「发布」→「版本管理」 | 「发布为线上版本」/「回退到此版本」 |
| 用户授权头像昵称 / 手机号 / 邮箱 | 应用里调用 `zl.auth.authorize` 后的系统授权框 | 「允许」；撤销在窗口右上角「⋯」里的「已授权信息」 |

## 5. 常见问题速查

**先读错误本身。** CLI 出错时打印 `平台错误 <code>: <message> detail=<JSON>`：`message` 是中文说明（数据类错误会带具体上限、已用量），
`detail` 里的 `reason` 是稳定错误码，`next_action` 是平台给的下一步——有 `next_action` 就照它做，不要自己猜。
应用（iframe）里只拿得到 `errCode`，看不到这些说明；要看原文去控制台日志或用 CLI 复现。CLI 退出码：6 = 结果未知，2 = 其他错误。


| 现象 / 错误码 | 原因与处理 |
| --- | --- |
| 连接超时 `CALL_TIMEOUT`、独立预览 | 不在 zleapOS 窗口里运行；部署后从启动台打开 |
| `RESOURCE_NOT_READY` / SDK 没协商到 `document-core/1` | 当前数据域没有环境或数据库未就绪 → 等 1 分钟后重开应用；仍不行请用户在控制台概览检查开发环境与数据库 |
| `SCOPE_FORBIDDEN` | 没授权（服务端原因 `CONSENT_REQUIRED` 等）→ 请用户点窗口右上角「⋯」里的「权限」勾选保存；或 `requires` 没声明 |
| `ENV_FORBIDDEN` | 部署已开放生产、应用还没有生产环境，非成员打不开 → 任一成员「发布为线上版本」（平台自动准备生产） |
| `COLLECTION_NOT_FOUND`（上生产后） | 生产环境建了但没开通集合 → 重新「发布为线上版本」（生产库未就绪时发布会报 `PROD_DATABASE_NOT_READY`，稍后重试） |
| `PUBLISHER_REQUIRED` | 非发布者访问开发数据域（默认只给发布者） |
| `SCHEMA_INVALID` | 写入字段与集合结构不符（缺必填、类型错、多了字段） |
| `VERSION_CONFLICT` | 别处先改过，重读后再改 |
| `INDEX_REQUIRED` | 给筛选/排序字段建索引（必填的数字/日期，或 maxLength ≤ 191 的字符串；每集合 ≤ 4 个）；已有索引仍超限 → 缩小筛选范围 |
| `APP_RATE_LIMITED` | 本应用并发请求过多（默认同时 8 个）→ 稍后重试，别循环重试 |
| 应用中心显示「暂不可用」 | 非可选 requires 超出白名单、`host_api` 写了白名单外的值、声明了 `agent.interaction` 等 |
| 上传「该版本已经存在，请更换版本号」 | 同版本号不同内容；改 `version`（`npm run deploy` 会自动处理） |
| `DATA_MIGRATION_REQUIRED` | 改了 data/storage 声明，CLI 拒绝切换。开发期可 `npx zleap-app uninstall <app_id>` 后重新 `npm run deploy`（卸载保留数据）；已建集合结构仍不会变 |
| 上传 40400「appid 不存在」（`APP_NOT_FOUND`） | `appid` 没在控制台创建或抄错 → 请用户在云开发控制台「创建应用」后复制 |
| 上传 40300「你不是这个应用的开发者」（`NOT_APP_MEMBER`） | 当前登录账号不是应用成员 → 请应用管理员在控制台「成员」里把他加为开发者 |
| 「manifest 的 appid 与 app_key 不一致」 | 两个字段都写了且不同 → 只保留 `appid` |

完整错误码：references/status-codes.md。

## 6. 参考资料（按需读取，别一次全读）

- references/ui.md — 官方样式 zleap.css 全部类、常用版式（列表、表单、详情、统计、AI 结果）、四种状态写法
- references/manifest.md — Manifest v2 全字段、集合 Schema 子集、分区与记录规则、打包规则
- references/sdk-database-files.md — Cloud SDK：初始化与 profile、查询/写入/watch/onChange、文件上传下载、操作编号、COMMIT_UNKNOWN
- references/cloud-functions.md — 云函数、headless 能力、`os.agent.complete`、`capabilities.invoke` / `jobs.wait`
- references/triggers.md — 定时 / 事件触发器
- references/permissions.md — 安装授权、应用窗口「权限」（Cloud 数据授权）、数据域、后台能力授权
- references/console-database.md — 控制台数据库页（索引、备份恢复、筛选）
- references/console-members.md — 控制台「创建应用」拿 appid、成员与角色、上传时的成员校验
- references/app-runtime.md — `zl.app.getUpdateManager()` 版本更新、`zl.auth.authorize()` 授权登录、openid、AppError 错误码
- references/miniprogram.md — 手机小程序：`--mobile` 生成与部署、在 zleap-app 里打开、manifest `runtime.ui.mobile` 全字段、路由、安全区、入口声明、排查
- references/mini-host-api.md — 手机宿主 API 全表：`zl.system` / `zl.ui` / `zl.nav` / `zl.storage` / `zl.media` / `zl.file` / `zl.device` / `zl.ai` / `zl.notification` / `zl.social` / `zl.widget` / `zl.quickActions` / `zl.miniProgram` 的方法、事件、CSS 变量与错误码
- references/limits.md — 数值上限与平台未开放的能力
- references/status-codes.md — 状态与错误码

可选：支持 MCP 的工具可以接入同一 CLI 的 MCP 服务（工具 `app_spec_get`、`app_check`、`app_publish`、`app_diagnose` 等）：
`npx -y @zleap-ai/app-cli mcp serve --workspace <项目绝对路径> --target <OS 地址>`（需先在终端 `auth login`）。
