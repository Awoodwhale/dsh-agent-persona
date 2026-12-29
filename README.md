<p align="center">
  <img src="docs/images/showcase/banner.png" alt="dsh-agent-persona：按工作区与会话分发系统提示词人设" width="100%" />
</p>

<div align="center">

# dsh-agent-persona

**为 DeepSeek Harness（DSH）的不同工作区与会话分发专属系统提示词人设**

[English](./README_EN.md) · [更新日志](./CHANGELOG.md) · [架构说明](./docs/architecture.md) · [开发指南](./docs/development.md) · [配套插件](#配套插件推荐)

[![npm version](https://img.shields.io/npm/v/dsh-agent-persona?color=2563eb&label=npm)](https://www.npmjs.com/package/dsh-agent-persona)
[![CI](https://github.com/Awoodwhale/dsh-agent-persona/actions/workflows/ci.yml/badge.svg)](https://github.com/Awoodwhale/dsh-agent-persona/actions/workflows/ci.yml)
[![DSH](https://img.shields.io/badge/DSH-0.2%20~%200.4-0ea5e9)](./package.json)
[![Node.js](https://img.shields.io/badge/Node.js-22.19%2B%20%7C%2024%2B-43853d)](./package.json)
[![License](https://img.shields.io/badge/License-Apache--2.0-blue)](./LICENSE)

<p align="center">
  <a href="#核心能力">核心能力</a> ·
  <a href="#工作原理">工作原理</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#界面与功能演示">界面与功能演示</a> ·
  <a href="#配置与数据安全">配置与数据安全</a> ·
  <a href="#配套插件推荐">配套插件推荐</a>
</p>

</div>

> [!TIP]
> 专注 **AI 身份与系统提示词人设管理**；如果您还需要按全局、项目与会话三层管理本机 Skill 目录和 MCP 服务器，推荐搭配使用姐妹插件 [dsh-skill-mcp-manager](https://github.com/Awoodwhale/dsh-skill-mcp-manager)。

## 为什么需要 dsh-agent-persona

同一个 DSH 实例里常常同时推进多类工作：写前端代码时希望模型直接给改动少寒暄，写文档时希望先梳理结构，处理线上排查时希望执行改动前先确认。将这些行为规范全部写进 `AGENTS.md` 存在明显局限：`AGENTS.md` 经由 user 角色消息注入，指令权重低于系统提示词。

`dsh-agent-persona` 将您定义的人设直接注册为 **system prompt 的独立分段**（分段名 `agent-persona`，紧跟宿主身份行之后），按工作区目录或会话 ID 自动分发：

1. 指令层级更高：作为 system prompt 分段参与每次组装，支持 `append` 追加与 `replace` 替换两种模式。
2. 全面适配 DSH 0.4.0：原生支持多目录工作区环境模型、`Volatile` 配置与 `complete: true` 独占提示词预设（如聊天模式）。
3. 改完即时生效：保存后，本进程已组装过提示词的活动会话会在空闲时通过维护轮次自动刷新真实 system prompt，无需发送新消息，也不触发模型调用。

## 核心能力

<p align="center">
  <img src="docs/images/showcase/features.png" alt="dsh-agent-persona 核心能力全景" width="100%" />
</p>

| 能力维度 | 说明 |
|---|---|
| **多维度范围分发** | 支持按工作区目录（兼容 DSH 0.4.0 主目录与附加目录）或指定会话 ID 绑定规则，提供完全一致、前缀、包含、正则四种匹配方式以及全局兜底默认人设 |
| **双注入模式与独占预设兼容** | 支持 `append`（保留宿主身份句后追加）与 `replace`（移除宿主身份句与部署默认前缀），并桥接 `complete: true` 独占提示词预设 |
| **多入口实时联动** | 提供设置页、对话页顶部「人设」标签、`dsh-better-sidebar` 右侧栏卡片与插件详情页 4 个入口，6 项界面选项在任意入口切换后即时同步 |
| **AI 辅助调优与 Markdown 预览** | 内置润色、扩写、精简、起草四种调优模式，默认使用 DSH 当前配置的模型并兼容 `ctx.llm` 模型枚举；AI 仅生成建议稿，确认采用并保存后才写入磁盘 |
| **链式版本历史（可选）** | 开启后自动按人设记录逐行 diff，支持内容哈希（sha256 前 16 位）去重、任意版本恢复、删除节点自动重算链式 diff 与损坏自愈 |
| **导入导出与写入守卫** | 支持 JSON 导出与实时解析预览导入（导入条目一律新建并默认停用）；内置 `tools.guard` 拦截模型工具改写人设与历史文件 |

## 工作原理

<p align="center">
  <img src="docs/images/showcase/workflow.png" alt="人设匹配与系统提示词注入流程" width="100%" />
</p>

### 匹配优先级规则

每次组装 system prompt 时，按以下顺序裁定唯一生效的人设：

1. 跳过已停用以及未配置任何适用范围的条目（未配范围的人设视为草稿态，仅开启「默认人设」时作为兜底参与）。
2. 对命中规则按具体度打分：`sessionId` 权值 3、`workspace` 权值 1；匹配方式中 `exact` 为 2、`prefix` 为 1、`contains` 与 `regex` 为 0；按 `kind * 2 + match` 计算得分（从 8 分到 2 分），每条人设取自身命中的最高分参与竞争。
3. 得分最高者胜出；得分相同时按人设列表从上到下的顺序取靠前条目。
4. 若所有范围规则均未命中且存在启用的「默认人设」，则启用该兜底人设；否则不注入任何内容。
5. 若中选人设的正文去除空白后为空，表示该位置显式不注入人设。

> [!NOTE]
> 对于工作区路径规则，`exact` 与 `prefix` 均会自动展开 `~/` 并归一化路径，`prefix` 按目录分隔符边界判断（例如 `/work/app` 不会误匹配 `/work/app-v2`），Windows 下忽略路径大小写；`contains`、`regex` 以及会话 ID 的所有规则按原样字符串比较。正文支持 `{{model}}` 与 `{{cwd}}` 变量，其余未注册的 `{{...}}` 会在注入前自动消毒以防组装报错。

### 注入模式与独占预设

| 注入方式 | 生效结果 |
|---|---|
| **追加（`append`，默认）** | 保留 DSH 宿主身份句，在其后附加当前人设正文 |
| **替换（`replace`）** | 移除 DSH 宿主身份句与部署默认前缀，仅保留当前人设（自动保护其他预设在自身作用域声明的身份提示） |

当会话使用声明了 `complete: true` 的独占提示词预设（如聊天模式）时，插件会在预设分段注册阶段将其与命中人设直接合并（追加接在原文后，替换则整段替换），确保界面预览、会话记录 `system/message` 与模型请求三处一致。更多内部实现见 [docs/architecture.md](./docs/architecture.md)。

## 快速开始

### 环境要求

- Node.js `^22.19.0 || >=24.0.0`
- DeepSeek Harness（DSH）`>=0.2.0-rc.2 <0.5.0-0`（当前 `0.4.0` 已在 DSH `0.4.0-rc.1` 上验证通过）

### 安装、升级与卸载

```bash
# 安装到 web profile（建议显式指定确切版本号）
dsh plugin --profile web add dsh-agent-persona@0.4.0

# 升级到指定版本
dsh plugin --profile web add dsh-agent-persona@<版本号>

# 卸载（已保存的人设文件与版本历史会保留在原处）
dsh plugin --profile web remove dsh-agent-persona
```

> [!IMPORTANT]
> 命令行安装时请显式传入具体版本号（例如 `@0.4.0`）。当 profile 启用了 pnpm 的 `minimumReleaseAge` 策略时，传入 `@latest` 可能跳过刚发布的新版本并装回旧版。如需确认最新版本可执行 `npm view dsh-agent-persona@latest version`，或直接运行仓库自带的安装脚本自动解析最新版本：
> - macOS / Linux：`bash scripts/install.sh`（支持自定义 profile：`bash scripts/install.sh <profile>`，本地源码开发：`bash scripts/install.sh web .`）
> - Windows：`pwsh -File scripts/install.ps1`

新安装后运行中的宿主会自动挂载；升级后若设置页标题旁的版本号未变化，可在 **插件 → dsh-agent-persona** 切换一次启用开关，或重启一次 `dsh web`（由 systemd 托管时请使用 `sudo systemctl restart <服务名>`）。确认加载状态可查看心跳文件：

```bash
cat ~/.dsh/dsh-agent-persona/state.json
```

## 界面与功能演示

### 界面入口一览

| 入口 | 位置 | 主要用途 |
|---|---|---|
| **设置页** | 设置 → Agent 人设 | 完整人设管理：新建、编辑、拖拽排序、复制、删除、Markdown 预览、AI 调优、导入导出与版本历史 |
| **对话页标签** | 对话页顶部 **人设** 标签 | 查看当前会话命中的人设、规则依据与真实发送的 system prompt，支持就地管理与只读会话记录弹窗 |
| **右侧栏卡片** | `dsh-better-sidebar` 右侧栏 | 在右侧栏常驻同一套人设与提示词视图（安装该侧边栏插件后自动出现对应开关） |
| **插件详情页** | 插件 → `dsh-agent-persona` | 展示图标、版本与 6 项「界面与功能」开关；隐藏设置左栏入口后可由此重新开启 |

### 创建人设与配置范围

打开 **设置 → Agent 人设**，点击 **新建人设**，在适用范围中直接从下拉框选择 DSH 现有的工作区目录（包含 DSH 0.4.0 多目录工作区的主目录与附加目录）或具体会话（按时间倒序显示标题与相对时间），也可以选择 **自己输入…** 配置前缀、包含或正则规则。新建人设默认停用；同一精确位置仅归属一条人设，重新指派时会自动从原人设转出并在提示中说明。

![新建人设并添加适用范围](docs/images/settings-list.gif)

### 展开编辑、AI 调优与导入导出

展开卡片可修改名称、默认人设开关、注入方式与正文，支持 Markdown 实时预览以及让 DSH 当前模型生成润色、扩写、精简或起草建议（点击 **采用** 或 **追加** 后才进入编辑框）。同页支持 JSON 导出与拖拽/粘贴实时预览导入，导入条目一律以新建且停用状态写入，不会覆盖现有默认人设。

![展开编辑人设](docs/images/settings-editor.gif)

### 版本历史与对比恢复

开启 **保存人设版本历史** 后，每次保存正文都会向 `personas.history.json` 追加一条链式 diff 记录。点击编辑器底部的 **版本历史** 可逐条查看增删对比、一键恢复任意版本或删除指定历史节点（恢复本身也会记作一条新版本，方便回退）。

![版本历史对比与恢复](docs/images/versions.gif)

### 对话页「人设」标签与右侧栏卡片

在任意会话顶部打开 **人设** 标签，可在 **人设 / 提示词 / 管理** 三个面板间无缝切换：**提示词** 面板展示该会话最新记录的真实 system prompt，每轮对话结束会自动刷新且不覆盖打开中的编辑草稿；配合 `dsh-better-sidebar` 还可将同一套面板常驻于右侧栏。

![对话页人设、提示词与管理视图](docs/images/view-persona.gif)

<details>
<summary>查看更多界面截图：插件详情页配置、插件头部与右侧栏卡片</summary>

![插件详情页的界面与功能开关](docs/images/plugin-detail-config.gif)

![插件详情页头部：图标、版本与中文描述](docs/images/plugin-detail-icon.png)

![右侧栏中的 Agent 人设卡片](docs/images/sidebar-card.png)

</details>

## 配置与数据安全

### 6 项界面与功能开关

开关配置统一保存在人设文件的 `prefs` 字段中，设置页与插件详情页共用同一份存储，拨动即保存并同步生效：

| 开关 | 默认值 | 说明 | 生效时机 |
|---|---|---|---|
| 在设置左栏显示「Agent 人设」 | 开 | 控制设置导航中是否显示入口；关闭后可在插件详情页重新打开 | 立即 |
| 在对话页显示「人设」标签 | 开 | 控制对话页顶部是否注册「人设」标签 | 立即 |
| 注册到 `dsh-better-sidebar` | 开 | 控制是否挂载到右侧栏；未安装该插件时自动隐藏开关 | 立即 |
| 编辑后自动保存 | 关 | 停止输入约 1 秒后自动保存编辑区（切换范围行时跳过自动保存） | 立即 |
| 保存人设版本历史 | 关 | 每次正文保存记录一条链式 diff；关闭后已有历史仍可查看与恢复 | 立即 |
| 禁止模型改写人设文件 | 开 | 注册全局 `tools.guard` 拦截模型写入或删除人设与历史文件 | 对下一次工具调用生效 |

### 存储目录与独立配置

默认采用全局共享存储，所有 profile 共用 `$DSH_HOME/dsh-agent-persona/` 下的三个文件：

- `personas.json`：人设与界面开关主文件（`0600` 权限，原子写入）。
- `personas.history.json`：版本历史文件（开启历史开关后创建）。
- `state.json`：每次加载时重写的加载心跳。

如需为某个 profile 单独指定存储路径或覆盖 AI 调优模型，可在该 profile 的 `cordis.patch.yml` 中配置：

```yaml
- id: agent-persona
  config:
    storePath: /Users/you/.dsh/profiles/<profile>/personas.json
    tuneProvider: ""
    tuneModel: ""
```

### 安全边界与异常备份

- 当已存在的 `personas.json` 无法读取或解析时，页面会明确提示异常原因，并在下一次写入前先将原文件备份为 `personas.json.bak-<时间戳>`（备份失败则中止写入）。
- 内置 `tools.guard` 按写入能力检查工具参数路径、shell 写入命令与重定向目标以及 `apply_patch` 补丁目标，放行只读操作；该守卫属于应用层行为约束，更高强度保护建议配合操作系统只读属性（如 macOS 的 `chflags uchg`）或受限沙箱环境。人设文件为明文保存，请勿在正文中存放密钥。

### 兼容性矩阵

`package.json` 的 `engines.dsh` 声明为 `>=0.2.0-rc.2 <0.5.0-0`，以下版本均已验证通过：

| DSH 版本 | 适配状态与说明 |
|---|---|
| `0.2.0-rc.2` | 支持的最早版本 |
| `0.2.1-rc.2` / `0.2.2-rc.1` | 0.2.x 分支验证通过 |
| `0.3.0-rc.2` | 验证通过（React 19 客户端、session 组装上下文、独占提示词预设桥接） |
| `0.4.0-rc.1` | 当前发布目标验证通过（多目录工作区环境、`Volatile` 配置、`ctx.llm` 模型枚举、`remote:` 服务键名） |

## 配套插件推荐

<p align="center">
  <img src="docs/images/showcase/ecosystem.png" alt="DeepSeek Harness 插件协同搭配：dsh-agent-persona 与 dsh-skill-mcp-manager" width="100%" />
</p>

这两款插件专为 DeepSeek Harness 协同设计，职责清晰互补、配置互不冲突：

| 您的需求 | 推荐插件 | 核心解决的问题 |
|---|---|---|
| 管理 AI 身份、说话风格与工作区行为规范 | **[dsh-agent-persona](https://github.com/Awoodwhale/dsh-agent-persona)**（本项目） | 按工作区与会话分发系统提示词人设，支持版本历史与 AI 调优 |
| 管理本地 Skill 目录与 MCP Server 启停 | **[dsh-skill-mcp-manager](https://github.com/Awoodwhale/dsh-skill-mcp-manager)** | 在全局、项目、会话三层控制模型可见的 15 类工具技能目录与 MCP 连接，并提供输入框单回合临时开关 |

如果希望同时管理「AI 的人设规范」与「AI 的技能和 MCP 工具」，推荐在同一个 profile 中一并安装：

```bash
dsh plugin --profile web add dsh-agent-persona@0.4.0
dsh plugin --profile web add @awoodwhale/dsh-skill-mcp-manager@0.3.0
```

## 本地开发与验证

```bash
npm install
npm run build        # generate:remote -> tsc -> esbuild（产出 lib/）
npm run typecheck    # 校验两份 TypeScript 配置
npm test             # 运行宿主测试、客户端源码审计与生成产物一致校验
```

详细架构解析与本地开发调试指引见 [docs/architecture.md](./docs/architecture.md) 与 [docs/development.md](./docs/development.md)。

## 开源协议

基于 [Apache License 2.0](./LICENSE) 开源。
