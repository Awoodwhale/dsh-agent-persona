# 架构说明

本文面向维护者，说明 `dsh-agent-persona` 的前后端分层、数据模型、提示词组装与刷新机制、远程服务接口、界面槽位、目标与模型解析、版本历史以及文件写入守卫。

## 1. 两端分工与构建流程

| 运行端 | 源码 | 构建产物 | 运行位置 | 职责 |
|---|---|---|---|---|
| 宿主侧（host） | `src/index.ts` | `lib/index.js` + `lib/index.d.ts` | DSH Node 进程 | 读写人设与版本历史、规则匹配、注册 system-prompt 分段、桥接独占提示词预设、空闲维护刷新、写入守卫与 `agentPersona` 远程服务 |
| 客户端（client） | `src/client.ts` | `lib/client.js`（单文件 IIFE） | 浏览器（Web 应用） | 设置页、对话页「人设」标签、侧边栏卡片与插件详情页开关；挂载描述符后通过 `ctx.get('remote:agentPersona')` 调用宿主 |

```mermaid
flowchart LR
  EP["src/endpoints.ts"] --> GEN["scripts/generate-remote.mjs"]
  GEN --> REM["src/remote.ts"]
  GEN --> TYP["src/typert.ts"]
  IDX["src/index.ts"] --> TSC["tsc"]
  TSC --> LIBIDX["lib/index.js + .d.ts"]
  CLI["src/client.ts"] --> ESB["esbuild --bundle"]
  REM --> ESB
  ESB --> LIBCLI["lib/client.js"]
```

- `src/endpoints.ts` 是远程接口的唯一定义来源，集中声明包名 `dsh-agent-persona`、服务名 `agentPersona`、通道 `/agent-persona` 以及 16 个方法名。
- `src/remote.ts` 与 `src/typert.ts` 为自动生成文件，禁止手动修改。修改 `src/endpoints.ts` 后执行 `npm run generate:remote`，`npm test` 的最后一步会重新生成并逐字节比对。
- 宿主侧为标准 Cordis 插件（导出 `name`、`Config`、`inject`、`apply`），`inject` 声明依赖 `['systemPrompt', 'tools', 'agents', 'sessions']`，使用 Node 内置模块、`@deepseek-ai/schemastery` 与 `./endpoints.js`。
- 客户端为 `window.__ModuleLoader__.load({ id, factory })` 模块，运行时从宿主获取 `react` 与 `@deepseek-ai/dsh-client-ui-primitives`；`esbuild` 会将生成的描述符清单内联打包为单文件 `lib/client.js`。
- 挂载配置通过 `package.json` 的 `dsh.bundle.patch` 指向 `cordis.patch.yml`：

```yaml
- insert:
    - id: agent-persona
      name: dsh-agent-persona
```

同一条 loader 记录同时作为浏览器侧挂载依据，宿主的 client-modules 依据 `package.json` 中的 `dsh.client` 与 `exports["./client"]` 向浏览器提供 `lib/client.js`。

## 2. 数据模型与目录布局

默认存储位于 `$DSH_HOME/dsh-agent-persona/`（可通过配置项 `storePath` 覆盖主文件路径）：

- `personas.json`：人设与界面选项主文件，文件权限 `0600`，原子替换写入。
- `personas.history.json`：按人设保存的链式 diff 版本历史，开启 `history` 开关后按需生成，文件权限 `0600`。
- `state.json`：加载心跳文件，每次插件加载时重写，记录 `loadedModule`、`loadedAt`、`pluginVersion`、`installOrigin`、`storePath` 与人设条目数。

`personas.json` 结构示例：

```jsonc
{
  "version": 1,
  "personas": [
    {
      "id": "psn_ab12cd34",
      "name": "前端项目助手",
      "enabled": true,
      "fallback": false,
      "mode": "append",
      "text": "Markdown 格式人设正文",
      "targets": [
        { "kind": "workspace", "match": "exact", "value": "/Users/you/code/my-project" },
        { "kind": "sessionId", "match": "prefix", "value": "im-bot-" }
      ]
    }
  ],
  "prefs": {
    "autosave": false,
    "showTab": true,
    "showSidebar": true,
    "showSettings": true,
    "guard": true,
    "history": false
  }
}
```

字段与规则说明：

- `personas` 数组顺序决定同具体度规则的先后优先级（`movePersona` 与 `reorderPersona` 直接调整数组顺序）。
- `targets[].kind` 支持 `workspace`（匹配工作区目录）与 `sessionId`（匹配会话 ID）。
- `targets[].match` 支持 `exact`、`prefix`、`contains`、`regex`：
  - 当 `kind` 为 `workspace` 时，`exact` 与 `prefix` 均会展开 `~/` 并调用 `path.resolve()` 归一化路径；`prefix` 按目录分隔符边界判断，避免 `/home/me/dsh` 误匹配 `/home/me/dsh-agent`；Windows 平台比较路径时忽略大小写。
  - `contains`、`regex` 以及 `sessionId` 的 `exact` / `prefix` 均按原样字符串比较；正则表达式长度上限 500 字符，编译缓存上限 64 条。
  - 目标值为空、正则语法非法或当前会话缺少对应字段时，直接判定为不命中且不抛出异常。
- `targets` 为空数组的人设处于草稿状态，不参与匹配，仅当 `fallback` 为 `true` 时作为兜底默认人设生效。
- `prefs` 在读取时自动补齐缺失默认值并忽略未知字段。

## 3. 提示词组装、独占预设桥接与自动刷新

```mermaid
flowchart TD
  REQ["模型请求或维护刷新"] --> ASM["dsh-system-prompt 组装 system prompt"]
  ASM --> S1["section -1000: harness identity"]
  ASM --> S2["section 0: deployment:persona-prefix"]
  ASM --> S3["section 1: agent-persona（本插件）"]
  ASM --> S4["section 500+: 工具引导及其他分段"]
  ASM --> S5["section 10200: deployment:persona-suffix"]
  S3 --> EVAL["按 mtimeNs:size 缓存读取存储并执行 resolvePersona"]
  EVAL --> SAN["消毒未注册模板变量，仅保留 model 与 cwd"]
  SAN --> MODE{"注入模式"}
  MODE -->|append| KEEP["保留宿主身份句，追加人设正文"]
  MODE -->|replace| DROP["移除宿主身份句与部署默认前缀（保护预设专属前缀）"]
```

解析优先级（`resolvePersona`）：

1. 跳过 `enabled === false` 与 `targets.length === 0` 的条目。
2. 对命中的每条规则通过 `targetSpecificity` 计算具体度得分：`kind` 分值中 `sessionId` 为 3、`workspace` 为 1；`match` 分值中 `exact` 为 2、`prefix` 为 1、`contains` 与 `regex` 为 0；最终得分为 `kind * 2 + match`（区间 8 至 2）。每条人设取自身命中规则的最高分参与竞争。
3. 得分更高的人设胜出；得分相同时取 `personas` 数组中靠前的条目。
4. 若所有范围规则均未命中，则选用启用且 `fallback === true` 的默认人设；若不存在则不注入任何内容。
5. 若胜出人设的正文去除空白后为空，视为显式不注入人设，保持空白结果。

系统提示词位置与变量处理：

- `AGENTS.md` 由 `dsh-agent-instructions` 作为 `user` 角色消息注入，本插件将人设注册为 `system prompt` 的独立分段 `agent-persona`（order 为 `DEPLOYMENT_PERSONA_PREFIX + 1`），因此具有更高指令优先级。
- `replace` 模式下，插件通过 `deploymentPrefix()` 读取部署默认前缀，兼容字符串配置、DSH `0.4.0` 的 `Volatile<string>`（`.get()`）以及 `systemPrompt.layers.global.sections` 中的定义；仅当分段原文与部署默认前缀一致时才移除，从而避免覆盖其他预设自行声明的身份提示。
- 正文中的 `{{model}}` 与 `{{cwd}}` 在渲染阶段由宿主变量表替换；其余未注册的 `{{...}}` 由 `sanitizePersona` 去除花括号，防止严格模板插值导致组装失败。

### 3.1 独占提示词预设（`complete: true`）桥接

部分 Agent 预设（如聊天模式）会在其人设分段上声明 `complete: true`，宿主在组装尾声会用该分段重建最终写入会话的 `system/message`，从而丢弃其他分段。

本插件在 `apply()` 中通过 `bridgeCompleteSections(ctx.systemPrompt, ...)` 包装 `systemPrompt.section()`：每当宿主或预设注册带有 `complete: true` 的分段时，在其文本提供者内部同步折入当前会话命中且非空的人设正文（`append` 接在预设原文之后，`replace` 整段替换），保证界面展示、会话 `system/message` 与模型请求三处一致。

边界处理：

- 包装通过 `ctx.effect` 持有，插件卸载时恢复原方法；若其他插件再次包装导致无法直接摘除，内部 `active` 标记会在卸载后立即停止注入并原样透传。
- 若宿主服务对象处于只读或冻结状态导致无法包装，插件仅记录告警并跳过该项桥接，其余功能保持正常。

### 3.2 保存人设后自动刷新活动会话

保存人设不会触发新一轮模型对话，因此统一持久化入口 `commit(next)` 写入成功后，会扫描本进程已经组装过提示词的活动会话；若新匹配结果的人设 ID、正文或 `append`/`replace` 模式发生变化，则按同一会话串行排队刷新：

1. 通过 `ctx.get('agents')?.get(sessionId)` 获取活动 Agent，先等待 `whenIdle()` 再重新确认实例状态，避免仅凭 `status` 误判维护窗口。
2. 通过 `runMaintenance()` 获取互斥维护权，核验内部维护状态与 session turn boundary 一致，使用当前 Agent 作用域重新组装并渲染 system prompt。
3. 在 DSH `0.3.0` 与 `0.4.0` 中直接读取 `assemble().systemUpdates()` 获取增量；在 `0.2.x` 中回退至旧版 `systemPrompt.project()`。存在变化时写入完整的 `turn/start -> step/start -> system/message -> step/end -> turn/end` 维护轮次（满足 Session format v4 日志校验），同步推进 `lastTurn`，确保后续对话轮次编号连续。
4. 等待 `sessions.flush(session)` 确认持久化完成。整个刷新过程不写入 `user/message`，也不调用模型接口。

兼容边界：没有活动 Agent 的历史会话，以及本进程尚未组装过提示词的会话不会被主动改写；外部直接修改磁盘文件会在下一次组装时通过文件时间戳自动读取，不会自行触发维护轮次。宿主大版本升级后仍需验证保存刷新、日志恢复与后续对话连续性。

## 4. 远程服务接口

宿主侧 `WorkspacePersonaService` 继承 `TypertRemoteService`，构造时调用 `super(ctx, 'agentPersona')`，保持 DSH `0.3+` Gateway 要求的 `typertRemote` 绑定。客户端通过 `ctx.remote.$mount(RPC_REMOTE)` 挂载后，优先读取 `ctx.get('remote:agentPersona')`（兼容旧键名 `remote.agentPersona`）。

全部 16 个方法定义如下（来自 `src/endpoints.ts`）：

| 方法名 | 入参 | 返回内容与用途 |
|---|---|---|
| `listPersonas` | 无 | 完整视图：含 `storePath`、`sectionName`、`sectionOrder`、`allowedVariables`、`targetKinds`、`targetMatches`、`tuneModes`、`counts`、`prefs`、`pluginVersion`、`installOrigin`、`storeHealth` 与 `personas[]` |
| `savePersona` | `{ id?, name, enabled, fallback?, mode?, text, targets }` | 完整视图；无 `id` 时新建并追加到末尾，有 `id` 时按字段局部更新，冲突精确位置自动转移并回报来源 |
| `deletePersona` | `{ id }` | 完整视图；同步清除该人设对应的版本历史 |
| `movePersona` | `{ id, delta: -1 \| 1 }` | 完整视图；上下调整人设顺序 |
| `reorderPersona` | `{ id, toIndex }` | 完整视图；拖拽排序到指定索引 |
| `duplicatePersona` | `{ id }` | 完整视图；复制正文、规则与注入模式，副本默认停用 |
| `listTargets` | 无 | 下拉选择器数据：`{ workspaces, sessions, hidden }`（按时间倒序，最多 200 条） |
| `sessionHistory` | `{ id, offset?, events?, maxChars?, tail?, keep? }` | 会话只读记录弹窗的分窗消息数据 |
| `sessionPrompt` | `{ id }` | 当前会话命中的人设、规则、最新记录的 system prompt 与同步状态 `promptSync` |
| `tunePersona` | `{ mode, instruction, text, provider?, model? }` | AI 改写建议结果 `{ text, mode, provider, model, source }` |
| `listModels` | 无 | 可选模型列表 `{ models[], hostDefault, configured }` |
| `savePrefs` | `{ autosave?, showTab?, showSidebar?, showSettings?, guard?, history? }` | 完整视图；部分合并开关配置并立即写入磁盘 |
| `listVersions` | `{ id }` | 指定人设的版本历史目录列表（含时间、增删行数、首个改动行与内容哈希） |
| `versionDiff` | `{ id, index }` | 指定版本相对上一版本的逐行 diff 数据 |
| `restoreVersion` | `{ id, index }` | 恢复正文至指定版本并追加一条恢复历史记录，返回最新视图 |
| `deleteVersion` | `{ id, index }` | 删除指定历史记录并重算后续链式 diff，返回更新后的版本列表 |

接口约定：

- 所有入参与结果 codec 均满足 `mode: 'strict'` 并实现 `create()` / `decode()` / `encode()` / `schema.parse()`。
- 宿主方法内部统一捕获异常并以 `{ error: string }` 返回可读错误信息，避免浏览器端仅看到通用的 `gateway/internal`。

## 5. 界面槽位与多语言元信息

| 槽位或入口 | 界面位置 | 说明 |
|---|---|---|
| `settings.section`（order 22） | 设置 → Agent 人设 | 完整管理页：6 个界面与功能开关、搜索与排序列表、范围选择器、Markdown 编辑与预览、AI 调优、导入导出、版本历史、项目链接与当前运行版本 |
| `conversation.view`（order 30） | 对话页顶部「人设」标签 | 「人设 / 提示词 / 管理」三面板；监听会话运行状态，回合结束后自动刷新「提示词」而不覆盖正在编辑的草稿 |
| `betterSidebar.registerTab` | `dsh-better-sidebar` 右侧栏 | 通过 `ctx.get('betterSidebar')` 与 `ctx.inject(['betterSidebar'], ...)` 动态注册，未安装侧边栏插件时不注册且自动隐藏对应开关 |
| `plugins.bundle.config`（key `dsh-agent-persona`） | 插件 → 本插件详情页 | 展示「界面与功能」6 个开关，与设置页共用 `persistPrefs` / `savePrefs`；隐藏设置入口后可通过此页重新开启 |

所有视图入口均支持运行时即时挂载与注销，本插件不向 `settings.general.item` 注册任何条目。包根目录 `icon.svg` 提供插件图标，`locale/zh.json` 与 `locale/en.json` 提供中英文标题与描述。

## 6. 开关存储与本地镜像

6 个选项（`autosave`、`showTab`、`showSidebar`、`showSettings`、`guard`、`history`）统一保存在 `personas.json` 的 `prefs` 字段中，由宿主文件作为唯一真相来源。浏览器侧 `localStorage`（键 `dsh-agent-persona.prefs`）仅作为初始化阶段的同步镜像，用于在首批远程调用返回前决定是否注册界面槽位，每次获取最新视图都会同步覆盖镜像。

## 7. 目标收集与模型解析

### 7.1 工作区与会话候选（`collectTargets`）

- 工作区列表兼容 DSH 0.2/0.3 的 `workspace.path` 与 DSH `0.4.0` 的多目录环境模型（`workspace.defaultEnvironmentId`、`workspaceRegistry.environments.mainDirectory()` 与 `environments.get().resources`）；主目录与附加目录均会呈现，多个工作区共用同一主目录时自动去重并合并会话计数。
- 会话列表通过 `sessionPersistence.list()` 读取，自动过滤空白会话、子代理会话与归档会话；标题读取同时兼容 `sessionTitle.get(session)` 返回的 `SessionTitleSnapshot` 对象与字符串，投影缓存同时兼容 `title` 与 `titleSnapshot`。

### 7.2 AI 调优模型解析（`listModels` 与 `pickModel`）

模型选择按以下顺序解析，不在代码中预设厂商模型：

1. 客户端界面显式选定的 `provider` 与 `model`。
2. 插件配置项 `config.tuneProvider` 与 `config.tuneModel`（通过 Schemastery 校验）。
3. 宿主服务 `agentDefaultModel.currentSelection()`（DSH 当前默认模型）。

`listModels` 在存在旧版 `modelCatalog` 时优先读取，在 DSH `0.4.0` 等无 `modelCatalog` 环境下通过 `ctx.llm.listProviders()` 与 `ctx.llm.listModels(providerId)` 枚举可用模型。

## 8. 版本历史存储（`personas.history.json`）

开启 `history` 开关后，每次保存正文都会调用 `recordVersion` 记录版本：

- 仅正文变化产生版本，修改名称、启用状态或适用范围不产生记录。
- 采用链式 diff 存储：首条保存基准文本，后续每条仅保存相对上一版本的变更行与等行计数；超过 `MAX_VERSIONS`（200 条）时将最旧记录折叠进基准文本。
- 每条记录计算正文 sha256 前 16 位作为摘要，若新正文与已有版本完全一致则自动去重。
- 删除中间版本时重算后续版本相对新前驱的 diff，保证整条历史链可重放；删除人设时一并清理其历史。
- 历史文件损坏时先备份为 `.bak-<时间戳>`，再以当前正文作为新基准自愈，避免阻塞正常保存。

## 9. 存储安全与文件写入守卫

- 主存储写入采用 `<file>.tmp-<pid>` 写后 `rename` 的原子替换并设为 `0600` 权限，读取按 `mtimeNs:size` 缓存，外部改动在下一次组装时自动生效。
- 区分「首次运行文件不存在」与「文件存在但无法解析」：后者进入 `reset` 健康态并在首次写入前先备份原文件至 `<file>.bak-<本地时间戳>`，备份失败时中止写入。
- 宿主在 `apply()` 中通过 `ctx.effect` 注册全局单调 `ctx.tools.guard`（受 `prefs.guard` 实时控制，默认开启），由 `personaStoreGuardReason` 按写入能力判定：
  - 受保护目标包括 `personas.json`、`personas.history.json` 以及二者的 `.bak-*` / `.tmp-*` 副本。
  - 同时检查工具参数路径（含 `~/` 与相对路径解析）、shell 命令中的重定向目标与写入型命令（放行只读命令与重定向到无关路径的命令，如 `2>/dev/null`），以及 `apply_patch` 补丁正文里的目标文件路径。
  - 该守卫属于行为约束，在本地完全开放权限环境下仍可能通过动态拼接路径、变量展开或修改插件代码绕过；更高强度的文件防改需在操作系统层面配合权限或沙箱控制。
