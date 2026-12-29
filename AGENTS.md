# dsh-agent-persona 开发指南

本仓库是 DeepSeek Harness（DSH）插件 `dsh-agent-persona` 的源码工程，用于按工作区路径或会话 ID 分发系统提示词人设，并提供 Web 设置页、对话页标签、侧边栏卡片与插件详情页配置。

## 目录结构

- `src/index.ts`：宿主侧 Cordis 插件，负责存储读写、规则匹配、system-prompt 注入、`complete: true` 预设桥接、空闲维护刷新、模型列表读取、文件写入守卫以及 `agentPersona` 远程服务。
- `src/client.ts`：浏览器侧客户端源码，经 esbuild 打包为单文件 IIFE `lib/client.js`。
- `src/endpoints.ts`：远程调用端点的唯一定义来源（包含包名、服务名 `agentPersona`、通道 `/agent-persona` 与 16 个方法名）。
- `src/remote.ts` 与 `src/typert.ts`：由 `scripts/generate-remote.mjs` 自动生成的描述符与清单，禁止手动编辑。
- `lib/`：构建产物目录，由 `npm run build` 生成，不纳入 Git 版本控制。
- `locale/`：插件列表与详情页使用的中英文元信息（`zh.json`、`en.json`）。
- `test/`：宿主测试（`personas.test.mjs`）与客户端源码审计测试（`client-helpers.test.mjs`）。
- `docs/`：架构说明（`docs/architecture.md`）、开发指南（`docs/development.md`）以及界面与展示图片（`docs/images/`）。

## 常用命令

```bash
npm install
npm run build             # 生成远程产物 -> 编译宿主 -> 打包客户端
npm run typecheck         # 校验 tsconfig.json 与 tsconfig.client.json
npm test                  # 运行宿主测试、客户端源码审计与生成产物一致校验
npm run generate:remote   # 仅重新生成 src/remote.ts 与 src/typert.ts
```

## 开发约束

1. 增删或修改远程方法时只修改 `src/endpoints.ts`，完成后运行 `npm run generate:remote`，禁止手动修改 `src/remote.ts` 与 `src/typert.ts`。
2. 宿主远程服务名与命名空间固定为 `agentPersona`，客户端通过 `ctx.get('remote:agentPersona')` 读取（兼容旧键名 `remote.agentPersona`）。
3. 宿主代码变更并构建后需重启 `dsh web` 才会重新加载 ESM 模块；客户端代码构建后刷新浏览器页面即可生效。
4. 提交前必须通过 `npm run build && npm run typecheck && npm test`，提交信息遵循 Conventional Commits 规范。
