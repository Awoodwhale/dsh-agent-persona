# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.4.0] - 2026-12-28

### Fixed

- **适配 DSH 0.4.0 工作区多目录环境模型。** DSH 0.4.0 移除 `Workspace.path`，改为通过
  `workspace.defaultEnvironmentId` 与 `workspaceRegistry.environments` 管理多个本地目录。
  `listTargets` 现在兼容旧版 `workspace.path` 与 0.4.0 的 `environments.mainDirectory()` 和
  `environments.get().resources`，主目录与附加目录均可从工作区下拉框选择，多个工作区共用同一
  主目录时自动去重并合并会话数。
- **`replace` 模式正确读取 DSH 0.4.0 的 `Volatile<string>` 部署默认前缀。** DSH 0.4.0 将
  `systemPrompt.config.personaPrefix` 调整为 `Volatile` 对象（通过 `.get()` 取值），现已
  兼容直接字符串与 `Volatile` 对象，消除无法读取部署前缀的告警，同时继续保护 Agent 预设的
  专属前缀。
- **修复活动会话标题在目标选择器中漏读的问题。** `sessionTitle.get(session)` 返回
  `SessionTitleSnapshot` 对象（`{ title, ... }`），现同时兼容对象与字符串返回值，投影缓存
  也兼容 `title` 与 `titleSnapshot`。
- **`listModels` 支持从 `ctx.llm` 读取可用模型列表。** 在宿主不提供旧版 `modelCatalog` 时，
  改由 `llm.listProviders()` 与 `llm.listModels(provider)` 获取模型列表，无结果时回退到宿主
  默认模型或插件配置。

### Changed

- **适配 DSH `0.4.0-rc.1`。** `engines.dsh` 与 `@deepseek-ai/dsh-*` 的 `peerDependencies`
  调整为 `>=0.2.0-rc.2 <0.5.0-0`，`dsh.compatibility.dshReleases` 增加 `0.4.0-rc.1`。
- 客户端按照 Cordis 0.4 关联服务键名规范改用 `ctx.get('remote:agentPersona')`，同时保留对
  旧版 `remote.agentPersona` 的兼容。

### Verified

- 在本机 DSH `0.4.0-rc.1` 隔离 profile 上通过端到端运行与浏览器界面核验：多目录工作区下拉、
  活动会话标题、`standard` 与 `chat` 预设的 `append` / `replace` 注入及自动刷新、`agentPersona/*`
  远程调用，以及设置页、对话页「人设」标签与插件详情页全部正常。
- `npm run build`、`npm run typecheck` 与 `npm test` 全部通过。

## [0.3.0] - 2026-12-15

### Fixed

- **「聊天模式」这类独占提示词的 Agent 预设现在能收到人设。** DSH 0.3 把 `complete: true` 的 section
  在 `system-prompt/assemble` 瀑布之后恢复成唯一提示词，并**用它重建写入会话的 `system/message`**。旧做法
  在 `assemble()` 返回后把人设折进 section 列表，页面上看得到、实际请求里没有。现在改为包装
  `systemPrompt.section()`：凡是以 `complete: true` 注册的 section，都在其文本提供者里折入人设，因此
  渲染、admission 与请求三处一致。`append` 保留预设原话再接人设，`replace` 整段替换。
- 人设解析同时接受组装上下文的 `agent` 与 `session`：0.3 的 section 提供者拿到的是
  `{ session, scope, signal }`，只有 `session` 时也能定位会话 id 与工作目录。
- 保存后的自动刷新改用 0.3 `assemble()` 返回的 `systemUpdates()` 计算增量，不再依赖已移除的
  `tools.resolve()` 与内部 `systemPrompt.project()`（0.2.x 上仍回退到后者）。

### Changed

- **适配 DSH `0.3.0-rc.2`。** `engines.dsh` 从 `<0.3.0` 放宽到 `>=0.2.0-rc.2 <0.4.0`，
  `dsh.compatibility.dshReleases` 增加 `0.3.0-rc.2`，peer 依赖范围同步放宽；`react` 现在同时接受
  18.3 与 19（0.3 的 Web/桌面端运行 React 19）。

### Verified

- 在本机 DSH `0.3.0-rc.2` 的隔离 profile 里实测：`chat` 预设会话的 `system/message` 正文为
  「预设人设 + 本插件人设」，`standard` 预设会话仍是独立的 `agent-persona` section，`replace` 模式下
  独占提示词被整段替换；`agentPersona/*` 远程方法经 `/api` 调用全部成功（`listPersonas`、`sessionPrompt`、
  `listTargets`、`listModels`）。
- `npm test` 472 + 204 + 生成产物漂移校验通过；`npm run typecheck` 通过。

### Compatibility

- 0.3.0 的 Gateway 在派发前校验服务实例上的 `typertRemote` binding，本插件继续通过
  `TypertRemoteService` 构造，未改成普通对象。
- 自动刷新仍依赖维护轮次与 turn boundary 投影；升级宿主后需复测保存、日志恢复与后续正常对话。

## [0.2.4] - 2026-11-17

### Fixed

- **安装脚本的 `latest` 不再受 DSH profile 旧缓存影响。** Unix 和 Windows 脚本现在每次运行先从 npm registry 查询 `dsh-agent-persona@latest` 的实际版本，再把结果交给 DSH 安装；脚本仍不固定版本号，后续发布无需修改。

## [0.2.3] - 2026-11-17

### Fixed

- **已对话的活动会话切换人设后，真实 system prompt 自动同步。** 保存人设后检测受影响的会话，等待 Agent 空闲，在互斥 maintenance 中重新组装并替换提示词，无需再发送消息，也不调用模型。修复 Cordis `agents` 服务未声明注入导致刷新未执行的问题。
- 提示词刷新写入完整的维护 turn/step，保持 v4 日志可恢复，并同步 Agent 轮次计数，避免下一次正常对话重号；等待持久化完成，写入失败时闭合边界并记录告警。

### Changed

- Unix 和 Windows 安装脚本默认显式安装 `dsh-agent-persona@latest`，每次运行解析 npm 当前稳定版，无需随发布修改脚本；仍支持显式版本和本地源码安装。安装提示展示实际请求的目标，不再把脚本所在源码的版本当作 npm 安装结果。
- 提示词面板显示会话最新记录及同步状态，编辑器说明保存后自动刷新。

### Tests

- 补充旧人设切换、运行中连续保存、maintenance 等待与抢占、投影/写入/持久化失败重试及轮次连续的回归覆盖。
- 在本机 DSH `0.2.2-rc.1` 的隔离 profile 中通过 bsk 验证：旧人设完成真实对话后切换人设、再次修改正文，均自动替换真实 system prompt；保存未增加用户消息、助手回复或请求记录。后续对话及重启恢复正常，完整 v4 日志通过宿主恢复校验。

### Compatibility

- 自动刷新依赖 DSH `0.2.2-rc.1` 的内部 prompt projection 和 maintenance 状态，升级宿主需复测。每次提示词变化增加一个维护 turn/step，但不创建用户消息或调用模型；没有活动 Agent 或本进程尚未组装过提示词的历史会话不主动刷新，外部直接编辑人设文件不触发维护刷新。

## [0.2.2] - 2026-11-08

这一版和 0.2.1 的功能完全一样，只是文档和脚本里不再写某个具体部署环境的服务名、路径这类信息，统一改成
通用写法（`systemctl restart <你的服务名>` 之类）。npm 上的 0.2.1 里还带着那些字样，所以用 0.2.2 顶掉。

## [0.2.1] - 2026-11-08

这一版修了两个实际会踩到的问题，另外把文档和安装脚本里过时的说法清理了一遍。

### Fixed

- **用「独占提示词」的 Agent 预设时，人设一个字都发不出去。** 这种预设会声明 `complete: true`，DSH 在
  组装提示词的最后一步会把其他 section 全丢掉，本插件那一节也没了，而且不报错。现在插件在组装结束后
  看一眼结果：发现只剩预设那一段、人设没进去，就把人设补进去——追加接在后面，替换整段换掉。
  插件卸载时会把改动还原。
- 顺手把这层包装写稳了：宿主不让改方法时只跳过这个功能，不影响插件其他部分；插件卸载后即使别的插件
  也包过一层，这里也不会继续往提示词里塞人设。
- **「提示词」不再慢一拍。** 以前打开着这个标签去发消息，标签里还是上一轮的 system prompt，得手动点
  刷新或者整页刷新才更新。现在一轮跑完会自动重新读一次；正在编辑人设时不会动你的草稿。

### Tests

- 补了这些情况的测试：独占提示词下追加 / 替换 / 空正文、普通提示词不重复塞、包装还原、宿主报错时原样
  返回，以及「插件装好后确实会包上 `assemble`」这一层。

### Changed

- 文档和安装脚本跟上现状：重启说明补了 systemd 托管的做法，插件详情页「界面与功能」和四个界面入口写
  清楚了；开发文档里的断言数量、`dsh.bundle.patch` 字段名、远程方法数（16 个）一并改正。

## [0.2.0] - 2026-11-07

插件页自己会管配置了，图标、显示名和最新的 DSH 也对上了。

### Added

- **插件详情页多了「界面与功能」。** 在「插件」里点开 dsh-agent-persona，描述和组件行之间就是这组开关：
  编辑后自动保存、在设置左栏显示「Agent 人设」、在对话页显示「人设」标签、注册到 dsh-better-sidebar、
  保存人设版本历史、禁止模型改写人设文件。它和设置页里那组开关写的是同一份 `prefs`，在哪里改都一样。
- **`showSettings` 偏好（默认开启）。** 关掉之后设置弹窗左栏不再出现本插件；插件页上的「界面与功能」
  就是回来的路，不会被自己关掉。
- **四个座位的切换全部即时生效。** 设置入口、对话页标签、dsh-better-sidebar 卡片都在运行时注册/注销，
  不再需要刷新页面（对话页标签旧版需要刷新，现在不用了）。
- **自己的图标与显示名。** `icon.svg`（人设卡片 + prompt 角标）通过 package.json 顶层 `icon` 字段提供；
  `locale/zh.json` / `locale/en.json` 提供「Agent 人设 / Agent Persona」标题与描述，插件列表、详情页都生效。

### Changed

- **DSH 兼容范围收敛到 0.2.x。** peer 下限从 `0.1.5-rc.1` 抬到 `0.2.0-rc.2`（图标组件等 API 从这一版才有），
  `dsh.compatibility.dshReleases` 只保留 0.2.0-rc.2 / 0.2.1-rc.2 / 0.2.2-rc.1，并补了 `engines.dsh`。
- 插件详情页的 `plugins.bundle.config` 注册去掉了无意义的 `order`（keyed slot 只认 key/priority）；
  四个弹窗补了 `closeLabel`，关闭按钮有可访问名。
- `showTab` 的状态文案改成「已显示/已隐藏「人设」标签」，不再提「刷新页面」。

### Tests

- 源码审计跟着新结构更新：动态座位（mount/drop）、`plugins.bundle.config` 注册、插件页组件、`showSettings`
  归一化与状态文案；客户端断言 196 条，宿主断言 254 条，`generate-remote --check` 通过。

## [0.1.9] - 2026-10-23

版本历史从「只能看和恢复」补成「能管理」，并且不再记录重复的正文。

### Added

- **可以删除单个版本。** 选中一条，点「删除此版本」（连点两次确认）。删掉中间一条后，它后面的版本会
  按新的前一条重新算 diff，链不会断：剩下的每一条仍然能逐条打开、恢复。删掉最后一条时这条人设的历史
  记录一起清掉。
- **正文哈希去重。** 每条版本原本就存了 sha256 前 16 位，现在保存时先比对：如果这次要存的内容和已有
  某条版本完全相同（撤销、恢复之后再保存、导入同一份正文都会遇到），就不新增记录，只提示「正文与第 N
  个版本相同，没有新增版本」。列表行和对比窗口头部都显示这个哈希。

### Fixed

- **`savePersona({ id, name })` 仍会清空正文。** 0.1.8 声称修好了部分更新，但入口把整个 store 当成
  「已有值」传下去，store 顶层没有 name/text 这些字段，于是没传的正文按默认值覆盖。现在按 id 取到那条
  人设再合并：只改名，正文、范围、启用状态都不动。

### Tests

- 新增去重、删除（删中间/删首条/删最后一条/越界）与哈希格式的断言；测试总数 254。
- 删除后的链式重放、重算后的 `+n/−m` 统计、以及被删版本之后的 diff 都在测试里逐条验证。

## [0.1.8] - 2026-10-23

这一版几乎全部来自一次逐行读代码的审查：不改功能，修的是「它看起来在做 A，实际在做 B」的地方。

### Fixed

- **人设文件的守卫改成按能力判定，不再按工具名。** 原来维护两张工具名白名单，名单外的工具（`str_replace_editor`、
  `terminal_send`，以及任何后来装上的插件工具）无论参数指向哪里都放行；`apply_patch` 的补丁正文更是完全看不见。
  现在问的是「这次调用会不会写到受保护的文件」：参数里的路径（解析 `~` 与相对路径）、shell 行的重定向目标与写入型
  命令、补丁正文里的 `*** Update File:` 目标，命中主文件、历史文件及其 `.bak-*`/`.tmp-*` 副本就拒。
- **不再误杀只读的重定向。** `jq . <人设文件> > /tmp/c.json` 以前因为同一行里既有路径又有 `>` 而被拒；现在看的是
  `>` 后面那个目标，写到别处就放行，写到人设文件才拒（`2>/dev/null` 也不再算写入）。
- **`prefix` 规则不再把隔壁项目算进来。** `raw.startsWith(value)` 让 `/tmp/ws` 匹配到 `/tmp/ws-legacy`；现在两侧
  `resolve` 后按分隔符比较，Windows 上按大小写不敏感比，`exact` 也开始认 `~/`。
- **正则规则不再能卡死事件循环。** 长度上限 500 字符，编译缓存上限 64 条（原来既无上限也无淘汰）。
- **局部更新不再毁字段。** `savePersona({ id, name })` 以前会把正文清空、把停用的人设重新启用（缺字段一律取默认值）；
  现在每个字段都是「传了才覆盖」。
- **保存失败不再留下脏内存。** 所有写操作先克隆当前 store 再改，持久化成功后才替换内存与时间戳；此前 `commit`
  不刷新 `storeStamp`，写进去的内容下一次 reload 就被自己丢掉。
- **版本历史坏掉不再让保存永久失败。** 记录前先校验链能否重放到当前正文，不能就重新以当前正文为基准（自愈），
  而不是抛「版本历史损坏」；历史文件损坏时先复制成 `.bak-<时间戳>` 再重建，不再直接覆盖。
- **`{"personas": []}` 不再静默吞掉全部版本。** 数组被当成对象接受，版本写到数组属性上，`JSON.stringify` 一序列化就没了。
- **删除人设会清掉它的历史。** 之前 `personas.history.json` 只增不减。
- **`duplicatePersona` 的副本保留注入方式。** 复制 `replace` 人设会退化成 `append`。
- **备份文件名不再同秒覆盖。** 时间戳加到毫秒。
- **`clipMarkdown` 不再劈开代理对。** 按 UTF-16 长度切片时可能停在半个 emoji 上，现在退一位。
- **RPC 失败只回 `error.message`。** 以前把 `error.stack` 整段回给浏览器。
- **配置里的 `tuneProvider` / `tuneModel` 进了 schema。** 代码一直在读它们，README 一直在写它们，只有校验层不认。
- **设置页保存不再吞掉在途输入。** 保存返回时用服务端数据覆盖草稿，保存期间继续敲的字会消失；现在只有草稿没被改过
  才覆盖，并用 `saveSeq` 丢弃过期响应。
- **恢复版本、切换开关不再与在途保存打架。** 恢复前取消自动保存定时器并推进 `saveSeq`；版本 diff 请求带令牌，
  过期响应不会覆盖新选择。
- **关掉设置页不会再丢最后一次编辑。** 卸载时若草稿是脏的且自动保存开着，补一次保存。
- **`Cmd/Ctrl+S` 不再能重入。** 保存中按快捷键会并发发两个请求。
- **toast 不再常驻。** `onDone` 每次渲染都是新函数，宿主 `Toast` 的 `useEffect` 依赖它 → 定时器被不断续命。
- **自动保存不再每次都弹两句话。** 去掉了先报的「正在自动保存…」，只留结果。
- **偏好同步只发改动的那一项。** 以前发整份 prefs，两个标签页会互相覆盖。
- **设置页刷新后偏好与存储一致。** `view.prefs` 现在也回填到界面状态，不只是写 localStorage。
- **导入失败后重新拉取。** replace 模式中途失败会留下删了一半的列表。
- **开关的无障碍语义。** `role="switch"` + `aria-checked` + `aria-describedby`（说明不再塞进 `aria-label` 变成一句话）。
- **`injectStyles` 缓存不再指向已移除的节点。**

### Changed

- `files` 补上 `src`、`scripts/generate-remote.mjs` 与两份 tsconfig：以前 `npm ci` 之后 `prepare` 会用构建产物
  覆盖源码，仓库里「生成产物漂移」的校验因此永远是绿的，而消费者从一个 tarball 里 rebuild 会直接失败。
- CI 增加矩阵（Node 22 / 24）、`git diff --exit-code` 漂移门，以及一个把 tarball 装进空目录再 import 的冒烟 job。
- `release.yml` 的手动触发默认 `dry_run: true`（以前默认直接发布）。
- peer 依赖加上上界 `<0.3.0`：`>=` 表示「任何未来版本都能用」，这不成立。

### Known

- `exports["./client"]` 仍然没有 `types`：`lib/client.js` 是 esbuild 打成的一整个 IIFE，没有对应的 `.d.ts` 产物。
  补它需要单独的类型入口，留给下一版。

## [0.1.7] - 2026-10-23

### Fixed

- **开关的 toast 只讲自己那件事。** 提示文案原来只对两个显示开关按 `patch` 取，其余一律按
  `next.autosave` 计算，于是拨动「禁止模型改写人设文件」或「保存人设版本历史」时弹出来的是
  「编辑后自动保存」——一个这次根本没碰的开关的话。现在每个偏好各有一条按方向分岔的句子
  （`PREF_STATUS`），键从 `patch` 上读，未知键退化成「已保存」。
- **同一句提示连拨两次也会再弹一次。** toast 原来用固定 `key`，第二次拨回同一状态时 React 复用
  同一个组件实例：文案一样、key 一样，定时器继续走，屏幕上看不到新提示。现在 `status` 每次写入都
  推进一个 `statusSeq`，toast 按它做 key，重复的句子也会重新挂载。这也是「开启没反应、关闭才弹」
  的成因之一：两个方向的文案本来就相同，第二次写入被吞掉了。
- 顺带把「关闭自动保存」的文案从「已关闭：编辑后自动保存」改成「已关闭：改完要自己点保存」。原文案
  在关闭状态下仍然宣称会自动保存。

## [0.1.6] - 2026-10-22

### Added

- **人设版本历史（可选开关）。** 设置页新增「保存人设版本历史」，默认关闭。打开后每次保存正文都会
  追加一条 diff 到 `personas.history.json`（与主存储同目录、0600）：相等行只记行数，变更行原文保留，
  因此一条记录的成本约等于这次改动本身，而不是整份正文。
- 编辑器底部新增「版本历史」按钮：左侧列出版本（时间、`+a / −r`、首个改动行），右侧显示该版相对上一版的
  逐行 diff（红删绿增，未改动段折叠成行数）。「恢复到此版本」把选中版本写回当前人设，并且恢复本身也记成
  一条新记录，所以恢复错了还能再回滚。
- 新 RPC：`listVersions` / `versionDiff` / `restoreVersion`（远程产物由 `npm run generate:remote` 生成）。
- 链式存储：第一条版本作为 base 快照，之后每版只在上一版上重放 diff；超过 `MAX_VERSIONS`（200）时把最旧的
  几条折进 base，保证保留下来的版本仍可逐条重放。每条记录带内容 sha 摘要，历史被手改或损坏时重放会报错
  而不是静默给出别的正文。

### Changed

- README 里的截图全部重作为动图（设置列表、卡片编辑、版本历史演示、会话页「人设」标签），
  都取自 0.1.6 的实机操作：版本历史那张演示「打开 → 选较早版本 → 恢复」的完整回路。
  同时去掉了与动图重复的静态 `versions.png`。
- 兼容性不变：仍按 0.1.5 的适配结论跑在 DSH `0.2.1-rc.2` 上（`dshReleases` 里的
  `0.1.5-rc.1` / `0.1.5-rc.2` / `0.2.0-rc.2` / `0.2.1-rc.2` 标记不需要改动）。

### Notes

- 历史只记正文，不记名称、启用状态与适用范围；关掉开关后不再写新记录，已有历史仍可查看与恢复。
- 版本历史是独立于守卫的开关：守卫管的是「工具不许改存储」，历史管的是「改了就留痕」，两者互不依赖。

## [0.1.5] - 2026-10-20

### Changed

- **适配最新版 DSH `0.2.1-rc.2`。** 在 0.2.1-rc.2 上实测通过：设置页的人设列表、新建、保存
  （`listPersonas` / `savePersona`，正文按 `MAX_TEXT_BYTES` 的 64 KiB 上限测了 6 KB 长文）与
  system prompt 注入都正常；0.1.4 为 0.2.0-rc.2 补的 strict codec 契约（`create`/`decode`/`encode`）
  与图标命名在 0.2.1-rc.2 上没有变化，所以那次适配继续有效。
  `dsh.compatibility.dshReleases` 补上 `0.2.1-rc.2`（与 `0.1.5-rc.1`、`0.1.5-rc.2`、`0.2.0-rc.2`
  并列 `compatible`）；宿主代码并不读取这个字段，它服务于插件市场/商店的版本提示，补上是为了让
  "跑过哪些版本"与事实一致。
- 宿主对**每一个**工具调用都会跑 `tools.guard`（0.2.1-rc.2 上实测 `compress` 也被拦），于是下面那条
  守卫的误判从"偶尔"变成"常态"。

### Fixed

- **只读工具不再因为参数里出现人设存储路径而被拒绝。** `personaStoreGuardReason` 原来只看参数里有没有那个
  路径，于是 `read`、`grep`、`compress` 这类根本不能改写存储的调用也会被拒绝，并回一条"工具不能写入或删除它"，
  等于让会话连解释这个文件都做不到（同一个会话里 `compress` 就被挡过一次）。现在按工具名判断写意图：
  `write`/`edit`/`multiedit`/`apply_patch` 等"参数即目标路径"的工具，路径指向存储才拒绝；`bash`/`pwsh`
  等命令类工具仍要求同一个字符串里同时出现写特征（`rm`、`>`、`cp` 等）；其余只读工具一律放行。
  存储保护本身没有放松：直接写存储、命令里删/覆盖存储，仍然照旧拒绝。

## [0.1.4] - 2026-10-08

### Fixed

- **适配 DSH 0.2.0-rc.2。** 三处不兼容导致插件在新版本上完全无法使用：

  1. **Typert strict codec 缺少 `create()` 工厂方法。** 0.2.0 的 typert-loader 和 gateway 要求每个 strict codec
     提供 `create()` 并返回一个带 `parse()` 方法的对象，gateway 在处理 RPC 调用时执行 `codec.create().parse(value)`
     进行边界校验。`generate-remote.mjs` 生成的 `remote.ts` 和 `typert.ts` 中的 codec 都只有
     `{ mode, typeSymbol, schema }` 三个字段，缺少 `create`/`decode`/`encode`，导致宿主端 typert-loader 注册失败
     （启动时报 warning "1 entry did not activate"），客户端 `ctx.remote.$mount()` 抛出异常使 `capturedApi` 始终
     为 `undefined`，页面渲染回退为"插件还没加载好"错误提示，同时所有带参数的 RPC 调用（如 `sessionPrompt`、
     `savePersona`）在 gateway 层因 `codec.create()` 返回 `undefined` 而报
     "wire field \"input\" failed boundary validation"。

  2. **图标组件名称变更。** `dsh-client-ui-primitives` 0.2.0-rc.2 将图标命名规则从尺寸后缀（如 `IconPlusOutline16`）
     改为粗细后缀（如 `IconPlusOutlineRegular`），旧名称不再导出。从 primitives 解构出的 18 个图标全部为 `undefined`，
     `verifyElements()` 检查失败，页面无法渲染。

### Changed

- `dsh.compatibility.dshReleases` 新增 `0.2.0-rc.2: compatible`。

## [0.1.3] - 2026-09-23

### Fixed

- **The plugin could not load from a registry install.** `src/index.ts` imports `@deepseek-ai/schemastery` for its
  config schema, but `package.json` never declared it — a phantom dependency that npm's flat layout hid (it was
  hoisted from a transitive dependency) and pnpm's isolated layout does not: a package only resolves what its own
  manifest declares. The installed copy therefore threw `ERR_MODULE_NOT_FOUND`, which failed the whole plugin tree
  and stopped `dsh web` from starting. It was declared as a **peer dependency**, which is both what the ecosystem
  does for official `@deepseek-ai/*` packages (`dsh-context` and `dshmarket` declare the same one) and what makes
  the installer link it next to the installed copy next to the peers it already links.

  This affects every published version so far: 0.1.0, 0.1.1 and 0.1.2 all fail to load from a registry install and
  only worked while the profile resolved the plugin from a source checkout over `link:`.

## [0.1.2] - 2026-09-21

### Fixed

- **The sidebar card could be missing after a restart even though the switch showed it on.** The two read
  different sources: the switch shows the store's `prefs.showSidebar` (through the remote view), while the
  registration resolved the sidebar service once, when this plugin applied, and gave up for good if it was not
  there yet. Plugin load order is not guaranteed, so a restart could put this plugin's client half before the
  sidebar plugin's; the card then only came back by toggling the switch by hand. The service is now awaited —
  registered immediately when it is already present, otherwise through `ctx.inject(['betterSidebar'], …)` and
  bound to the arriving context, so it is torn down with the provider. The switch still acts at once.

### Added

- A `screenshots.json` in the repository, so storefronts show the three interface screenshots and they can be
  replaced by pushing here rather than by opening a pull request elsewhere.

## [0.1.1] - 2026-09-20

### Added

- **A readable store is protected before it is replaced.** A store file that exists but cannot be read used to
  look exactly like an empty one, and the next save replaced it. The page now says what happened and why, and
  the first write copies the original to `personas.json.bak-<timestamp>` before touching it. If the copy fails
  the write fails with it, so content nothing preserved is never destroyed.
- **The persona store is no longer writable by tools.** A monotonic `ctx.tools.guard` refuses any call whose
  arguments point at the store and any shell command that mentions it together with a write feature
  (`>`, `rm`, `mv`, `cp`, `chmod`, `sed -i`, `tee`, `truncate`, …), while reads (`cat`, `md5`, …) stay allowed.
  A session running under a persona can therefore no longer rewrite or delete that persona. It is a
  **preference** (`禁止模型改写人设文件`), on by default, and the guard reads it live so a toggle applies to the
  next tool call. It is a behavioural limit, not a security boundary, and the switch says so on hover.
- **导入 / 导出.** Export writes a JSON file (and copies it to the clipboard); import takes a chosen file or a
  pasted document, **previews as you type** every persona with its size and reach, and creates them through the
  same `savePersona` call the page uses, so a document cannot bypass the host's validation. Imported personas are
  always created **disabled** and appended at the end, and the default slot is never taken over. The dialog
  colours the JSON in place, draws its own thin scrollbar, and offers the replace-everything restore behind a
  switch that names the count it would delete.
- **A release workflow** (`.github/workflows/release.yml`): publishing a GitHub Release whose tag matches
  `package.json` runs the same build/typecheck/test gates as CI and publishes to npm through Trusted Publishing
  (OIDC) — no `NPM_TOKEN`, provenance attached, prereleases going to the `next` dist-tag.
- Source links and the running version beside the settings title: GitHub and npm as two small pills carrying the
  real brand marks (inlined from simple-icons, `currentColor`, no hardcoded colours), plus the version of the
  copy actually running. The version comes from the host reading its own `package.json`, so a checkout and an npm
  install report different things — and the tooltip says which one this is. The same two fields go into the
  load heartbeat.

### Changed

- **The header spacing follows the host's own rhythm.** The title, description and counts now sit on a uniform
  12px gap, and the extra 10px margin on the preference row is gone: the counts, the switches and the cards are
  14px apart, the distance the settings shell itself uses between blocks.
- The reported test counts are counted rather than written down: both suites wrap `assert` and report what ran,
  so the number can no longer fall behind the file (200 host assertions, 165 client assertions).
- **Opening and closing a card is one CSS transition**, driven by the class the card already carries: a grid row
  interpolating between `0fr` and `1fr`, over one easing and one duration in both directions. Nothing is timed,
  nothing is unmounted, and no transform is involved, so a fixed-position tooltip can never be captured by it.
  The scope line under the header collapses in the opposite direction over the same span — it used to be mounted
  and unmounted with the state, which made the whole card jump by its height the moment a card was opened.
- The card's chevron turns exactly **90°**: it keeps one glyph, rotated by CSS. Swapping in a down-chevron as
  well turned it twice, so an open card pointed the wrong way.
- **Each preference explains itself on hover.** The switches used to carry their own label as a native tooltip,
  which explained nothing: `保护人设文件` became `禁止模型改写人设文件`, and every switch now has a real tooltip
  (also folded into its accessible name) saying what it does and what it does not.
- **Nothing is added to Settings → General.** The switches live on the Agent 人设 page alone, which none of them
  can hide, so that page is the way back from any of them.

### Fixed

- A note about a preserved store no longer disappears the moment it becomes true: a reload only clears the
  record for a *fresh* reset, not for the stamp change caused by our own write.
- **Tooltips opened inside the view or the sidebar card landed in the wrong place.** The entry animations filled
  forwards, and a transform keyframe that ends at `transform: none` still leaves an identity matrix — which
  counts as a transform, and therefore made the panel the containing block for the UI kit's fixed-position
  bubble. Every animation now fills backwards, so the final state is the element's own style, and reduced-motion
  covers the new ones too.
- **`scripts/install.sh` and `scripts/install.ps1` were rewritten**: they still carried the pre-rename package
  name, the old heartbeat path and the old page title. They now install `dsh-agent-persona`, print the version of
  the checkout, state the real store and heartbeat paths, offer upgrade and removal, and refuse a path target
  that does not exist — the CLI writes a `link:` dependency for whatever it is given, so a typo silently became a
  broken profile entry.

## [0.1.0] - 2026-09-17

### Added

- **Many personas, each scoped independently.** A persona is a first-class record
  (`id` / `name` / `enabled` / `text` / `targets[]`), and every target is
  `{ kind: 'workspace' | 'sessionId', match: 'exact' | 'prefix' | 'regex' | 'contains', value }`.
- **An explicit default persona** (`默认人设`) with a `fallback` flag: it takes every session no reach rule
  claimed, and only one persona can hold it — marking a new one releases the previous.
- **Dropdown scope pickers.** The settings page fills its pickers from the host's
  workspaces and from DSH's own sessions (newest first, with title, working
  directory and a relative timestamp), so nobody has to type a path or a session
  id. The two kinds are mutually exclusive per row — switching a row's type clears
  its value — and "自己输入…" keeps the advanced match modes reachable.
- **System-prompt injection** as section `agent-persona` at order 1
  (`DEPLOYMENT_PERSONA_PREFIX + 1`), i.e. above the workspace `AGENTS.md`, with
  `append` (default) and `replace` injection modes.
- **A 人设 tab on the conversation page**: which persona the session matched, the system prompt it actually sent
  (rendered and source views), and the full management UI in place.
- **A sidebar card** for `dsh-better-sidebar`, registered through that plugin's own service. The switch that
  controls it is **not shown at all** when that plugin is absent.
- **Interface preferences** — `编辑后自动保存`, `在对话页显示「人设」标签`, `注册到 dsh-better-sidebar` — stored in the
  persona file's `prefs` field, so they share the data's scope; the browser keeps only a load-time mirror.
- **Session history**: pick a session, hit the button next to the picker, and read that conversation. Reads are
  windowed (`sessionHistory({id, offset, events})`) so the log is never read up front: the page shows what it
  got, reports 已显示 N 条, and only reads the next window when 继续加载 is pressed. Messages are capped at 4000
  characters, and 展开全文 replaces a single bubble by reading that one event again (`offset: at, events: 1`).
- **AI rework** (polish / expand / compress / draft) that uses the model DSH itself
  is set to use, overridable per deployment with `tuneProvider` / `tuneModel`. It
  only ever produces a proposal.
- **Search** appears once a profile holds four or more personas and filters on name, workspace title/path and
  session title/id, with an explicit 「没有匹配「…」的人设」 state.
- **Drag to reorder**: a grip on each card header drags it to an absolute position (new `reorderPersona` remote
  method, `reorderPersonas` is the exported pure function); the ⋯ menu's 上移/下移 stay as the keyboard path.
- **A Schemastery config**: `storePath`, `tuneProvider`, `tuneModel`, validated when the row loads.
- **TypeScript sources with a build**: `src/**` compiles to `lib/`, and a generator derives the remote artifacts
  (`src/remote.ts`, `src/typert.ts`) from the single endpoint list in `src/endpoints.ts`; `npm test` fails if the
  generated files drift.
- **One directory for the data**: `$DSH_HOME/dsh-agent-persona/` holds
  `personas.json` and a `state.json` heartbeat. The data is re-read on every prompt
  assembly (mtimeNs/size stamp), so an edit applies to the next message.
- **Zero runtime dependencies** for the host: the client half is bundled by esbuild, the host half is plain ESM,
  and `npm test` runs both offline suites.

### Changed

- **Resolution is specificity-first.** A session-id rule outranks a workspace rule and an exact value outranks a
  pattern (`targetSpecificity`); list order only breaks ties between equally specific rules. A persona pointed at
  one exact session therefore beats a persona pointed at the whole directory, whatever the order.
- **A persona with no reach applies nowhere.** A place-less persona is a draft, and where nothing matched the
  harness prompt stands; `默认人设` is the explicit way to ask for a fallback.
- **Replace mode also drops the harness identity line**, not only the deployment's persona line.
- **Exactly one persona per workspace or session.** A save that claims a place takes it away from the persona
  that held it (exact values only, reported back to the page), and the pickers label places that are already
  taken.
- The collapsed card keeps only what reads at a glance — chevron, state dot, name, state, scope chips — and
  reordering / duplicating / deleting moved into the card's `⋯` menu.
- The status line is sticky at the bottom of the page so save/error feedback stays visible while the list
  scrolls; icon buttons grew from 24px to 28px hit targets.
- The session picker shows how often each session was talked to (`sessionStats.turns`), beside the short id and
  age, and sessions are labelled with their DSH title or their first prompt.
- Renamed the package from `dsh-workspace-persona` to **`dsh-agent-persona`**. Everything it writes now lives in
  `$DSH_HOME/dsh-agent-persona/`.
- Display preferences take effect immediately rather than on the next page load: the conversation view and the
  sidebar card are registered and unregistered at runtime.

### Fixed

- **跳到最新 did nothing**: the runtime forwarded a hand-written subset of the history options and dropped
  `tail` / `keep`, so the call degraded to a normal head read while the dialog labelled it as the tail. The
  forwarding is now an exported, asserted `historyOptions`.
- 跳到最新 kept a fixed four-message window, so a turn where the agent answered several times pushed the user's
  question out of it. The tail now returns everything from the **last user input** onwards (bounded at 60
  messages while walking).
- A message whose Markdown failed to render fell back to plain text **as a whole**, which is what made some
  bubbles show raw Markdown. Messages are now split into bounded Markdown-safe chunks (blank-line boundaries,
  never inside a code fence) and each chunk renders on its own: one awkward chunk degrades with a visible note,
  the rest of the message still renders.
- **Sessions could not be read at all**: `sessionPersistence.open(id, access)` takes the access mode as a
  second, required argument; the reader called `open(id)` and every candidate failed, so the conversation
  dialog always reported "no reader". It now opens with `'read'` (never taking write ownership) and retries
  id-only signatures for version tolerance.
- **Empty sessions are no longer offered.** A session created with a preset but never typed into
  (`sessionListMetadata.blank`, the same flag the sidebar hides on) holds no conversation to give a persona, so
  the picker drops it and counts it in the hidden tally.
- **Sub-agent and archived sessions no longer appear in the picker.** A sub-agent session (spawned by the
  model: `origin: 'subagent'` or `delegationDepth > 0`) and an archived one cannot be opened or typed into from
  the sidebar, so listing them invited personas that could never apply. The page reports how many were hidden.
- The remote manifest is generated in the shape the mount consumes: an `id` per descriptor, a strict input codec,
  `parameters: []` for the reads that take none, and the service name `agentPersona`.
- The default flag survives a store round trip again — the reader no longer drops it — and a save whose payload
  omits the flag keeps the stored value instead of clearing it.
- The session view's own draft and dirty check cover the default flag, and its switch no longer calls a method
  that only the settings component has. Together those made the switch look inert and let a save turn it off.
- The conversation dialog hides plugin-injected user-side content — `AGENTS.md`, runtime snapshots, the skill
  catalog, goal rounds — reporting only 「已隐藏 N 条插件注入内容」.

[0.1.3]: https://github.com/Awoodwhale/dsh-agent-persona/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/Awoodwhale/dsh-agent-persona/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/Awoodwhale/dsh-agent-persona/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/Awoodwhale/dsh-agent-persona/releases/tag/v0.1.0
