# 开发指南

本文面向插件开发者，介绍仓库目录、构建与测试命令、本地开发接线、DSH 模块重载机制与调试排查方式。

## 仓库目录结构

| 路径 | 说明 |
|---|---|
| `src/index.ts` | 宿主侧 Cordis 插件源码 |
| `src/client.ts` | 浏览器侧客户端源码（由 esbuild 打包为单文件 IIFE） |
| `src/endpoints.ts` | 远程接口的唯一定义来源（包名、服务名、通道与 16 个方法名） |
| `src/remote.ts` | 自动生成的客户端 `$mount` 描述符清单，禁止手改 |
| `src/typert.ts` | 自动生成的 host 侧清单对象，禁止手改 |
| `lib/` | `npm run build` 产出的构建目录，不提交到 Git |
| `locale/` | 插件元信息多语言文件（`zh.json`、`en.json`） |
| `icon.svg` | 插件列表与详情页展示图标 |
| `screenshots.json` | 插件市场截图索引 |
| `scripts/generate-remote.mjs` | 根据 `src/endpoints.ts` 生成 `src/remote.ts` 与 `src/typert.ts` |
| `scripts/install.sh` / `scripts/install.ps1` | Unix 与 Windows 平台的 profile 安装与升级脚本 |
| `test/personas.test.mjs` | 宿主侧测试套件（纯函数、存储守卫、版本历史、刷新与宿主上下文集成） |
| `test/client-helpers.test.mjs` | 客户端源码审计与结构约束测试 |
| `docs/` | 架构文档、开发文档以及界面演示图片 |
| `cordis.patch.yml` | 声明式 bundle 补丁，向 profile 插入 loader 行 |
| `tsconfig.json` / `tsconfig.client.json` | 宿主构建配置与客户端类型检查配置 |

## 构建与测试命令

```bash
npm install
npm run build             # generate:remote -> tsc -> esbuild（产出 lib/）
npm run typecheck         # 校验 tsconfig.json 与 tsconfig.client.json
npm test                  # 运行宿主测试（当前 481 项断言）、客户端审计（当前 205 项断言）与生成产物一致校验
npm run generate:remote   # 仅重新生成 src/remote.ts 与 src/typert.ts
```

修改 `src/endpoints.ts` 后必须运行 `npm run generate:remote`；`npm test` 与 CI 均会执行 `scripts/generate-remote.mjs --check` 与 `git diff --exit-code`，确保生成产物与源码完全一致。

## 本地开发接线

通过 `dsh plugin add` 安装时，包内的 `dsh.bundle.patch` 会在启动时由 profile 一次性加载。若希望在本地频繁修改补丁配置而不重启进程，可在目标 profile 的用户补丁层直接指向构建产物：

```yaml
# ~/.dsh/profiles/web/cordis.patch.yml
- insert:
    - id: agent-persona
      name: './dsh-agent-persona/lib/index.js'
```

> [!WARNING]
> 同一个 profile 中不要同时启用手写 `insert` 行与包内 `dsh.bundle.patch`，否则会出现 `duplicate loader entry id "agent-persona" (2 rows)` 导致组合启动失败。使用本地路径开发接线时，确保该 profile 未从 `dsh.profile.bundles` 重复引入本包。

## 模块重载行为

| 改动内容 | 生效方式 |
|---|---|
| profile 的 `cordis.patch.yml` 内容 | `patchReload: live` 立即重新组合 |
| `src/**` 源码 | 需先执行 `npm run build` 更新 `lib/` |
| `lib/index.js`（宿主产物）内容 | Node ESM 按模块 URL 缓存，需重启 `dsh web` 才会重新加载 |
| 宿主切换新文件名并更新 patch 指向 | 新 URL 会触发重新导入 |
| `lib/client.js`（客户端产物）内容 | 客户端产物会重算，刷新浏览器页面即可生效 |
| `exports['./client']` 指向新路径 | client-modules 按已解析产物路径计算校验戳，需重启 `dsh web` |
| `package.json` 的 `dsh.bundle.patch` 或 `bundles` | 需重启 `dsh web` |

当 DSH 由 systemd 等进程管理器托管时，请使用 `sudo systemctl restart <服务名>` 重启，避免手工终止后丢失原有启动参数。

确认当前生效模块路径可查看加载心跳文件 `$DSH_HOME/dsh-agent-persona/state.json`，其中的 `loadedModule`、`loadedAt`、`pluginVersion` 与 `installOrigin` 会明确标识本次加载来自本地源码还是 npm 安装包。

## 组合自检与调试排查

### 组合自检（不启动服务）

```bash
dsh --profile web --dump-config | grep -c 'id: agent-persona'
```

正常应返回 `1`。`--dump-config` 仅输出组合后的配置树，不做重复 ID 拦截，排查冲突时需结合各已安装包的 `cordis.patch.yml` 与用户层补丁一起核对。

### 宿主与浏览器调试

1. 宿主日志：通过宿主 logger 输出，前缀为 `[agent-persona]`。加载成功会记录 `agent-persona` 分段注册与远程服务注册信息。
2. 客户端异常保护：DSH 槽位内的组件抛出未捕获异常会被错误边界退位为 `data-slot-error`，因此主要渲染路径均包有异常捕获与可读提示。
3. 远程调用排查：在浏览器控制台可通过 `ctx.get('remote:agentPersona').listPersonas()` 直接调用验证。若返回 `{ ok: false, error: { code: 'gateway/internal' } }`，表示宿主方法抛出了未捕获异常，需结合宿主日志定位。
4. 描述符校验：`src/remote.ts` 中的 `service` 与 `namespace` 必须与宿主注册名 `agentPersona` 一致，入参 codec 必须采用 `mode: 'strict'`，否则远程调用会持续挂起且不报显式错误。`test/client-helpers.test.mjs` 对此提供自动化断言保障。

## 提交与发布前检查

```bash
npm run build && npm run typecheck && npm test
git status --porcelain
```

1. 新增或调整远程方法、界面开关、配置项或兼容版本后，同步更新 `README.md`、`README_EN.md` 与 `docs/architecture.md`。
2. 正式发版流程：更新 `package.json` 版本号与 `package-lock.json`、补充 `CHANGELOG.md`、推送提交与 `vX.Y.Z` 标签并创建 GitHub Release，由 `.github/workflows/release.yml` 通过 npm Trusted Publishing（OIDC）自动验证并发布。
