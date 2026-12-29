# @zleap-ai/app-sdk

zleapOS 云开发应用的前端 SDK。应用运行在 zleapOS 的 sandbox iframe 里，SDK 通过与宿主窗口的消息通道访问平台能力，不发网络请求。

```bash
npm i @zleap-ai/app-sdk
```

用 `npm create zleap-app@latest` 生成的项目已经装好并封装在 `src/cloud/` 里。

## 入口

| 导入路径 | 内容 |
| --- | --- |
| `@zleap-ai/app-sdk` | Cloud SDK：`zl.cloud.init` / `os.ready` / `database()`（查询、写入、watch）/ `uploadFile` / `downloadFile` / `callFunction`，以及 `CloudError` |
| `@zleap-ai/app-sdk/host` | 宿主能力：`connectHostedApp()`（剪贴板等，需在 manifest 声明权限） |
| `@zleap-ai/app-sdk/workspace` | 工作区：`connectWorkspace()`，在用户选定的文件夹内列出、整理文件（`workspace.files`），读取图片 `readImage()`（另需 `workspace.images.read`） |

```ts
import { zl, CloudError } from '@zleap-ai/app-sdk';

zl.cloud.init({ env: zl.cloud.DYNAMIC_CURRENT_ENV });
const capabilities = await zl.cloud.os.ready();
const db = zl.cloud.database();
const { data } = await db.collection('todos').orderBy('created_at', 'desc').limit(20).get();
```

完整说明见 zleapOS 云开发文档；类型定义在 `dist/types/`。

## 约束

- 只能在 zleapOS 桌面里运行；浏览器直接打开时握手会超时（`CALL_TIMEOUT`）。
- 环境永远用 `DYNAMIC_CURRENT_ENV`，由宿主决定 dev / prod。
- 产物不使用 `eval` / `new Function`，符合应用沙箱的 CSP。
- 出错时抛 `CloudError`：`errCode` 是错误码，`errMsg` 固定为 `App Cloud: <errCode>`。宿主不把服务端的中文说明和「下一步」传给应用，
  给用户看的提示请按 `errCode` 在应用里维护（脚手架模板 `src/cloud/client.ts` 的 `describeError` 可作参考）。完整错误码见文档「状态与错误码」。

## 版本与许可

版本独立于 `@zleap-ai/app-cli`（SDK 只和 zleapOS 宿主握手，不依赖 CLI 版本）。专有许可，仅限在 zleapOS 应用中使用，见 [LICENSE](./LICENSE)。


## 小程序宿主方法与启动参数

目前小程序只支持「仅 PC」或「仅移动端」二选一（`manifest.runtime.ui.platform`），仅移动端小程序在 zleap-app 里运行时，SDK 还提供一班对齐微信 `wx.*` 的宿主接口：
`zl.system`（窗口 / 设备 / 应用信息、胶囊、`getLaunchOptions`、`canIUse`、`getLayoutInfo`、尺寸与生命周期事件）、
`zl.ui`（toast / loading / modal / actionSheet / 导航栏）、`zl.nav`（exit / restart 与 `managed` / `history` 路由）、
`zl.storage`、`zl.media`、`zl.file`、`zl.device`、`zl.ai`、`zl.notification`、`zl.social`、
`zl.widget.update`、`zl.quickActions.set`、`zl.miniProgram` 与 `zl.auth.getSetting`。
PC 端不展示、不打开仅移动端小程序，也没有这些能力（直接调用返回 `UNSUPPORTED_OPERATION`，`canIUse` 为 false）。完整说明见 zleapOS 云开发文档
「手机小程序」与「手机宿主 API 参考」两页。

SDK 与 host 使用同名方法：`widget.update`、`quickActions.set`、`miniProgram.navigateTo`、`miniProgram.navigateBack`、`miniProgram.invoke`。宿主契约 `hostApi` 当前为 1.4.0（`miniProgram.finish` 自 1.4.0 起；旧宿主 1.3.0 已支持上述五个方法）。

- `widget.update({id,data})`：data 是 string / 有限 number 的 map；宿主确认后执行。
- `quickActions.set({actions:[{id,title,path,icon?}]})`：宿主确认后执行；空 actions 清空。
- `miniProgram.navigateTo({appId,path,extraData?})` 与 `invoke({appId,capability,data?})` 必须用户手势。目标应用和来源身份由宿主解析、校验。
- `miniProgram.navigateBack({extraData?})` 可直接返回。导航及调用的结果为 `{extraData: {...}}`，省略数据使用空 map；widget / quickActions 的结果同样是 map。

启动参数通过 `await zl.system.getLaunchOptions()` 读取。scene 支持 `panel`、`recent`、`link`、`push`、`assistant`、`miniProgram`、`widget`、`quickAction`。`query` 保持 string map：

```js
const launch = await zl.system.getLaunchOptions();
const path = launch.query.path;
const payload = launch.query.miniPayload ? JSON.parse(launch.query.miniPayload) : {};
// payload = {appId: 来源小程序ID, extraData: {...}, capability?: 'pick'}
```

`query.path` 是目标应用内路径，包含其查询字符串；`query.miniPayload` 是 `JSON.stringify({appId,extraData,capability?})`。miniProgram 启动时 scene 为 `miniProgram`，appId 是宿主填写的来源应用 ID，不能使用请求中作为目标的 appId。navigateTo.extraData 原样映射到 payload.extraData；invoke.data 映射到 payload.extraData，并携带 capability；省略数据使用 `{}`。返回时 navigateBack.extraData 成为来源侧等待 Promise 的 `{extraData}` 结果。可选 referrerInfo 使用相同对象结构，SDK 在宿主提供时保留；query.miniPayload 是主透传字段。

SDK 普通宿主调用等待 120 秒，navigateTo / invoke 等待 30 分钟。Web relay 普通 host.call 等待 125 秒，navigateTo / invoke 等待 30 分 5 秒。契约 timeoutMs 表示前端等待预算；Dart 路由与生命周期的实际预算由宿主实现决定。confirmation: host 是宿主确认要求，Web 只转发，不代替宿主确认。guest 的 AUTH_REQUIRED 原样返回应用。

壳页引导使用 URL search；search 为空时读取 `<meta name="mini-boot" content="?ch=ZlMini_xxxx&amp;boot=...">`，用于 loadHtmlString + baseUrl。URL search 非空时始终优先，不以 meta 覆盖无效 URL 参数。

SDK 的可读类型在 `dist/types/app.d.ts` 与 `dist/types/index.d.ts`。
