// 项目生成的纯逻辑：参数解析、命名校验、模板复制与占位符替换、skills 安装。
// 不依赖第三方包，便于 npx 秒开，也便于单元测试。
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';

/** 平台生成的 appid（云开发控制台「创建应用」得到），与服务端 pkg/appid.Platform 一致。 */
export const APPID_PATTERN = /^zl[0-9a-f]{16}$/;

/** 旧的命名空间 app_key（com.example.todo）。服务端在清理阶段之前仍接受，只为已有应用保留。 */
export const APP_KEY_PATTERN = /^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*(?:\.[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*)+$/;

/** react-ts：React + TypeScript + Vite（构建到 dist/）；vanilla：原生 HTML / JS，不用构建（应用在 app/）。 */
export const TEMPLATES = ['react-ts', 'vanilla'];

/** 需要 Vite 7 的模板（对 Node.js 版本有要求）。 */
export const BUILD_TEMPLATES = ['react-ts'];

/** 需要做占位符替换的文本文件（相对模板根目录）。 */
const SUBSTITUTED = ['package.json', 'manifest.json', 'index.html', 'LICENSE', 'README.md', 'AGENTS.md', 'app/manifest.json', 'app/index.html', 'app/LICENSE'];

/** 为 AI 编程工具安装 skills 的项目内目录：.agents/skills 覆盖 Codex、Pi、OpenCode、Cursor、Gemini CLI、Copilot 等，.claude/skills 给 Claude Code。 */
export const SKILL_TARGETS = ['.agents/skills', '.claude/skills'];

/** 递归复制（不保留源权限位，跳过符号链接）；skip(rel) 返回 true 的路径不复制。 */
export function copyTree(from, to, skip = () => false, base = from) {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const source = join(from, entry.name);
    if (skip(relative(base, source))) continue;
    const target = join(to, entry.name);
    if (entry.isDirectory()) copyTree(source, target, skip, base);
    else if (entry.isFile()) copyFileSync(source, target);
  }
}

/** appid：优先平台 appid；旧命名空间 app_key 仍可用（已有应用）。 */
/** appid 可以留空：留空时 npm run login 会在授权时自动新建应用。 */
export function validateOptionalAppId(value) {
  return value ? validateAppId(value) : null;
}

export function validateAppId(value) {
  if (!value) return '请提供 appid：在 zleapOS 云开发控制台「创建应用」后复制（形如 zl3f9a2c7e1b0d4a68）';
  if (APPID_PATTERN.test(value)) return null;
  if (value.length <= 64 && APP_KEY_PATTERN.test(value)) return null;
  return 'appid 格式不对：应是 zl 开头加 16 位小写十六进制（形如 zl3f9a2c7e1b0d4a68），在云开发控制台「创建应用」后复制';
}

export function validateAppKey(value) {
  if (!value) return '请提供 app_key，例如 com.yourteam.todo';
  if (value.length > 64) return 'app_key 最长 64 个字符';
  if (!APP_KEY_PATTERN.test(value)) {
    return 'app_key 必须是带发布者前缀的小写命名空间：至少一个点，每段小写字母开头，只含小写字母、数字、- 或 _（例如 com.yourteam.todo）';
  }
  return null;
}

export function validateName(value) {
  if (!value || !value.trim()) return '应用名称不能为空';
  if ([...value].length > 64) return '应用名称最多 64 个字符';
  return null;
}

/** 目录名 → npm 包名。 */
export function toPackageName(dir) {
  const name = basename(resolve(dir))
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[._-]+|[._-]+$/g, '');
  return name || 'zleap-app';
}

/** 目录名 → app_key 最后一段。 */
export function toAppKeySegment(dir) {
  const segment = basename(resolve(dir))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^[^a-z]+/, '')
    .replace(/-+$/, '');
  return segment || 'app';
}

/** 生成的项目用 Vite 7，要求的 Node.js 版本；与模板 package.json 的 engines 保持一致。 */
export const SUPPORTED_NODE = '^20.19.0 || >=22.12.0';

/** 当前 Node.js 能否构建生成的项目：能则返回 null，否则返回给人看的说明。 */
export function nodeVersionProblem(version = process.versions.node) {
  const [major, minor] = String(version).replace(/^v/, '').split('.').map(Number);
  if (major > 22 || (major === 22 && minor >= 12) || (major === 20 && minor >= 19)) return null;
  return `当前 Node.js ${version} 无法构建生成的项目（Vite 7 需要 Node.js 20.19+ 或 22.12+）。请先升级 Node.js，例如 nvm install 22，或到 https://nodejs.org 下载 LTS 版本。`;
}

export function parseArgs(argv) {
  const out = { install: true, skills: true, git: true, yes: false, help: false, version: false, mobile: false, template: 'react-ts' };
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const [flag, inline] = arg.startsWith('--') ? arg.split(/=(.*)/s) : [arg];
    const value = () => (inline !== undefined ? inline : argv[++i]);
    switch (flag) {
      case '--appid':
      case '--app-id':
      // --app-key 为旧参数名，等价于 --appid
      case '--app-key':
        out.appid = value();
        break;
      case '--name':
        out.name = value();
        break;
      case '--template':
      case '-t':
        out.template = value();
        break;
      case '--pm':
        out.pm = value();
        break;
      case '--target':
        out.target = value();
        break;
      case '--no-install':
        out.install = false;
        break;
      case '--no-skills':
        out.skills = false;
        break;
      case '--no-git':
        out.git = false;
        break;
      case '--mobile':
        out.mobile = true;
        break;
      case '--yes':
      case '-y':
        out.yes = true;
        break;
      case '--help':
      case '-h':
        out.help = true;
        break;
      case '--version':
      case '-v':
        out.version = true;
        break;
      default:
        if (arg.startsWith('-')) throw new Error(`未知参数：${arg}`);
        positional.push(arg);
    }
  }
  out.dir = positional[0];
  return out;
}

export function detectPackageManager(userAgent = process.env.npm_config_user_agent ?? '') {
  for (const pm of ['pnpm', 'yarn', 'bun']) if (userAgent.startsWith(`${pm}/`)) return pm;
  return 'npm';
}

/**
 * 包管理器专用配置，生成项目时写入（已存在则不覆盖），让项目装完依赖即可用：
 * - yarn 4 默认 Plug'n'Play，没有 node_modules/.bin：scripts/zleap.mjs 与 .mcp.json 里的 npx zleap-app 都找不到 CLI；
 * - pnpm 10 起默认拦截依赖的构建脚本，pnpm 12 的 install 因此以非 0 退出（Vite 依赖的 esbuild 需要 postinstall），
 *   新版用 allowBuilds，旧版（10/11）用 onlyBuiltDependencies，两个都写。
 * - yarn 4.10 起默认 npmMinimalAgeGate=1440：发布不满 24 小时的版本一律「quarantined」装不上，
 *   每次发布 @zleap-ai/* 后一天内新建的 yarn 项目都会安装失败（e11-1109a 实测 yarn 4.18.1）。
 *   只放行本项目自己的包，第三方依赖仍受年龄闸保护。
 * 全流程测试 e6-11091657-468 PKG-07。
 */
const YARNRC = 'nodeLinker: node-modules\nnpmPreapprovedPackages:\n  - "@zleap-ai/*"\n  - create-zleap-app\n';

export function packageManagerFiles(pm) {
  if (pm === 'yarn') return { '.yarnrc.yml': YARNRC };
  if (pm === 'pnpm') return { 'pnpm-workspace.yaml': 'allowBuilds:\n  esbuild: true\nonlyBuiltDependencies:\n  - esbuild\n' };
  return {};
}

/**
 * 「接下来」里运行项目脚本的命令。一律带 run：`pnpm deploy`、`pnpm login`、`yarn login` 是包管理器自己的内置命令
 * （工作区部署 / 登录 npm 仓库），不会执行项目里的 deploy、login 脚本。npm 需要 `--` 才把参数交给脚本，其余直接跟在后面。
 */
export function runScriptCommand(pm, script, args = '') {
  if (pm === 'npm') return `npm run ${script}${args ? ` -- ${args}` : ''}`;
  return `${pm} run ${script}${args ? ` ${args}` : ''}`;
}

export function isEmptyDir(dir) {
  if (!existsSync(dir)) return true;
  if (!statSync(dir).isDirectory()) return false;
  return readdirSync(dir).filter((name) => name !== '.git' && name !== '.DS_Store').length === 0;
}

const escapeHTML = (text) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** 复制模板并替换占位符。返回写入的文件数。 */
export function scaffold({ templateDir, targetDir, appid, appKey, name, packageName, cliPackage, cliVersion, sdkPackage, sdkVersion = cliVersion, year = new Date().getFullYear(), mobile = false }) {
  const skip = (rel) => /(^|[\\/])(node_modules|dist|out|\.zleap)([\\/]|$)/.test(rel);
  copyTree(templateDir, targetDir, skip);
  // 各模板共用的文件（部署脚本 scripts/zleap.mjs）只维护一份，放在 templates/_shared。
  const shared = join(dirname(templateDir), '_shared');
  if (existsSync(shared)) copyTree(shared, targetDir, skip);
  if (existsSync(join(targetDir, '_gitignore'))) renameSync(join(targetDir, '_gitignore'), join(targetDir, '.gitignore'));

  const replacements = {
    __APPID__: appid ?? appKey ?? '',
    __APP_NAME__: name,
    __PKG_NAME__: packageName,
    __CLI_PACKAGE__: cliPackage,
    __CLI_VERSION__: cliVersion,
    __SDK_PACKAGE__: sdkPackage,
    __SDK_VERSION__: sdkVersion,
    __YEAR__: String(year),
  };
  for (const rel of SUBSTITUTED) {
    const file = join(targetDir, rel);
    if (!existsSync(file)) continue;
    let text = readFileSync(file, 'utf8');
    for (const [key, value] of Object.entries(replacements)) {
      // JSON 文件里的值需要按 JSON 字符串转义（应用名可能包含引号）
      const safe = rel.endsWith('.json') ? JSON.stringify(value).slice(1, -1) : rel.endsWith('.html') ? escapeHTML(value) : value;
      text = text.split(key).join(safe);
    }
    writeFileSync(file, text);
  }
  const leftover = SUBSTITUTED.filter((rel) => existsSync(join(targetDir, rel)) && /__[A-Z_]+__/.test(readFileSync(join(targetDir, rel), 'utf8')));
  if (leftover.length) throw new Error(`模板占位符未替换完整：${leftover.join(', ')}`);
  if (mobile) applyMobile(targetDir);
}

const MOBILE_VIEWPORT = '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />';
const MOBILE_STYLE = `
/* 手机小程序：宿主握手后把安全区写到 documentElement（未握手时 0px，桌面端无变化）。
   底部操作区 / 列表留白直接用它，不要用 env(safe-area-inset-*)。 */
.zl-page { padding-bottom: calc(48px + var(--zl-safe-area-inset-bottom)); }
/* 手机上由宿主画导航栏（navigationStyle 缺省 default），桌面窗口用的自绘顶栏在窄屏隐藏。 */
@media (max-width: 560px) {
  .zl-titlebar { display: none; }
}
`;

/**
 * `--mobile`：为生成的项目开启手机小程序（manifest `runtime.ui.mobile.enabled`、viewport meta、
 * 底部安全区 CSS 变量示例、窄屏隐藏桌面自绘顶栏）。React 与 vanilla 两个模板都支持；重复调用结果一致。
 */
export function applyMobile(targetDir) {
  const manifestPath = ['manifest.json', 'app/manifest.json'].map((rel) => join(targetDir, rel)).find(existsSync);
  if (!manifestPath) throw new Error('找不到 manifest.json，无法开启手机小程序');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  manifest.runtime ??= {};
  manifest.runtime.ui ??= {};
  // 目前只支持仅 PC 或仅移动端二选一：--mobile 生成的是仅移动端应用。
  manifest.runtime.ui.platform = 'mobile';
  manifest.runtime.ui.mobile = { enabled: true };
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

  for (const rel of ['index.html', 'app/index.html']) {
    const file = join(targetDir, rel);
    if (!existsSync(file)) continue;
    const html = readFileSync(file, 'utf8').replace(/<meta name="viewport"[^>]*>/i, MOBILE_VIEWPORT);
    writeFileSync(file, html);
  }
  for (const rel of ['src/index.css', 'app/style.css']) {
    const file = join(targetDir, rel);
    if (!existsSync(file)) continue;
    let css = readFileSync(file, 'utf8');
    if (!css.includes('--zl-safe-area-inset-bottom')) {
      css = `${css.replace(/\s*$/, '\n')}${MOBILE_STYLE}`;
      writeFileSync(file, css);
    }
  }
  const readme = join(targetDir, 'README.md');
  if (existsSync(readme)) {
    const text = readFileSync(readme, 'utf8');
    if (!text.includes('## 手机小程序')) {
      const note = [
        '## 手机小程序（仅移动端）',
        '',
        '这个应用的 manifest 已开启 `runtime.ui.platform: "mobile"` 与 `runtime.ui.mobile.enabled`：目前只支持仅 PC 或仅移动端二选一，',
        '该应用只在 zleap-app（手机 App，同一个账号）「消息」页顶部下拉 →「常用的小程序 / 我的小程序」里直接打开（开发版本不用发布；',
        '面板目录缓存 60 秒，看不到就稍等再展开一次），PC 桌面/浏览器不展示、不打开，`npm run open` 也会提示去 zleap-app。',
        '安全区用 CSS 变量 `--zl-safe-area-inset-*`（不要用 `env()`），宿主 API 与 manifest 字段见项目里 skill `zleap-cloud-app` 的',
        '`references/miniprogram.md` 与 `references/mini-host-api.md`。',
        '',
      ].join('\n');
      writeFileSync(readme, `${text.replace(/\s*$/, '\n')}\n${note}`);
    }
  }
}

/** 把随包分发的 skills 复制到项目内各 AI 工具的 skills 目录。返回安装的 skill 名称。 */
export function installSkills({ skillsDir, targetDir }) {
  if (!existsSync(skillsDir)) return [];
  const names = readdirSync(skillsDir).filter((name) => existsSync(join(skillsDir, name, 'SKILL.md')));
  for (const target of SKILL_TARGETS) {
    for (const name of names) {
      copyTree(join(skillsDir, name), join(targetDir, target, name));
    }
  }
  return names;
}

/**
 * 给已有项目更新部署脚本 scripts/zleap.mjs（来自 templates/_shared）。脚本里没有占位符，直接覆盖；
 * 原文件不同时先备份为 scripts/zleap.mjs.bak。返回 'created' | 'updated' | 'unchanged'。
 * 版本号规则等改进只随新项目分发，已有项目原来只能手工复制（全流程测试 e11-11091657-998）。
 */
export function updateScripts({ sharedDir, targetDir }) {
  const from = join(sharedDir, 'scripts', 'zleap.mjs');
  const to = join(targetDir, 'scripts', 'zleap.mjs');
  const next = readFileSync(from, 'utf8');
  if (!existsSync(to)) {
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, next);
    return 'created';
  }
  const current = readFileSync(to, 'utf8');
  if (current === next) return 'unchanged';
  writeFileSync(`${to}.bak`, current);
  writeFileSync(to, next);
  return 'updated';
}
