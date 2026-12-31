<!-- 由 zleap-app-kit/scripts/sync-skill-references.mjs 从云开发文档站 guide/miniprogram.md 生成，请改文档站后重新同步 -->

# 手机小程序：在 zleap-app 里运行

云开发应用不用另写一套手机代码。在 `manifest.json` 的 `runtime.ui.mobile` 里声明手机版，同一个应用包就会出现在
**zleap-app**（手机 App）的「小程序」面板里：在「消息」页从顶部下拉，在「常用的小程序」里点应用 = 微信同款的下拉二楼。

> **目前只支持「仅 PC」或「仅移动端」二选一**（2026-12-29）：
> - 写了 `runtime.ui.mobile.enabled: true`（或 `runtime.ui.platform: "mobile"`）的应用是**仅移动端**：只在 zleap-app 小程序面板里提供，PC 桌面/浏览器不展示、不打开；
> - 没写 `mobile`（或显式 `runtime.ui.platform: "pc"`）的应用是**仅 PC**：只在 zleapOS 桌面/浏览器里打开，不出现在 zleap-app 小程序面板/移动端应用列表；
> - 不支持同时声明 PC + 移动端，`platform` 与 `mobile.enabled` 冲突会被 `MANIFEST_UNSUPPORTED` 拒绝。
>
> 两端代码共用 `runtime.ui.entry`，但平台入口互斥：PC 端应用中心/已安装列表不展示仅移动端应用，移动端小程序面板/应用列表也不展示仅 PC 应用。移动端专用 API（扫码、相机、震动、桌面组件、通知等）在 PC 端不提供。

> **和微信小程序的关系**（提示）
>
> 手机小程序就是「云开发应用换了个宿主」：数据集合、云函数、Cloud SDK 和桌面端完全一样，
> 宿主从 zleapOS 桌面换成了 zleap-app。手机宿主 API（`zl.system`、`zl.ui`、`zl.nav`、`zl.storage`……）
> 尽量对齐微信小程序的 `wx.*` 命名，会用微信小程序就能看懂大半；完整清单见
> [手机宿主 API 参考](mini-host-api.md)。

## 一键生成并部署

前提：装好 Node.js 20.19+ 并有一个 zleapOS 账号（见 环境准备与安装（文档站 /guide/install））。OS 地址下文写作 `https://os.example.com`。

```bash
# ① 生成仅移动端项目（manifest 会写入 runtime.ui.platform: "mobile" 与 runtime.ui.mobile.enabled，viewport 与底部安全区样式一并改好）
npm create zleap-app@latest my-mini -- --mobile --name "我的小程序" --target https://os.example.com -y

cd my-mini

# ② 浏览器授权登录（manifest 还没有 appid 时，授权页同时新建应用）
npm run login

# ③ 构建 → 检查 → 上传开发版本 → 装到本人
npm run deploy
```

`--mobile` 只做三件事，都可以手动补：`runtime.ui.platform` 设为 `"mobile"`、`runtime.ui.mobile.enabled` 设为 `true`；`index.html` 的 viewport 改为
`viewport-fit=cover`；在样式里加一段用 `var(--zl-safe-area-inset-bottom)` 的底部留白示例。不加 `--mobile` 生成的是仅 PC 应用（`runtime.ui.platform: "pc"`）。

### 在 zleap-app 里直接打开

`npm run deploy` 之后，**不用发布**就能在手机上打开（开发版本只有你自己和这个应用的开发者看得到）：

1. 用**同一个账号**登录 **zleap-app**；
2. 进入「**消息**」页，从屏幕顶部**下拉**，露出「最近使用的小程序」面板；再往下（或点「更多 ›」）进入「**我的小程序**」，
   找到你的应用点开。刚装的应用在「常用的小程序」里；
3. 读屏 / 开关控制用户的下拉手势不可用，走「消息」页右上角「**更多功能**」→「**小程序**」，效果相同。

几点要知道：

- 面板的目录最多缓存 60 秒：部署完立刻打开可能还看不到，等一会儿重新展开面板即可。
- 第一次打开会弹出「**获取云数据访问权限**」面板（Cloud 数据授权）：勾选后保存，应用才能读写声明的集合 / 文件；
  「取消」不影响进入，之后可在胶囊菜单「**⋯**」→「**权限设置**」里调整。见 [权限与授权](permissions.md)。
- 仅移动端应用不能用 `npm run open` 在 PC 浏览器打开（命令会直接提示去 zleap-app），验收请用 zleap-app；PC 端只运行仅 PC 应用。
- 要给全企业同事用，仍然要「发布为线上版本」，见 从开发到上线（文档站 /guide/dev-to-production）。

### 已有项目：改成仅移动端

不加 `--mobile` 生成的项目，或之前做的应用，只要在 `manifest.json` 里加 `platform` 与 `mobile`：

```json
{
  "runtime": {
    "ui": {
      "type": "iframe",
      "entry": "index.html",
      "platform": "mobile",
      "mobile": { "enabled": true }
    }
  }
}
```

然后照常 `npm run deploy`。应用会变成**仅移动端**，只出现在 zleap-app 面板里，PC 桌面/浏览器和 PC 应用中心不再展示/打开；仅 PC 应用也不会出现在 zleap-app 的小程序面板/应用列表里。
旧 manifest 不写 `platform` 时按 `mobile.enabled` 推断（`true` = 仅移动端，否则仅 PC），显式写 `platform` 时不得与 `mobile.enabled` 冲突。

## 适配手机：布局与安全区

手机和桌面共用同一个入口，所以先让界面在窄屏下能用（几列变一列、按钮够大、长文本换行），再处理手机特有的部分。

### 安全区用 CSS 变量，不用 `env()`

宿主握手完成、以及每次窗口尺寸变化时，SDK 会把真实值写到 `document.documentElement` 的 CSS 变量上；
`zleap.css` 给了 0px 兜底（桌面 / 未握手时不变）：

| 变量                                                                                 | 含义                                         |
| ------------------------------------------------------------------------------------ | -------------------------------------------- |
| `--zl-safe-area-inset-top` / `-right` / `-bottom` / `-left`                          | 安全区相对应用视口的内边距，直接拿来做 padding |
| `--zl-status-bar-height`                                                             | 状态栏高度                                   |
| `--zl-window-height`                                                                 | 可视区域高度（桌面时是视口高度）             |
| `--zl-menu-button-top` / `-bottom` / `-left` / `-right` / `-width` / `-height`       | 右上角胶囊矩形（视口坐标）                   |
| `--zl-screen-width` / `--zl-screen-height` / `--zl-window-width` / `--zl-screen-top` | 屏幕与窗口信息                               |
| `--zl-navigation-bar-height` / `--zl-navigation-bar-bottom` / `--zl-custom-navigation-height` | 导航栏高度 / 底部位置                |
| `--zl-keyboard-height`                                                               | 键盘高度                                     |

```css
.bottom-bar { padding-bottom: var(--zl-safe-area-inset-bottom); }
```

**不要用 `env(safe-area-inset-*)`**：它在沙箱 iframe 里不可靠。也不要假设握手前就有值——首帧可能是 0，值到齐后会自动刷新。

### 导航栏：`default` 还是 `custom`

`runtime.ui.mobile.navigationStyle`（缺省 `default`）决定导航栏由谁画：

- **`default`**：宿主画导航栏（标题、返回 / 回首页按钮，右侧是固定的胶囊菜单）。应用内容从导航栏下方开始，
  `screenTop > 0`。**不要再在内容区加返回按钮**；导航栏样式在 `navigationBar` 里配（见下一节）。
- **`custom`**：WebView 从屏幕顶端铺满，宿主只保留右上角胶囊；导航栏由应用自己画。用
  `await zl.system.getLayoutInfo()` 取 `navigationBarBottom`（导航栏下沿）和 `menuButton.reservedRight`
  （胶囊占掉的右侧宽度），别让内容压到胶囊下面。

桌面窗口用的自绘顶栏 `<header class="zl-titlebar" data-zleap-drag>` 在手机上不需要：`default` 样式下宿主已经画了导航栏，
再画一条会有两条顶栏，而且 `.zl-titlebar` 的左内距是给桌面交通灯留的 120px。窄屏下隐藏它：

```css
@media (max-width: 560px) {
  .zl-titlebar { display: none; }
}
```

`create-zleap-app --mobile` 生成的样式里已经带上这一条。

### 折叠屏（iPhone Duo）

只在"仅移动端"小程序里出现，是普通手机之上的几种额外形态，不要为它改掉手机上的原布局。
`zl.system.getSystemSetting()` 的 `foldable` 字段（宿主协议 1.6.0 起；旧 SDK 原样透传）和
`zl.system.getFoldableInfo()` 给出当前形态，变化时宿主发 `foldChange` 事件：

```js
const { foldable } = await zl.system.getSystemSetting();
// foldable: { isFoldable, display, hinge, pose, division?, occlusion?, topChrome, topChromeHeight }
//   pose: cover（合上外屏）/ flat（平放展开）/ book（半折、竖折痕）/ laptop（半折、横折痕）
```

- **展开横屏**：宿主把画布限宽居中（`maxWidth`，缺省 480），两侧留深色底；`getWindowInfo()` 的
  `screenWidth` 就是画布宽度，`safeAreaInsets.left/right` 已按画布换算（通常是 0）。
- **展开竖屏**：顶部是 `topChrome: 'corner'`——宿主把标题和胶囊收进状态区同一带，和系统角标并排。
  `menuButton.top` 可能小于 `statusBarHeight`，自定义导航按 `menuButton` 对齐，不要用
  `statusBarHeight + 44` 推导航栏高度。
- **半折叠**：`pose` 是 `book` / `laptop` 时用 `division`（画布坐标的折痕带）把内容切成两栏，
  各占一半并避让折痕；`active: false` 的 `division` 是平放后的残留读数，忽略它。
- **定布局用 `pose`，别用宽度断点**：书式、笔记本式、平放可能同尺寸，宽度断点分不出来。
- 宿主不再因 `orientation: "portrait"` 锁方向，旋转由窗口信息与 `foldChange` 通知。
- CSS 变量 `--zl-fold-pose` 等随下一版 SDK 提供；现在用上面的接口。

### 先握手，再探测能力

- 启动时先 `await zl.system.getWindowInfo()`（任何一个 `zl.system` 信息接口都行）完成握手，之后 `zl.system.canIUse('ui.showModal')` 才有结果；
  握手前和桌面端都是 `false`。
- 桌面端没有的能力会返回 `UNSUPPORTED_OPERATION`（`canIUse` 也是 `false`），同一份代码在桌面上照常运行。
  按能力分支，而不是判断「是不是手机」：

```js
await zl.system.getWindowInfo();
if (zl.system.canIUse('ui.showModal')) await zl.ui.showModal({ content: '确定删除吗？' });
else if (!window.confirm('确定删除吗？')) return; // 桌面沙箱里 window.confirm 被禁用，这里换成应用自己的确认文案
```

## 路由：`routing`

`runtime.ui.mobile.routing` 声明应用怎么换页；不写时按 `single` 处理，老应用零改动。

| `mode`    | 谁管页面栈 | 应用怎么切换页面                                                                                                  |
| --------- | ---------- | ----------------------------------------------------------------------------------------------------------------- |
| `single`  | 应用自己   | 不改代码。宿主不读子页面 URL；左上角的「回首页」= 重新进入应用（`zl.nav.exit` 的语义）                          |
| `managed` | 宿主       | `zl.nav.navigateTo({ url })` / `redirectTo` / `reLaunch` / `switchTab` / `navigateBack`；读 `zl.nav.getCurrentPages()` |
| `history` | 浏览器路由 | 应用入口绑定一次 `zl.nav.bindHistory({ initialRoute, tabBarRoutes, getPath, getTitle, goHome, onError })`        |

`managed` 的写法（推荐给新的多页应用）：

```json
{
  "runtime": {
    "ui": {
      "mobile": {
        "enabled": true,
        "minHostApi": "1.2.0",
        "routing": {
          "mode": "managed",
          "initialRoute": "/",
          "tabBarRoutes": ["/", "/ledger", "/me"],
          "pages": {
            "/": { "title": "账本" },
            "/detail": { "title": "账单详情", "presentation": "push" },
            "/edit": { "title": "编辑", "presentation": "modal" }
          }
        }
      }
    }
  }
}
```

- `tabBarRoutes` 里的路径是「根页」：只能用 `switchTab` 切过去，Tab 根页不显示左按钮；普通页用 `navigateTo` 压栈（栈深上限 10）。
- `pages` 给每个路径配 `title`（≤ 32 字）、`navigationStyle`、`backgroundColor` 和 `presentation`（`push` 从右滑入 / `modal` 从下弹出 / `none` 不动画）。
- `getCurrentPages()` 返回 `{ pages, current, mode, initialRoute, tabBarRoutes, hostStackDepth, isTabBarPage, canGoBack, canGoHome, leftAction }`，
  还能订阅 `zl.nav.onPageChange(cb)`；`leftAction` 是 `none` / `back` / `home`，自定义头部按它决定左按钮。
- `history` 模式用应用自己的路由器（hash `#/...`）。`bindHistory` 在入口、路由器开始跳转前绑定一次：用 `getPath` 提供去掉部署前缀的业务路径，
  用自定义路由器时提供 `goHome`，否则包内路径无法安全替换时会重新进入。内存路由 / 框架不产生浏览器历史事件时，在路由提交后调用
  `zl.nav.reportRoute({ path, title, isTabBarPage, canGoBack })`，订阅 `zl.nav.onBackRequest` 处理 `back` / `home`，
  完成后回执 `zl.nav.completeBack({ requestId, handled })`（一次只发一个，超时 2 秒）。
- 要拦截离开（表单没保存）用 `zl.nav.setLeaveAlert({ enabled: true })`（Host API 1.3.0 起）。
- 改了 `routing` / `requiredApis` 这类新字段，要用新版 CLI 检查（旧版 CLI 不认识会报校验失败）：`npm i -D @zleap-ai/app-cli@latest`。

## manifest 配置：`runtime.ui.mobile`

所有字段都写在 `runtime.ui.mobile` 下，是严格模式（多一个未知字段上传就会报 `MANIFEST_UNSUPPORTED`）。

| 字段                | 默认        | 说明                                                                                                       |
| ------------------- | ----------- | ---------------------------------------------------------------------------------------------------------- |
| `enabled`           | 必填        | `true` 才会出现在 zleap-app 的小程序面板                                                                    |
| `navigationStyle`   | `default`   | `default` 宿主画导航栏 / `custom` 应用自己画（只剩右上角胶囊）                                              |
| `navigationBar`     | —           | 仅 `default` 样式：`title`（1–20 字，缺省取应用名）、`backgroundColor`（`#rrggbb`）、`textStyle`（`black` / `white`） |
| `backgroundColor`   | —           | WebView 背景与加载间隙，`#rrggbb`                                                                           |
| `orientation`       | `portrait`  | `portrait` 固定竖屏 / `auto` 允许旋转；折叠屏（iPhone Duo）上宿主跟随设备姿态，不按它锁方向              |
| `maxWidth`          | —           | 320–1200；宽屏（平板、iPhone Duo 内屏、PC 浏览器里打开手机版）限宽，PC 打开时窗口宽度也按它，缺省 375；zleap-app 里手机与半折叠不套，Duo 展开横屏未声明时默认 480 |
| `minHostApi`        | `1.0.0`     | 需要的宿主协议下限（semver）。低于它启动失败 `HOST_TOO_OLD`（「请升级 App 后再试」）                         |
| `requiredApis`      | `[]`        | 启动预检的宿主方法名列表（如 `ui.showToast`、`system.getLaunchOptions`）。缺任何一项启动失败 `FEATURE_UNAVAILABLE` |
| `routing`           | —           | 路由模式与页面样式，见上一节                                                                                |
| `quickActions`      | `[]`        | 快捷操作入口（磁贴长按、胶囊菜单和搜索里能用），见下                                                      |
| `widgets`           | `[]`        | 系统桌面小组件的字段声明，见下                                                                              |
| `actions`           | `[]`        | 给助手 / 其他小程序调用的动作声明，见下                                                                     |
| `pullDownRefresh`   | `false`     | 预留字段，当前版本不生效                                                                                    |

`requiredApis` 写的是**宿主方法名**（就是 [手机宿主 API 参考](mini-host-api.md) 里的「宿主方法」一列），
不是 `zl.*` 的调用名：例如 `ui.showToast`、`system.getLaunchOptions`、`nav.switchTab`、`storage.get`。写错名字会被当成缺少该能力。

### 入口：快捷操作、桌面组件、助手动作

这三个数组都是「应用内的绝对路径 + 标题」的声明，不改变应用商店的可见性，也不授予任何数据权限。路径里不能带查询串、片段或外链。

```json
{
  "quickActions": [{ "id": "new", "title": "记一笔", "path": "/add" }],
  "widgets": [
    {
      "id": "balance",
      "title": "本月收支",
      "path": "/summary",
      "fields": [{ "key": "expense", "label": "支出" }]
    }
  ],
  "actions": [
    {
      "id": "new-entry",
      "title": "记一笔",
      "path": "/add",
      "description": "记一条收支",
      "keywords": ["记账", "午饭"],
      "assistant": true,
      "allowFrom": ["zleap.lister"],
      "effect": "write",
      "mode": "page",
      "input": [{ "key": "amount", "label": "金额", "required": true }]
    }
  ]
}
```

- `quickActions`：`{ id, title, path, icon? }`。也可以运行时用 `zl.quickActions.set({ actions: [...] })` 选择与排序
  （只从已声明的快捷操作里选，空数组 = 清掉桌面快捷操作），由用户确认后写入系统入口。
- `widgets`：`{ id, title, path, fields: [{ key, label }] }`。运行时用 `zl.widget.update({ id, data })` 更新，
  `data` 的键必须在 `fields` 里，值是字符串或有限数字（每项 ≤ 80 字）。组件展示用户确认的字段，不要在组件里放敏感数据。
- `actions`：给助手和别的应用调用的动作。`assistant: true` 表示助手可以通过标题 / 关键词发现它；`allowFrom` 列出允许调用它的来源 appKey；
  `effect` 是 `read` / `write`（缺省 `write`，写入每次都要用户在协作确认卡里确认）；`mode: background` 走后台执行（需要 `cloudCapability`）；
  `input` 是确认卡里「将传递给」的字段声明（`label` 展示，`required: true` 的能力不会出现在「发送到其他应用」里）。
- 小程序之间互相调用用 `zl.miniProgram.navigateTo({ appId, path, extraData })` / `invoke({ appId, capability, data })` / `navigateBack({ extraData })`，
  目标在 `getLaunchOptions()` 的 `scene: 'miniProgram'` 里读 `query.path` 与 `query.miniPayload`。跨应用调用要用户手势、由宿主弹确认卡，详见参考页。

## 可用的手机宿主 API（`zl.*`）

完整的方法、参数、返回值与错误码见 [手机宿主 API 参考](mini-host-api.md)。按模块速查：

| 模块                                                          | 做什么                                                                                  | 微信对应                                         |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `zl.system`                                                   | 窗口 / 设备 / 应用信息、胶囊矩形、启动参数、`canIUse`、`getLayoutInfo`、折叠形态（`getSystemSetting().foldable` / `getFoldableInfo`），尺寸 / 主题 / 前后台 / `foldChange` 事件 | `wx.getWindowInfo`、`wx.getLaunchOptionsSync` 等 |
| `zl.ui`                                                       | toast、loading、模态、操作表、导航栏标题 / 颜色                                          | `wx.showToast`、`wx.showModal`、`wx.setNavigationBarTitle` 等 |
| `zl.nav`                                                      | 退出、重新进入（`exit` / `restart`）；路由（`navigateTo` 等，见上）                       | `wx.exitMiniProgram`、`wx.navigateTo`            |
| `zl.auth.getSetting`                                          | 只返回用户**已同意**的授权范围（不暴露「拒绝过」）                                       | `wx.getSetting`                                  |
| `zl.storage`                                                  | 本应用在本机的小容量键值存储：`get` / `set` / `remove` / `clear` / `getInfo`              | `wx.setStorageSync` 等                           |
| `zl.media`                                                    | `chooseImage({ source?: 'camera' \| 'album' })`、`takePhoto()`                           | `wx.chooseMedia`                                 |
| `zl.file`                                                     | `chooseFile()`、`exportFile({ fileName, data })`、`openDocument(...)`                   | `wx.chooseMessageFile`、`wx.openDocument`        |
| `zl.device`                                                   | `scanCode()`、`vibrate()`                                                                | `wx.scanCode`、`wx.vibrateShort`                 |
| `zl.ai`                                                       | `recognizeText()` 文字识别、`chat({ prompt })` 让用户和助手确认后生成                    | —                                                |
| `zl.notification`                                             | `send({ title, content? })` 发系统通知                                                   | —                                                |
| `zl.social`                                                   | `shareToConversation({ title, summary, objectRef })` 分享到会话                          | —                                                |
| `zl.widget` / `zl.quickActions`                               | 更新桌面组件 / 设置快捷操作                                                              | —                                                |
| `zl.miniProgram`                                              | `navigateTo` / `invoke` / `navigateBack` 跨小程序调用                                    | `wx.navigateToMiniProgram`                       |
| `zl.app.setClipboardData` / `zl.auth.authorize` / `zl.app.getUpdateManager` | 剪贴板、授权登录、版本更新（桌面也有，见 [版本更新与授权登录](app-runtime.md)） | `wx.setClipboardData` 等                         |

调用前的几道门（不满足就有错误码，别把它当成网络失败）：

| 门              | 说明                                                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 能力声明        | 方法在参考页「需要声明」一列有值的（如 `clipboard.write`、`device.vibrate`），要在 manifest `host_api.requires` 里声明，否则 `SCOPE_FORBIDDEN` |
| 用户手势        | 参考页「需要手势」一列为「是」的方法，必须在用户点击 / 按键后立即调用，否则 `GESTURE_REQUIRED`（`auth.*` 是 `AUTH_GESTURE_REQUIRED`，`clipboard.*` 是 `CLIPBOARD_GESTURE_REQUIRED`） |
| 发行渠道        | App Store 渠道关闭 `native` 一级接口（相机、选文件、扫码、振动、剪贴板、通知、分享等），调用返回 `UNSUPPORTED_OPERATION`；企业 / Android 渠道可用。以 `canIUse` 为准 |
| 限频与互斥      | 每个方法有调用频率（参考页「频率」列），超出 `RATE_LIMITED`；同一时刻只能有一个模态，撞上 `UI_BUSY`                              |

## 调试与排查

- **`npm run logs`**：24 小时内的页面结构化错误和云函数日志，先看这里。
- 小程序窗口右上角胶囊「**⋯**」：**重新进入**（改完代码 / 授权后刷新）、**权限设置**（Cloud 数据授权与跨应用协作）、**关于**（版本与宿主协议）。
- 调试构建（`kDebugMode`）里胶囊菜单还有「**开发者工具**」：日志（console、未捕获异常、页面切换、状态机）、
  调用（宿主 API / `cloud.*` 每次调用的方法、耗时、参数、结果、错误）、系统（视口与安全区、胶囊、路由栈）。正式包没有这一项。
- Shell / 浏览器里也能看：`npm run preview` 用示例数据渲染界面（没有宿主，手机宿主 API 不可用）。

| 现象                                                        | 原因与处理                                                                                                                                     |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| zleap-app 面板里找不到自己的应用                            | manifest 没写 `runtime.ui.mobile.enabled: true`（是仅 PC 应用，不会出现在移动端）；或目录缓存还没过期 → 等 60 秒重新展开面板；或装到了别的账号 / 部署没成功（`npm run status`） |
| PC 应用中心/桌面看不到自己的应用                            | manifest 声明了仅移动端（`platform: "mobile"` 或 `mobile.enabled: true`）；PC 应用中心与桌面不展示，请用 zleap-app 打开 |
| 启动即失败「该应用需要 X，当前版本不支持」                  | `requiredApis` 里写了宿主没有的方法，或没有在 `host_api.requires` 声明它需要的能力，或当前渠道关了 `native` 级。看 `canIUse` 与参考页「需要声明」 |
| 启动即失败「请升级 App 后再试」                             | `minHostApi` 高于当前 zleap-app 的宿主协议版本（现在 1.6.0）                                                                                    |
| 调 `zl.ui.*` / `zl.system.*` 返回 `UNSUPPORTED_OPERATION`   | 在桌面端调用（`canIUse` 为 false），或该能力在 App Store 渠道被关闭                                                                             |
| 调 `zl.system.*` 返回 `CALL_TIMEOUT`                        | 没有在宿主里运行（浏览器直接打开）；用 `npm run preview` 看界面，真机用 zleap-app                                                               |
| 页面数据一直「还没就绪」/ 读不到集合                        | 第一次打开时的「获取云数据访问权限」面板没勾选保存；或开发环境 / 数据库还在开通（`npm run status`）               |
| 代码改了，手机还显示旧界面                                  | 重新 `npm run deploy` 后在胶囊菜单点「重新进入」；成员发布的线上版本要等 `zl.app.getUpdateManager()` 提示或在应用里切换                        |

## 相关

- [手机宿主 API 参考](mini-host-api.md) — 每个方法 / 事件 / CSS 变量与错误码
- [Manifest v2 配置](manifest.md) — `runtime.ui.mobile` 与全量字段
- 界面与官方样式（文档站 /guide/ui） — `zleap.css` 的类与四种状态
- Cloud SDK 使用（文档站 /guide/sdk） — 数据库、文件、云函数在手机上同样可用
- 从开发到上线（文档站 /guide/dev-to-production） — 发布给全企业、版本迭代
- [版本更新与授权登录](app-runtime.md) — `zl.auth.authorize`、`zl.app.getUpdateManager`
