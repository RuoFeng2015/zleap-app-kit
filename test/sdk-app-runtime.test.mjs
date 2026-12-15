// SDK 新增宿主 API（zl.system / zl.ui / zl.nav / auth.getSetting）的单测：
// 直接加载私有仓库里的可读源码 sdksrc/app.js，用假 MessagePort + 假宿主响应验证握手快照、
// CSS 变量、事件与“旧宿主返回 UNSUPPORTED_OPERATION”的兼容行为。
// 公开仓库 CI 没有 zleap-service 源码时跳过（与 sdk.test.mjs 对 dist 的处理一致）。
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { test } from 'node:test';

const root = fileURLToPath(new URL('..', import.meta.url));
const sourceRoot = process.env.ZLEAP_SERVICE_ROOT || join(root, '..', 'zleap-service');
const appPath = join(sourceRoot, 'internal', 'appdevcli', 'sdksrc', 'app.js');
const available = existsSync(appPath);

class Port {
  peer = null;
  onmessage = null;
  start() {}
  postMessage(data) {
    const peer = this.peer;
    queueMicrotask(() => peer?.onmessage?.({ data }));
  }
}

class FakeMessageChannel {
  constructor() {
    this.port1 = new Port();
    this.port2 = new Port();
    this.port1.peer = this.port2;
    this.port2.peer = this.port1;
  }
}

const WINDOW_INFO = {
  pixelRatio: 3,
  screenWidth: 390,
  screenHeight: 844,
  windowWidth: 390,
  windowHeight: 753,
  screenTop: 91,
  statusBarHeight: 47,
  safeArea: { left: 0, right: 390, top: 47, bottom: 810, width: 390, height: 763 },
  safeAreaInsets: { top: 0, right: 0, bottom: 34, left: 0 },
  orientation: 'portrait',
};
const MENU_BUTTON = { width: 87, height: 32, top: 53, right: 383, bottom: 85, left: 296 };

/** 装一个假宿主：window.parent.postMessage 收到 APP_CONNECT 后回 APP_READY，并按方法表应答。 */
function installHost({ host, methods = {} } = {}) {
  const calls = [];
  const vars = new Map();
  const state = { port: null };
  globalThis.MessageChannel = FakeMessageChannel;
  globalThis.document = {
    documentElement: {
      style: {
        setProperty(name, value) {
          vars.set(name, value);
        },
      },
    },
  };
  globalThis.window = {
    parent: {
      postMessage(message, origin, transfer) {
        if (message?.type !== '__zleap_app_connect') return;
        const port = transfer[0];
        state.port = port;
        const reply = (payload) => queueMicrotask(() => port.postMessage(payload));
        port.onmessage = (event) => {
          const { requestId, method, args } = event.data;
          calls.push({ method, args });
          const handler = methods[method];
          if (!handler) return reply({ requestId, error: { errCode: 'UNSUPPORTED_OPERATION' } });
          try {
            Promise.resolve(handler(args)).then(
              (result) => reply({ requestId, result }),
              (error) => reply({ requestId, error: { errCode: error?.errCode ?? 'RUNTIME_UNAVAILABLE' } }),
            );
          } catch (error) {
            reply({ requestId, error: { errCode: error?.errCode ?? 'RUNTIME_UNAVAILABLE' } });
          }
        };
        port.start?.();
        reply({ type: '__zleap_app_ready', protocol: 1, host });
      },
    },
    location: { pathname: `/api/v1/app-packages/runtime/${'A'.repeat(43)}/index.html` },
  };
  return { calls, vars, state };
}

let sequence = 0;
async function loadSdk() {
  // 每个用例一个新模块实例：通道与握手快照都是模块级状态。
  return import(`${pathToFileURL(appPath).href}?case=${++sequence}`);
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test('握手快照：窗口 / 应用 / 设备 / 胶囊直接来自 APP_READY，并写入 CSS 变量', { skip: !available }, async () => {
  const env = installHost({
    host: {
      windowInfo: WINDOW_INFO,
      appBaseInfo: { host: 'zleap-app', hostVersion: '2.3.0', hostBuild: '230', hostApi: '1.0.0', language: 'zh-CN' },
      deviceInfo: { platform: 'ios', system: 'iOS 18.1', isFoldable: false },
      menuButton: MENU_BUTTON,
      theme: 'dark',
      hostApi: '1.0.0',
      apis: ['system.getWindowInfo', 'ui.showModal'],
    },
  });
  const sdk = await loadSdk();

  assert.deepEqual(await sdk.system.getWindowInfo(), WINDOW_INFO);
  const base = await sdk.system.getAppBaseInfo();
  assert.equal(base.theme, 'dark', 'host.theme 覆盖 appBaseInfo 的缺省主题');
  assert.equal(base.hostApi, '1.0.0');
  assert.deepEqual(await sdk.system.getDeviceInfo(), { platform: 'ios', system: 'iOS 18.1', isFoldable: false });
  assert.deepEqual(await sdk.system.getMenuButtonBoundingClientRect(), MENU_BUTTON);
  assert.deepEqual(env.calls, [], '快照里有的信息不应再向宿主发请求');

  assert.equal(env.vars.get('--zl-safe-area-inset-bottom'), '34px');
  assert.equal(env.vars.get('--zl-safe-area-inset-top'), '0px');
  assert.equal(env.vars.get('--zl-status-bar-height'), '47px');
  assert.equal(env.vars.get('--zl-window-height'), '753px');
  assert.equal(env.vars.get('--zl-menu-button-top'), '-38px', '胶囊 top 减去 screenTop（default 导航样式下胶囊在视口上方）');
  assert.equal(env.vars.get('--zl-menu-button-left'), '296px');
  assert.equal(env.vars.get('--zl-menu-button-width'), '87px');
  assert.equal(env.vars.get('--zl-menu-button-height'), '32px');
});

test('canIUse 只读握手 apis，不发请求；握手前为 false', { skip: !available }, async () => {
  const env = installHost({ host: { windowInfo: WINDOW_INFO, apis: ['ui.showModal', 'system.getWindowInfo'], hostApi: '1.0.0' } });
  const sdk = await loadSdk();

  assert.equal(sdk.system.canIUse('ui.showModal'), false, '握手完成前没有 apis');
  await sdk.system.getWindowInfo();
  assert.equal(sdk.system.canIUse('ui.showModal'), true);
  assert.equal(sdk.system.canIUse('zl.system.getWindowInfo'), true, '允许带 zl. 前缀');
  assert.equal(sdk.system.canIUse('device.scanCode'), false);
  assert.deepEqual(env.calls, [], 'canIUse 不应产生请求');
});

test('旧宿主（无 host 快照）：新方法原样发请求，得到 UNSUPPORTED_OPERATION', { skip: !available }, async () => {
  const env = installHost({});
  const sdk = await loadSdk();

  await assert.rejects(sdk.system.getWindowInfo(), (error) => error instanceof sdk.AppError && error.errCode === 'UNSUPPORTED_OPERATION');
  assert.deepEqual(env.calls.map((call) => call.method), ['system.getWindowInfo']);
  assert.equal(sdk.system.canIUse('system.getWindowInfo'), false);
  assert.equal(env.vars.size, 0);
});

test('getLaunchOptions 与事件：windowResize 更新快照 / CSS 变量并派发给订阅者', { skip: !available }, async () => {
  const env = installHost({
    host: { windowInfo: WINDOW_INFO, menuButton: MENU_BUTTON },
    methods: {
      'system.getLaunchOptions': () => ({ scene: 'recent', query: { from: 'panel', bad: 1 } }),
    },
  });
  const sdk = await loadSdk();
  await sdk.system.getWindowInfo();

  assert.deepEqual(await sdk.system.getLaunchOptions(), { scene: 'recent', query: { from: 'panel' } });
  assert.deepEqual(env.calls.map((call) => call.method), ['system.getLaunchOptions']);

  const events = [];
  const unsubscribe = sdk.system.onWindowResize((event) => events.push(event));
  await tick();
  env.state.port.postMessage({
    type: '__zleap_app_event',
    event: 'windowResize',
    data: {
      windowWidth: 844,
      windowHeight: 390,
      screenTop: 0,
      safeArea: { left: 47, right: 797, top: 0, bottom: 369, width: 750, height: 369 },
      safeAreaInsets: { top: 0, right: 47, bottom: 21, left: 47 },
      orientation: 'landscape',
    },
  });
  await tick();

  assert.equal(events.length, 1);
  assert.equal(events[0].windowHeight, 390);
  assert.equal(events[0].orientation, 'landscape');
  assert.deepEqual(events[0].safeAreaInsets, { top: 0, right: 47, bottom: 21, left: 47 });
  assert.equal(env.vars.get('--zl-window-height'), '390px');
  assert.equal(env.vars.get('--zl-safe-area-inset-left'), '47px');
  assert.equal(env.vars.get('--zl-safe-area-inset-bottom'), '21px');
  assert.equal((await sdk.system.getWindowInfo()).windowWidth, 844, '快照随 resize 更新');

  unsubscribe();
  env.state.port.postMessage({ type: '__zleap_app_event', event: 'windowResize', data: { windowWidth: 390, windowHeight: 700 } });
  await tick();
  assert.equal(events.length, 1, '取消订阅后不再回调');
});

test('zl.ui：参数校验、回调风格与结果投影', { skip: !available }, async () => {
  const env = installHost({
    host: { apis: [] },
    methods: {
      'ui.showToast': (args) => ({ shown: true, echo: args.title }),
      'ui.showModal': () => ({ confirm: true, cancel: false }),
      'ui.showActionSheet': () => ({ tapIndex: 1 }),
    },
  });
  const sdk = await loadSdk();

  let completed = null;
  await new Promise((resolve) => {
    sdk.ui.showToast({
      title: '已保存',
      success: (result) => {
        completed = result;
      },
      complete: () => resolve(),
    });
  });
  assert.equal(completed, undefined);
  assert.deepEqual(env.calls[0], { method: 'ui.showToast', args: { title: '已保存' } });

  assert.deepEqual(await sdk.ui.showModal({ content: '要删除吗？', confirmText: '删除' }), { confirm: true, cancel: false });
  assert.deepEqual(await sdk.ui.showActionSheet({ itemList: ['拍照', '从相册选择'] }), { tapIndex: 1 });
  await assert.rejects(sdk.ui.showToast({ title: '' }), (error) => error.errCode === 'SCHEMA_INVALID');
  await assert.rejects(sdk.ui.showActionSheet({ itemList: [] }), (error) => error.errCode === 'SCHEMA_INVALID');
  await assert.rejects(sdk.ui.setNavigationBarColor({ frontColor: '#ffffff' }), (error) => error.errCode === 'SCHEMA_INVALID');
});

test('zl.nav 与 auth.getSetting：走 app 通道，只返回已同意项', { skip: !available }, async () => {
  const env = installHost({
    host: { apis: ['nav.exit', 'auth.getSetting'] },
    methods: {
      'nav.exit': () => ({}),
      'auth.getSetting': () => ({ scopes: ['profile', 'phone', 'unknown'] }),
    },
  });
  const sdk = await loadSdk();

  await sdk.nav.exit();
  assert.deepEqual(env.calls[0], { method: 'nav.exit', args: {} });
  assert.deepEqual(await sdk.getSetting(), { authSetting: { profile: true, phone: true } });
});

test('showModal 结果不合法时报 PROTOCOL_MISMATCH', { skip: !available }, async () => {
  installHost({ host: {}, methods: { 'ui.showModal': () => ({ confirm: 'yes' }) } });
  const sdk = await loadSdk();
  await assert.rejects(sdk.ui.showModal({ content: '确定？' }), (error) => error.errCode === 'PROTOCOL_MISMATCH');
});

test('包入口 zl 暴露 system / ui / nav 与 auth.getSetting', { skip: !available }, async () => {
  installHost({ host: {} });
  const indexPath = join(sourceRoot, 'internal', 'appdevcli', 'sdksrc', 'index.js');
  const sdk = await import(`${pathToFileURL(indexPath).href}?case=${++sequence}`);
  assert.equal(typeof sdk.zl.system.getWindowInfo, 'function');
  assert.equal(typeof sdk.zl.system.onWindowResize, 'function');
  assert.equal(typeof sdk.zl.ui.showModal, 'function');
  assert.equal(typeof sdk.zl.nav.exit, 'function');
  assert.equal(typeof sdk.zl.auth.getSetting, 'function');
  assert.equal(typeof sdk.zl.app.checkUpdate, 'function');
  assert.equal(typeof sdk.zl.cloud.database, 'function');
});
