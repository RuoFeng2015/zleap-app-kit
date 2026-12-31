<!-- 由 zleap-app-kit/scripts/sync-skill-references.mjs 从云开发文档站 reference/mini-host-api.md 生成，请改文档站后重新同步 -->

# 手机宿主 API 参考

手机小程序（在 zleap-app 里运行的云开发应用）可用的宿主接口。它们在 SDK 里以 `zl.*` 暴露，在宿主契约里用「宿主方法名」
（`system.getWindowInfo` 这种）标识；**manifest 的 `mobile.requiredApis` 和 `host_api.requires` 里写的是宿主方法名**。
当前宿主契约 `hostApi` 为 **1.6.0**。

- 本表能力只属于**仅移动端**小程序（`runtime.ui.platform: "mobile"` / `mobile.enabled: true`，在 zleap-app 里运行）。目前 PC 与移动端平台互斥，PC 端不展示、不打开仅移动端应用，也不提供这些手机宿主能力（直接调用返回 `UNSUPPORTED_OPERATION`，`zl.system.canIUse(name)` 为 `false`）。
  桌面端也能用的 `zl.auth.*`、`zl.app.*` 见 [版本更新与授权登录](app-runtime.md)；Cloud SDK（`zl.cloud`）见 Cloud SDK 使用（文档站 /guide/sdk）。
- 怎么声明 `mobile` 段、怎么在 zleap-app 里打开，见 [手机小程序](miniprogram.md)。
- 除非注明，方法同时支持 Promise 和 `success / fail / complete` 回调（与 SDK 其余接口一致）。

「最低 hostApi」是该方法的 `since`：宿主的 `hostApi` 低于它时返回 `HOST_TOO_OLD`。
「手势」为「是」的方法必须在用户点击 / 按键后立即调用。
「需要声明」是必须写进 manifest `host_api.requires` 的能力，不然 `SCOPE_FORBIDDEN`。
「分级」是合规分级（`layout` / `service` / `host-ui` / `native`）：App Store 渠道关闭 `native` 级，调用返回 `UNSUPPORTED_OPERATION`；
`enterprise` / `android` 渠道四级都开。以 `zl.system.canIUse()` 为准。

## 方法

### `zl.system` — 窗口、设备、应用信息与生命周期

| 宿主方法                      | SDK 调用                                       | 微信对应                         | 最低 hostApi | 说明                                                               |
| ----------------------------- | ---------------------------------------------- | -------------------------------- | ------------ | ------------------------------------------------------------------ |
| `system.getWindowInfo`        | `zl.system.getWindowInfo()`                    | `wx.getWindowInfo`               | 1.0.0        | 视口与屏幕信息（见下「关键返回结构」）——**也是启动时的握手调用**   |
| `system.getDeviceInfo`        | `zl.system.getDeviceInfo()`                    | `wx.getDeviceInfo`               | 1.0.0        | `{ platform: 'ios' \| 'android', system, isFoldable }`             |
| `system.getFoldableInfo`      | `zl.system.getFoldableInfo()`（下一版 SDK；现在用 `getSystemSetting().foldable`） | — | 1.6.0 | 折叠屏形态：姿态 / 铰链 / 折痕 / 顶栏样式（见下「折叠屏（iPhone Duo）参数」） |
| `system.getAppBaseInfo`       | `zl.system.getAppBaseInfo()`                   | `wx.getAppBaseInfo`              | 1.0.0        | `{ host, hostVersion, hostBuild, hostApi, language, theme }`       |
| `system.getMenuButtonRect`    | `zl.system.getMenuButtonBoundingClientRect()`  | `wx.getMenuButtonBoundingClientRect` | 1.0.0    | 右上角胶囊矩形（屏幕坐标）；CSS 变量里已有视口坐标版               |
| `system.getLaunchOptions`     | `zl.system.getLaunchOptions()`                 | `wx.getLaunchOptionsSync`        | 1.0.0        | `{ scene, query, referrerInfo? }`，见下                            |
| `system.getSystemSetting`     | `zl.system.getSystemSetting()`                 | `wx.getSystemSetting`            | 1.1.0        | `{ deviceOrientation, foldable }`；`foldable` 是 `FoldableInfo`（1.6.0 起，SDK 原样透传，旧 SDK 也能读） |
| —（SDK 组合）                 | `zl.system.getLayoutInfo()`                    | —                                | 1.0.0        | `getWindowInfo` + 胶囊 → 导航栏高度 / `navigationBarBottom` / `menuButton.reservedRight` 等 |
| —（SDK 本地）                 | `zl.system.canIUse(name)`                       | `wx.canIUse`                     | 1.0.0        | 读握手时下发的 `apis`，不发请求；**握手前和桌面端一律 `false`**      |
| —（SDK 本地）                 | `zl.system.getCapabilities()`                   | —                                | 1.0.0        | `{ hostApi, apis }`（`zl.ready()` 的返回值）                        |

**折叠屏（iPhone Duo）参数**：`FoldableInfo` 描述当前形态，非折叠设备只有 `{ isFoldable: false }`。

| 字段 | 取值 | 说明 |
| --- | --- | --- |
| `isFoldable` | boolean | 是否折叠屏 |
| `display` | `cover` / `inner` | 合上外屏 / 展开内屏 |
| `hinge` | `closed` / `partiallyOpen` / `fullyOpen` / `unknown` | 铰链原始读数（`unknown` 是读数缺失时的兜底，按平放处理） |
| `pose` | `cover` / `flat` / `book` / `laptop` | 归纳后的形态：外屏 / 平放展开 / 半折书式（竖折痕）/ 半折笔记本式（横折痕） |
| `division` | `{ left, top, width, height, orientation: 'vertical' \| 'horizontal', active }` | 折痕带（画布坐标）；`active: false` 是平放后的残留读数，不算折痕 |
| `occlusion` | `{ left, top, width, height }` | 顶部遮挡（摄像头 / 状态角标），可能缺省 |
| `topChrome` | `bar` / `corner` | 宿主顶栏样式：`corner` 是 Duo 展开竖屏，标题与胶囊收进状态区同一带（与系统角标并排），顶栏只占 `topChromeHeight` |
| `topChromeHeight` | number | 宿主顶栏实际占用高度（与 `screenTop` 同口径；`custom` 导航下 WebView 从 0 开始） |

- 读法：宿主的 `system.getFoldableInfo`（协议 1.6.0）返回整份结构；SDK 0.13.x 还没有同名包装，
  **现在就能用**的是 `zl.system.getSystemSetting()` 里的 `foldable`（同一结构，SDK 原样透传），
  以及 `zl.system.getDeviceInfo().isFoldable`。下一版 SDK 会导出 `zl.system.getFoldableInfo()` 与
  `foldChange` 订阅。
- 变化：形态 / 折痕 / 顶栏变了宿主发 `foldChange` 事件（载荷同 `FoldableInfo`）。书式 ↔ 笔记本式 ↔
  平放可以同尺寸切换，不会触发 `windowResize`。
- `corner` 顶栏下 `menuButton.top` 可能小于 `statusBarHeight`：自定义导航请按 `menuButton` 的
  top / bottom 对齐标题（标题中心 = 胶囊中心），不要用 `statusBarHeight + 44` 推导航栏高度；
  想完整利用顶部时只避让 `occlusion` 与胶囊。
- 布局建议：`pose === 'book'` / `'laptop'` 时用 `division` 切成两栏、内容各占一半；
  `flat` 且 `topChrome === 'corner'`（展开竖屏）按平板竖屏排；`cover` 就是普通手机。
  zleap-app 在 Duo 展开横屏时会把画布限宽居中（见 [Manifest v2 配置](manifest.md) 的 `maxWidth`），
  `getWindowInfo()` 报到的 `screenWidth` 已经是画布宽度。

### `zl.ui` — 宿主绘制的界面

| 宿主方法                      | SDK 调用                                    | 微信对应                     | 最低 hostApi | 说明                                                                 |
| ----------------------------- | ------------------------------------------- | ---------------------------- | ------------ | -------------------------------------------------------------------- |
| `ui.showToast` / `ui.hideToast` | `zl.ui.showToast({ title, icon?, duration?, mask?, image? })` / `zl.ui.hideToast()` | `wx.showToast` / `wx.hideToast` | 1.0.0 | `title` ≤ 200 字；`icon`: `success` / `error` / `loading` / `none`；`duration` 0–10000ms |
| `ui.showLoading` / `ui.hideLoading` | `zl.ui.showLoading({ title, mask? })` / `zl.ui.hideLoading()` | `wx.showLoading` / `wx.hideLoading` | 1.0.0 | `title` ≤ 200 字；`mask` 缺省 `true`。忘记 `hideLoading` 时宿主会兜底关闭，仍请在 `finally` 里收尾 |
| `ui.showModal`                | `zl.ui.showModal({ title?, content?, showCancel?, confirmText?, cancelText?, confirmColor?, cancelColor?, editable?, placeholderText? })` → `{ confirm, cancel, content? }` | `wx.showModal` | 1.0.0 | `content` ≤ 2000 字；`editable: true` 时用户可输入，结果里带 `content`。与其它模态互斥（`UI_BUSY`） |
| `ui.showActionSheet`          | `zl.ui.showActionSheet({ itemList, alertText?, itemColor? })` → `{ tapIndex }` | `wx.showActionSheet` | 1.0.0 | `itemList` 1–10 项（每项 ≤ 60 字）；取消时 `tapIndex` 为 `-1` |
| `ui.setNavigationBarTitle`    | `zl.ui.setNavigationBarTitle({ title })`    | `wx.setNavigationBarTitle`   | 1.0.0        | 仅 `navigationStyle: default` 有效；`title` ≤ 120 字                   |
| `ui.setNavigationBarColor`    | `zl.ui.setNavigationBarColor({ frontColor, backgroundColor, animation? })` | `wx.setNavigationBarColor` | 1.0.0 | `frontColor` 只能是 `#ffffff` / `#000000`，`backgroundColor` 是 `#rrggbb`（都是必填） |

`zl.ui` 画的界面只在应用内容区里，不覆盖原生导航栏和胶囊；频率上限较低（如 `showModal` 6 次 / 分钟），超了 `RATE_LIMITED`。
`zl.ui` 里的模态由宿主画，用户点确认 / 取消的 `confirm` / `cancel` 布尔值就是结果；不要用 `window.confirm`（沙箱里被禁用）。

### `zl.nav` — 退出、重新进入与路由

| 宿主方法                | SDK 调用                                 | 微信对应                | 最低 hostApi | 说明                                                        |
| ----------------------- | ---------------------------------------- | ----------------------- | ------------ | ----------------------------------------------------------- |
| `nav.exit`              | `zl.nav.exit()`                          | `wx.exitMiniProgram`    | 1.0.0        | 结束本次小程序窗口                                          |
| `nav.restart`           | `zl.nav.restart()`                       | `wx.restartMiniProgram` | 1.0.0        | 销毁并重新进入（改代码 / 授权后刷新）                       |
| `nav.navigateTo`        | `zl.nav.navigateTo({ url })`             | `wx.navigateTo`         | 1.1.0        | 压入普通页（栈深上限 10）—— 需要 `routing.mode` 为 `managed` |
| `nav.redirectTo`        | `zl.nav.redirectTo({ url })`             | `wx.redirectTo`         | 1.1.0        | 替换当前页                                                  |
| `nav.reLaunch`          | `zl.nav.reLaunch({ url })`               | `wx.reLaunch`           | 1.1.0        | 清空页面栈后打开 `url`                                      |
| `nav.switchTab`         | `zl.nav.switchTab({ url })`              | `wx.switchTab`          | 1.2.0        | 切到 `tabBarRoutes` 里的根页（普通页用不了，反之 tab 页不能用 `navigateTo` / `redirectTo`） |
| `nav.navigateBack`      | `zl.nav.navigateBack({ delta? })`        | `wx.navigateBack`       | 1.1.0        | 返回；没有上一页时 `NO_PREVIOUS_PAGE`                       |
| `nav.getCurrentPages`   | `zl.nav.getCurrentPages()`               | `getCurrentPages`       | 1.1.0        | 返回页面栈对象（见下）                                      |
| `nav.goHome`            | `zl.nav.goHome()`                        | —                       | 1.2.0        | 回到 `initialRoute`                                          |
| `nav.reportRoute`       | `zl.nav.reportRoute({ path, title?, isTabBarPage?, canGoBack })` | —              | 1.2.0        | `history` 模式：应用自己报告当前路由                         |
| `nav.completeBack`      | `zl.nav.completeBack({ requestId, handled })` | —                    | 1.2.0        | 处理完 `backRequest` 事件后回执                              |
| `nav.setLeaveAlert`     | `zl.nav.setLeaveAlert({ enabled })`      | —                       | 1.3.0        | 离开前确认（表单未保存时）；`enabled` 为 `true` 时宿主返回需要确认 |

SDK 还提供：

- `zl.nav.onPageChange(cb)` → 页面栈变化时回调 `PageStack`；
- `zl.nav.onBackRequest(cb)` → `{ action: 'back' | 'home', requestId, initialRoute }`，处理完必须 `completeBack`；
- `zl.nav.bindHistory({ initialRoute?, tabBarRoutes?, getPath?, getTitle?, goHome?, goBack?, onError? })` → 返回取消绑定的函数。
  `history` 模式在应用入口、路由器开始跳转前绑定一次。`getPath` 提供去掉部署前缀的业务路径；用自定义路由器时提供 `goHome`，
  否则包内路径无法安全替换时会重新进入。**不要在同一条路由同时调用 `zl.nav.navigateTo` 和 `history.pushState`**。

`managed` / `history` 的配置与语义见 [手机小程序](miniprogram.md)。

### `zl.storage` — 本机键值存储

| 宿主方法          | SDK 调用                                    | 最低 hostApi | 说明                                                    |
| ----------------- | ------------------------------------------- | ------------ | ------------------------------------------------------- |
| `storage.set`     | `zl.storage.set({ key, data, ttlMs? })` → `{ ok }` | 1.1.0 | `key` 1–128 字；`data` 是任意有限 JSON；`ttlMs` 1ms–1 年 |
| `storage.get`     | `zl.storage.get({ key })` → `{ found, data }` | 1.1.0      | 没有时 `found` 为 `false`                               |
| `storage.remove`  | `zl.storage.remove({ key })` → `{ ok }`     | 1.1.0        |                                                         |
| `storage.clear`   | `zl.storage.clear()` → `{ ok }`             | 1.1.0        |                                                         |
| `storage.getInfo` | `zl.storage.getInfo()` → `{ keys, sizeBytes, limitBytes }` | 1.1.0 | 当前用量和上限                                          |

按「账号 + 安装」隔离的本地数据，**不要存敏感信息**；数据要跨设备就跟桌面端一样放云数据库。
注意：它**不是** `localStorage`，沙箱 iframe 里 `localStorage` 仍然不可用。

### `zl.media` / `zl.file` — 相机相册与文件

| 宿主方法            | SDK 调用                                         | 最低 hostApi | 手势 | 分级   | 说明                                                     |
| ------------------- | ------------------------------------------------ | ------------ | ---- | ------ | -------------------------------------------------------- |
| `media.chooseImage` | `zl.media.chooseImage({ source? })` → `{ files }` | 1.1.0       | 是   | native | `source`: `camera` 拍照 / `album` 相册（缺省是相册）；`zl.media.takePhoto()` 等价于 `source: 'camera'`。图片会压到 ≤ 2560px、质量 90 |
| `file.chooseFile`   | `zl.file.chooseFile()` → `{ files }`             | 1.1.0        | 是   | native | 选任意文件                                               |
| `file.exportFile`   | `zl.file.exportFile({ fileName, data })` → `{ saved }` | 1.3.0   | 是   | native | `data` 是 `Blob` 或字符串；≤ 90 KiB（超了 `FILE_TOO_LARGE`），`fileName` ≤ 100 字 |
| `file.openDocument` | `zl.file.openDocument({ fileName, data })` → `{ opened }` | 1.3.0 | 是   | native | 用系统查看器打开                                         |

`{ files }` 里每项是 `{ name, size, mimeType, blob }`（单文件 ≤ 20 MiB）。读文件内容用 `blob.text()` / `blob.arrayBuffer()`；
上传到云存储用 `zl.cloud.uploadFile`（见 Cloud SDK 使用（文档站 /guide/sdk））。
用户在选择器里取消 → `CANCELLED`；选到的文件太大 → `FILE_TOO_LARGE`。

### `zl.device` / `zl.ai` / `zl.notification` / `zl.social` — 系统能力与内容

| 宿主方法               | SDK 调用                                         | 最低 hostApi | 手势 | 分级    | 需要声明         | 说明                                                         |
| ---------------------- | ------------------------------------------------ | ------------ | ---- | ------- | ---------------- | ------------------------------------------------------------ |
| `device.scanCode`      | `zl.device.scanCode({ source? })` → `{ value, format }` | 1.1.0  | 是   | native  | —                | 拍照 / 选图后识别二维码 / 条码；图里没有码 → `NO_CODE`        |
| `device.vibrate`       | `zl.device.vibrate({ type?: 'light' \| 'medium' \| 'heavy' })` | 1.1.0 | 是   | native  | `device.vibrate` | 振动；`type` 缺省 `medium`                                   |
| `ai.recognizeText`     | `zl.ai.recognizeText({ source? })` → `{ text }`  | 1.1.0        | 是   | native  | —                | 拍照 / 选图后识别文字（中文）；结果超过 64000 字 → `RESULT_TOO_LARGE` |
| `ai.chat`              | `zl.ai.chat({ prompt })` → `{ text }`            | 1.1.0        | 是   | host-ui | —                | 宿主先弹确认（「使用当前账号调用 AI？」），用户确认后才生成；`prompt` ≤ 4000 字 |
| `notification.send`    | `zl.notification.send({ title, content? })` → `{ delivered, suppressed }` | 1.1.0 | 是 | host-ui | —           | 宿主先弹确认（「发送到我的通知中心？」）；`title` ≤ 60、`content` ≤ 300；`suppressed` 表示被静默的原因 |
| `social.shareToConversation` | `zl.social.shareToConversation({ title, summary?, objectRef })` → `{ sent }` | 1.1.0 | 是 | host-ui | —        | 先选会话对象、再弹确认；`title` ≤ 80、`summary` ≤ 200，`objectRef` 是不超过 8 项的 `{ 键: 值 }`（值 ≤ 256 字） |

这三种「宿主代为发送」的操作，用户在确认卡上点取消 → `AUTH_DENIED`。

### `zl.widget` / `zl.quickActions` / `zl.miniProgram` — 入口与跨应用

| 宿主方法                  | SDK 调用                                           | 最低 hostApi | 手势 | 说明                                                                 |
| ------------------------- | -------------------------------------------------- | ------------ | ---- | -------------------------------------------------------------------- |
| `widget.update`           | `zl.widget.update({ id, data })` → `{ ok }`        | 1.3.0        | 否   | 更新系统桌面组件快照；`id` 必须是 manifest `mobile.widgets` 里声明的，`data` 的键必须在它的 `fields` 里，值是字符串或数字且 ≤ 80 字。不会弹系统选择器——组件由用户在系统桌面手动添加 |
| `quickActions.set`        | `zl.quickActions.set({ actions: [{ id, title, path, icon? }] })` → `{ ok }` | 1.3.0 | 否 | 从已声明的 `mobile.quickActions` 里**原样**选择并排序（`id` / `path` / `title` 都要和清单一致）；空数组清掉桌面快捷操作 |
| `miniProgram.navigateTo`  | `zl.miniProgram.navigateTo({ appId, path, extraData? })` | 1.3.0 | 是 | 打开另一个小程序并等待返回（最长 30 分钟）→ `{ extraData }`；`appId` 是应用标识（appid / appKey），不是 installation id |
| `miniProgram.invoke`      | `zl.miniProgram.invoke({ appId, capability, data? })` | 1.3.0 | 是 | 调目标小程序声明的动作 / 能力，同样等返回 → `{ extraData }`            |
| `miniProgram.navigateBack` | `zl.miniProgram.navigateBack({ extraData? })` → `{ extraData }` | 1.3.0 | 否 | 把结果回传给来源应用；`miniProgram.finish`（1.4.0）同义，当前 SDK 只导出 `navigateBack` |

跨应用调用前，宿主会弹**协作确认卡**（来源 → 目标、能力、`input` 字段化的传递内容、写入标识）。目标必须在
`allowFrom` 里允许当前应用；同一目标最多排 4 条；收发数据是有限 JSON 对象、≤ 8 KiB。目标用
`await zl.system.getLaunchOptions()` 读 `scene: 'miniProgram'`、`query.path` 与 `query.miniPayload`
（`JSON.stringify({ appId, extraData, capability? })`），`referrerInfo` 是同一份对象。回传结果的 `status` 取
`completed | pending | cancelled | failed`，`summary` 会进入来源侧的收据与协作记录（旧值 `saved` / `ok` 仍可识别）。
**业务回执不是授权凭证**。详细规则见 [Manifest v2 配置 · 入口](manifest.md)。

### `zl.auth.getSetting` / `zl.app` — 与桌面共用的接口

| 宿主方法          | SDK 调用                            | 微信对应             | 说明                                                                 |
| ----------------- | ----------------------------------- | -------------------- | -------------------------------------------------------------------- |
| `auth.getSetting` | `zl.auth.getSetting()` → `{ authSetting }` | `wx.getSetting` | `authSetting` 只含**已同意**的项（`profile` / `phone` / `email`），没出现表示没问过或拒绝过 |
| `app.checkUpdate` | `zl.app.getUpdateManager()` / `zl.app.checkUpdate()` | `wx.getUpdateManager` | 检查线上版本更新；`applyUpdate()` 切到新版本并重新加载                 |
| `clipboard.write` | `zl.app.setClipboardData({ data })` | `wx.setClipboardData` | 需要声明 `clipboard.write`，且必须在点击后调用（`CLIPBOARD_GESTURE_REQUIRED`） |

`zl.auth.authorize({ scopes, reason })` 弹系统授权框（要 `host_api.requires` 声明 `user.profile` / `user.phone` / `user.email`），
`zl.auth.getIdentity()` 静默拿 `openid`，见 [版本更新与授权登录](app-runtime.md)。

## 事件

| 宿主事件名     | SDK 订阅                                           | 最低 hostApi | 载荷                                                         |
| -------------- | -------------------------------------------------- | ------------ | ------------------------------------------------------------ |
| `windowResize` | `zl.system.onWindowResize(cb)` / `offWindowResize` | 1.0.0        | `{ windowWidth, windowHeight, screenTop, keyboardHeight?, safeArea, safeAreaInsets, orientation }` |
| `themeChange`  | `zl.system.onThemeChange(cb)` / `offThemeChange`   | 1.0.0        | `{ theme: 'light' \| 'dark' }`                               |
| `appShow`      | `zl.system.onAppShow(cb)` / `offAppShow`           | 1.0.0        | `{}`                                                         |
| `appHide`      | `zl.system.onAppHide(cb)` / `offAppHide`           | 1.0.0        | `{}`                                                         |
| `keyboard`     | `zl.system.onKeyboardHeightChange(cb)` / `offKeyboardHeightChange` | 1.1.0 | `{ height, visible }`                                          |
| `pageChange`   | `zl.nav.onPageChange(cb)`                          | 1.1.0        | `PageStack`（见下）                                           |
| `backRequest`  | `zl.nav.onBackRequest(cb)`                         | 1.2.0        | `{ action: 'back' \| 'home', requestId, initialRoute }`       |
| `updateReady`  | 通过 `zl.app.getUpdateManager().onUpdateReady(cb)` | 1.0.0        | `UpdateCheckResult`                                           |
| `foldChange`   | `zl.system.onFoldChange(cb)` / `offFoldChange`（下一版 SDK；当前读 `getSystemSetting().foldable`） | 1.6.0 | `FoldableInfo`（见上「折叠屏（iPhone Duo）参数」） |

订阅函数返回一个取消订阅的函数；不订阅的事件宿主不会推送。

## CSS 变量（`document.documentElement`）

SDK 在握手完成与每次窗口变化时写入；`zleap.css` 给出 0px / `100vh` 的兜底值。

| 变量                                                                                       | 含义                                 |
| ------------------------------------------------------------------------------------------ | ------------------------------------ |
| `--zl-safe-area-inset-top` / `-right` / `-bottom` / `-left`                                | 安全区相对应用视口的内边距           |
| `--zl-status-bar-height`                                                                   | 状态栏高度                           |
| `--zl-window-height`                                                                       | 可视区域高度（桌面 / 未握手时为 `100vh`） |
| `--zl-menu-button-top` / `-right` / `-bottom` / `-left` / `-width` / `-height`              | 胶囊矩形（视口坐标）                 |
| `--zl-screen-width` / `--zl-screen-height` / `--zl-window-width` / `--zl-screen-top`        | 屏幕与窗口信息                       |
| `--zl-keyboard-height`                                                                     | 键盘高度                             |
| `--zl-navigation-bar-height` / `--zl-navigation-bar-bottom` / `--zl-custom-navigation-height` | 导航栏高度 / 下沿（自定义头部用） |
| `--zl-menu-button-right-gap` / `--zl-menu-button-reserved-right`                            | 胶囊距右边距 / 胶囊占掉的右侧宽度    |
| `--zl-fold-pose` / `--zl-fold-display` / `--zl-fold-hinge` / `--zl-top-chrome`（下一版 SDK） | 折叠形态，取值同 `FoldableInfo`；未更新时读 `getSystemSetting().foldable` |

**不要用 `env(safe-area-inset-*)`**（跨域 iframe 里不可靠）；也不要假设握手前就有值——首帧可能还是 0px。

## 关键返回结构

```jsonc
// zl.system.getWindowInfo()（单位 CSS 像素，坐标以屏幕左上角为原点）
{
  "pixelRatio": 3,
  "screenWidth": 390, "screenHeight": 844,
  "windowWidth": 390, "windowHeight": 753,   // 可视区域 = 应用 iframe 视口
  "screenTop": 91,                            // 视口上边缘距屏幕顶部（default 导航样式 > 0，custom 为 0）
  "statusBarHeight": 47,
  "keyboardHeight": 0,                        // 可能缺省
  "safeArea": { "left": 0, "right": 390, "top": 47, "bottom": 810, "width": 390, "height": 763 },
  "safeAreaInsets": { "top": 0, "right": 0, "bottom": 34, "left": 0 },
  "orientation": "portrait"
}

// zl.system.getFoldableInfo() / zl.system.getSystemSetting().foldable（单位 CSS 像素）
{
  "isFoldable": true,
  "display": "inner",                         // cover | inner
  "hinge": "partiallyOpen",                   // closed | partiallyOpen | fullyOpen | unknown
  "pose": "book",                             // cover | flat | book | laptop
  "division": { "left": 455.5, "top": 0, "width": 40, "height": 669, "orientation": "vertical", "active": true },
  "occlusion": { "left": 867, "top": 0, "width": 84, "height": 124 },
  "topChrome": "bar",                         // bar | corner（Duo 展开竖屏）
  "topChromeHeight": 44
}
// 非折叠设备只有 { "isFoldable": false }；zl.system.getSystemSetting() 返回
{ "deviceOrientation": "portrait", "foldable": { ...FoldableInfo } }

// zl.system.getLayoutInfo()
{
  ...WindowInfo,
  "keyboardVisible": false,
  "navigationStyle": "default",               // 由 screenTop 推导
  "navigationBarHeight": 44,
  "navigationBarBottom": 91,
  "menuButton": { "width": 87, "height": 32, "top": 53, "right": 383, "bottom": 85, "left": 296,
                  "topGap": 6, "rightGap": 7, "reservedRight": 94 }
}

// zl.system.getLaunchOptions()
{
  "scene": "panel",                            // panel | recent | link | push | assistant | miniProgram | widget | quickAction
  "query": { "path": "/detail?id=1", "miniPayload": "{\"appId\":\"…\",\"extraData\":{}}" },
  "referrerInfo": { "appId": "…", "extraData": {}, "capability": "…" } // 仅 miniProgram 场景
}

// zl.nav.getCurrentPages()
{
  "pages": ["/", "/detail"], "current": "/detail",
  "mode": "managed", "initialRoute": "/", "tabBarRoutes": ["/", "/me"],
  "hostStackDepth": 2, "isTabBarPage": false,
  "canGoBack": true, "canGoHome": false, "leftAction": "back",  // none | back | home
  "title": "账单详情"
}
```

## 错误码

宿主 API 与 Cloud SDK 一样，失败时抛 `AppError`，`errCode` 是下表的字符串（`errMsg` 不含服务端说明，提示文案请自己按 `errCode` 维护）。

| 错误码                                                                         | 含义与处理                                                                                     |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `UNSUPPORTED_OPERATION`                                                        | 当前宿主没有这个能力：桌面端、旧版宿主、App Store 渠道关闭了 `native` 级，或路由模式不允许该调用 |
| `SCOPE_FORBIDDEN`                                                              | 方法需要的能力没在 `host_api.requires` 里声明                                                  |
| `GESTURE_REQUIRED` / `AUTH_GESTURE_REQUIRED` / `CLIPBOARD_GESTURE_REQUIRED`    | 必须由用户点击 / 按键触发（在点击回调里立即调用，不要 `await` 别的东西之后再调）               |
| `AUTH_DENIED`                                                                  | 用户拒绝授权；拒绝过的项 24 小时内不再弹框，直接返回这个码                                     |
| `AUTH_SCOPE_UNDECLARED`                                                        | manifest 的 `host_api.requires` 没声明对应的 `user.*`                                          |
| `UI_BUSY`                                                                      | 已有一个模态在显示（`ui.showModal`、`ui.showActionSheet`、`social.*` 等共享一个互斥槽）         |
| `RATE_LIMITED`                                                                 | 调用太频繁，超过该方法的频率上限                                                               |
| `HOST_TOO_OLD`                                                                 | 宿主 `hostApi` 低于方法的 `since`（或 manifest 的 `mobile.minHostApi`）                        |
| `SCHEMA_INVALID`                                                               | 参数不合法（必填项缺失、长度超限、未知枚举值……）                                               |
| `CALL_TIMEOUT`                                                                 | 宿主没有响应：多半是没在宿主里运行（浏览器直接打开）或窗口已关闭                               |
| `CANCELLED`                                                                    | 窗口已关闭或用户取消                                                                           |
| `NO_PREVIOUS_PAGE` / `PAGE_STACK_LIMIT` / `INVALID_TAB_ROUTE`                  | `managed` 路由：没有上一页 / 栈超过 10 层 / tab 页与普通页的方法用错                            |
| `FEATURE_UNAVAILABLE`                                                          | 启动预检：`mobile.requiredApis` 里列的方法当前宿主不可用                                       |
| `FILE_TOO_LARGE`                                                               | 导出 / 打开的文件超过 90 KiB，或选到的文件超过 20 MiB                                          |

## 相关

- [手机小程序](miniprogram.md) — 怎么声明、部署并在 zleap-app 里打开
- [Manifest v2 配置](manifest.md) — `runtime.ui.mobile` 全字段
- [状态与错误码](status-codes.md) — Cloud SDK 与平台错误码
- [权限与授权](permissions.md) — Cloud 数据授权、安装级权限、后台能力
