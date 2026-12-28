import { RPC_REMOTE } from './remote.js'
/**
 * workspace-persona — client half (v2: many personas, each with its own scope).
 *
 * Hand-written `__ModuleLoader__` module (no build step). It mounts the
 * `agentPersona` Remote namespace and registers one `settings.section` page
 * (Settings → Agent 人设).
 *
 * Layout contract (the settings dialog hands a section ~556px, so):
 *   - ONE full-width column, `max-width: 860px`; no side rail.
 *   - personas are an accordion of cards: a collapsed card is one 40px row, so a
 *     long list stays scannable, and exactly one card is expanded for editing.
 *   - an expanded card is name + enable + targets editor + body editor + AI
 *     tuning + save/delete footer.
 *   - scope rows pick a workspace or a session from a dropdown (filled by the
 *     host's `listTargets`), so nobody has to type a cwd or a raw session id;
 *     the two kinds are mutually exclusive per row, and "自己输入…" keeps the
 *     advanced match modes reachable.
 *
 * Visual language follows the shipped settings pages: 13px/550 titles, 11-12px
 * muted meta, 8px radii, `--dsw-alias-*` tokens where a surface must match the
 * shell, `rgba(128,128,128,α)` grays that survive both palettes, cursor:pointer,
 * 150ms transitions, visible focus rings, tabular numerals, reduced-motion.
 *
 * Robustness: a slot entry whose component throws is ABDICATED for the page's
 * lifetime (its cell then renders `data-slot-error`), so this page is a CLASS
 * component whose render path cannot throw, and it reads the Remote service from
 * a registration-time capture because slot `inject` props are not guaranteed.
 */

declare global {
  interface Window {
    /** The client runtime hands every plugin this loader; see the DSH plugin standard. */
    __ModuleLoader__: {
      load: (entry: { id: string; factory: (require: (name: string) => any) => unknown }) => void
    }
  }
}
export {}

window.__ModuleLoader__.load({
  id: 'dsh-agent-persona',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports

    const React = require('react')
    const primitives = require('@deepseek-ai/dsh-client-ui-primitives')
    const h = React.createElement
    const {
      Button,
      DisclosureRow,
      Input,
      MarkdownText,
      Menu,
      Modal,
      Toast,
      Pill,
      Tooltip,
      IconCheckOutlineRegular,
      IconChevronDownOutlineRegular,
      IconChevronRightOutlineRegular,
      IconAgentPresetOutlineRegular,
      IconBrowseOutlineRegular,
      IconChevronUpOutlineRegular,
      IconCloseOutlineRegular,
      IconEditOutlineRegular,
      IconEllipsisOutlineRegular,
      IconEnhanceOutlineRegular,
      IconFolderOpenRegular,
      IconListPenOutlineRegular,
      IconPersonalizationOutlineRegular,
      IconRefreshOutlineRegular,
      IconUserOutlineRegular,
      IconWarningOutlineRegular,
      IconPlusOutlineRegular,
      IconTrashOutlineRegular,
    } = primitives

    // 0.2.0-rc.2 primitives 将图标命名从尺寸后缀改为粗细后缀，用包装函数保持文件其余部分不变
    const sized = (icon, size) => (props) => h(icon, { size, ...props })
    const IconCheckOutline14 = sized(IconCheckOutlineRegular, 14)
    const IconChevronDownOutline14 = sized(IconChevronDownOutlineRegular, 14)
    const IconChevronRightOutline14 = sized(IconChevronRightOutlineRegular, 14)
    const IconChevronUpOutline14 = sized(IconChevronUpOutlineRegular, 14)
    const IconAgentPresetOutline16 = sized(IconAgentPresetOutlineRegular, 16)
    const IconBrowseOutline16 = sized(IconBrowseOutlineRegular, 16)
    const IconCloseOutline16 = sized(IconCloseOutlineRegular, 16)
    const IconEditOutline16 = sized(IconEditOutlineRegular, 16)
    const IconEllipsisOutline16 = sized(IconEllipsisOutlineRegular, 16)
    const IconEnhanceOutline16 = sized(IconEnhanceOutlineRegular, 16)
    const IconFolderOpen16 = sized(IconFolderOpenRegular, 16)
    const IconListPenOutline16 = sized(IconListPenOutlineRegular, 16)
    const IconPersonalizationOutline16 = sized(IconPersonalizationOutlineRegular, 16)
    const IconRefreshOutline16 = sized(IconRefreshOutlineRegular, 16)
    const IconUserOutline16 = sized(IconUserOutlineRegular, 16)
    const IconWarningOutline16 = sized(IconWarningOutlineRegular, 16)
    const IconPlusOutline16 = sized(IconPlusOutlineRegular, 16)
    const IconTrashOutline16 = sized(IconTrashOutlineRegular, 16)

    const NS = 'agent-persona'
    /** ⌘ on Apple hardware, Ctrl elsewhere — shown next to the save button. */
    const MOD_KEY = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform ?? navigator.userAgent ?? '') ? '⌘' : 'Ctrl+'

    /** Static copy: rendered before any host call resolves. */
    const DESCRIPTION = '给不同的工作区、不同的会话用不同的人设。人设会作为系统提示词注入，优先级高于工作区里的 AGENTS.md。'
    /** Style + DOM scope. The package name, so the CSS and the root agree. */
    const SCOPE = 'dsh-agent-persona'

    const KIND_LABEL = { workspace: '工作区', sessionId: '会话' }
    const MATCH_LABEL = { exact: '完全一致', prefix: '开头是', regex: '正则匹配', contains: '包含' }
    const MODES = [
      { value: 'polish', label: '润色' },
      { value: 'expand', label: '补充细节' },
      { value: 'compress', label: '精简' },
      { value: 'draft', label: '按描述生成' },
    ]
    // ── Remote descriptor (strict codecs, hand-written validators) ──────────

    /** Mount the generated artifact rather than a hand-written manifest. */

    // ── styles ──────────────────────────────────────────────────────────────

    /** Interface preferences: where the persona page shows up, and whether edits save themselves. */
    const PREF_KEY = 'dsh-agent-persona.prefs'
    /** Match vocabulary for import validation; the host owns the authoritative list in `targetMatches`. */
    const MATCH_KINDS = ['exact', 'prefix', 'regex', 'contains']
    /**
     * Brand marks for the project links, taken from simple-icons (CC0 data). They are inlined rather than
     * imported: the component library ships no brand glyphs, and bundling the whole icon set for two marks
     * would cost far more than these two path strings. `currentColor` keeps them on the pill's text colour,
     * so no colour is hardcoded here.
     */
    const MarkGithub = (props) => h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', ...props },
      h('path', { fill: 'currentColor', d: 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12' }))

    const MarkNpm = (props) => h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', ...props },
      h('path', { fill: 'currentColor', d: 'M1.763 0C.786 0 0 .786 0 1.763v20.474C0 23.214.786 24 1.763 24h20.474c.977 0 1.763-.786 1.763-1.763V1.763C24 .786 23.214 0 22.237 0zM5.13 5.323l13.837.019-.009 13.836h-3.464l.01-10.382h-3.456L12.04 19.17H5.113z' }))

    /** Project source addresses, shown as two pills beside the settings page title. */
    const PROJECT_LINKS = [
      { id: 'github', label: 'GitHub', icon: MarkGithub, href: 'https://github.com/Awoodwhale/dsh-agent-persona', title: '项目源地址：GitHub 仓库' },
      { id: 'npm', label: 'npm', icon: MarkNpm, href: 'https://www.npmjs.com/package/dsh-agent-persona', title: 'npm 包页面' },
    ]

    /**
     * Portable form of the persona list. Ids stay out because they are local handles — importing is meant to
     * add personas, not to overwrite the ones this machine already has — and interface preferences stay out
     * because they describe this browser, not the content.
     */
    const exportDocument = (personas) => ({
      plugin: 'dsh-agent-persona',
      schema: 2,
      exportedAt: new Date().toISOString(),
      personas: (personas ?? []).map((persona) => ({
        name: persona.name,
        enabled: persona.enabled === true,
        mode: persona.mode === 'replace' ? 'replace' : 'append',
        text: persona.text ?? '',
        targets: (persona.targets ?? []).map((target) => ({ kind: target.kind, match: target.match, value: target.value })),
      })),
    })

    /**
     * Read a document in the exported shape. Anything unusable is reported rather than quietly dropped: a
     * rule that does not survive validation changes which sessions a persona reaches, so the count travels on.
     */
    const parseImportDocument = (text) => {
      let parsed
      try {
        parsed = JSON.parse(text)
      } catch {
        throw new Error('不是合法的 JSON')
      }
      const list = Array.isArray(parsed) ? parsed : parsed?.personas
      if (!Array.isArray(list)) throw new Error('没有找到 personas 数组')
      const personas = list.map((raw, index) => {
        if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
        const rawTargets = Array.isArray(raw.targets) ? raw.targets : []
        const targets = rawTargets.filter((target) => target !== null && typeof target === 'object'
          && (target.kind === 'workspace' || target.kind === 'sessionId')
          && MATCH_KINDS.includes(target.match)
          && typeof target.value === 'string')
          .map((target) => ({ kind: target.kind, match: target.match, value: target.value }))
        return {
          name: typeof raw.name === 'string' && raw.name.trim() !== '' ? raw.name.trim() : `导入的人设 ${index + 1}`,
          text: typeof raw.text === 'string' ? raw.text : '',
          mode: raw.mode === 'replace' ? 'replace' : 'append',
          enabled: raw.enabled === true,
          targets,
          droppedTargets: rawTargets.length - targets.length,
        }
      }).filter((item) => item !== null)
      if (personas.length === 0) throw new Error('文档里没有可用的人设')
      return personas
    }

    /** Hand a generated file to the browser: no server round trip, no new dependency. */
    const downloadText = (filename, text) => {
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filename
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      setTimeout(() => URL.revokeObjectURL(url), 0)
    }

    /**
     * Split JSON into coloured runs for the import box. The box is a real textarea (so editing works), with a
     * highlighted copy painted underneath and its own text kept transparent: a textarea cannot colour its
     * content itself. React nodes rather than HTML, so nothing here can inject markup.
     *
     * Above HIGHLIGHT_LIMIT characters the copy is skipped — the run list would cost more than the colour is
     * worth, and a pasted megabyte of JSON is not something to re-tokenise on every keystroke.
     */
    const HIGHLIGHT_LIMIT = 20000
    const JSON_TOKEN = /("(?:\\.|[^"\\])*"\s*:)|("(?:\\.|[^"\\])*")|(\b-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|(\btrue\b|\bfalse\b)|(\bnull\b)|([{}[\],:])/g
    const highlightJson = (text) => {
      if (typeof text !== 'string' || text === '') return null
      if (text.length > HIGHLIGHT_LIMIT) return null
      const nodes = []
      let index = 0
      let key = 0
      JSON_TOKEN.lastIndex = 0
      let match = JSON_TOKEN.exec(text)
      while (match !== null) {
        if (match.index > index) nodes.push(text.slice(index, match.index))
        const [whole, property, string, number, bool, nul, punct] = match
        const className = property !== undefined ? 'wsp-json-key'
          : string !== undefined ? 'wsp-json-string'
            : number !== undefined ? 'wsp-json-number'
              : bool !== undefined ? 'wsp-json-bool'
                : nul !== undefined ? 'wsp-json-null'
                  : punct !== undefined ? 'wsp-json-punct'
                    : undefined
        nodes.push(className === undefined ? whole : h('span', { className, key: `t${key}` }, whole))
        key += 1
        index = match.index + whole.length
        match = JSON_TOKEN.exec(text)
      }
      if (index < text.length) nodes.push(text.slice(index))
      return nodes
    }
    const DEFAULT_PREFS = { autosave: false, showTab: true, showSidebar: true, showSettings: true, guard: true }
    /**
     * Whether the sidebar plugin is installed. Answered by that plugin's own service at render time:
     * `betterSidebar.registerTab` is what actually puts a card into its 侧边栏内容 list, and the old
     * `sidebarRightTabs` route is deliberately not used — it is not a path a third-party plugin can take
     * (dsh-context registers through it and its card stays out of that list).
     */
    let sidebarAvailable = false
/**
 * Whether the sidebar plugin is there. Resolved live (not once at load) so the switch reflects reality
 * whatever order the two plugins happen to load in: no sidebar plugin means there is no sidebar to
 * register into, so the switch must not appear at all.
 */
let sidebarProbe = () => undefined
/** Set once the sidebar tab service exists; toggling the preference calls it to add or drop the module. */
let syncSidebarModule = () => {}

/**
 * The two seat switches (conversation tab and the Settings dialog entry) turn their slot entry on and
 * off at runtime. Same shape as the sidebar sync above: one function every switch calls, and it reads
 * the preference itself so a switch never has to pass the whole prefs object around.
 */
let syncDisplaySeats = () => {}

/** Ask the sidebar plugin to place our module in the right bar of the session in view. */
const openSidebarModule = (ctx) => {
  try {
    const better = ctx.get('betterSidebar')
    if (better === undefined || better === null || typeof better.openTab !== 'function') return false
    const current = JSON.parse(window.localStorage?.getItem('dsh.sessions.current') ?? '{}')
    if (typeof current?.sessionId !== 'string') return false
    void better.openTab({ type: NS }, { sessionId: current.sessionId })
    // No pop-up: the module is placed in the layout and shows up when the right bar is looked at.
    // Forcing the pane open is the sidebar plugin's business, not a preference switch's.
    return true
  } catch {
    return false
  }
}

/**
 * The store is the source of truth for preferences; this mirror exists only because the
 * decision to register the tab and the sidebar seats is made at load, before any host call can
 * answer. Every view that arrives refreshes it, so the next load agrees with the file.
 */
const readPrefs = () => {
      try {
        return { ...DEFAULT_PREFS, ...JSON.parse(window.localStorage?.getItem(PREF_KEY) ?? '{}') }
      } catch {
        return { ...DEFAULT_PREFS }
      }
    }
    /**
     * Status line for a preference change, keyed on the switch that actually moved.
     *
     * The message used to be picked from `patch` only for the two display switches and from
     * `next.autosave` for everything else, so flipping 守卫 or 版本历史 answered with a sentence about
     * 自动保存 — a toast about a switch nobody touched. And the answer was then identical in both
     * directions of those switches, so a second flip re-set the very same string: same key, same text,
     * the toast never remounted, and the change read as silent.
     *
     * One sentence per switch, and each one names the switch it reports on.
     */
    const PREF_STATUS = {
      autosave: (on) => (on ? '已开启：编辑后停止输入约 1 秒即自动保存' : '已关闭：改完要自己点保存'),
      showTab: (on) => (on ? '已显示「人设」标签' : '已隐藏「人设」标签'),
      showSidebar: (on) => (on ? '已注册到 dsh-better-sidebar' : '已从 dsh-better-sidebar 注销'),
      showSettings: (on) => (on ? '已显示设置左栏入口' : '已隐藏设置左栏入口，从「插件」页可随时打开这个页面'),
      guard: (on) => (on ? '已开启：模型的写入与命令工具不能再改人设存储' : '已关闭：模型可以直接改写人设存储'),
      history: (on) => (on ? '已开启：每次保存都会记一条版本历史' : '已关闭：不再记新版本，已有历史仍可查看与恢复'),
    }
    /** Reading the key off `patch` (not off the merged prefs) is what keeps a switch talking about itself. */
    const prefStatus = (patch) => {
      const key = Object.keys(patch ?? {}).find((name) => Object.prototype.hasOwnProperty.call(PREF_STATUS, name))
      if (key === undefined) return '已保存'
      return PREF_STATUS[key](patch[key] === true)
    }

    /**
     * Persist preferences through the host so they live in the same file as the personas, and keep the
     * load-time mirror in step. One implementation, used by every switch in the plugin: the settings page
     * and the General-settings row must never drift apart.
     */
    const persistPrefs = (api, unwrap, current, patch, report) => {
      const next = writePrefs({ ...current, ...patch })
      report({ prefs: next, status: prefStatus(patch) })
      syncSidebarModule()
      syncDisplaySeats()
      if (api === undefined || typeof api.savePrefs !== 'function') return next
      // Send only what changed. The host merges into what it has, so sending the whole object made a second
      // tab's older copy overwrite this tab's switch (and the host's own defaults) on every flip.
      void api.savePrefs(patch).then((result) => {
        const view = unwrap === undefined ? result : unwrap(result)
        const stored = view !== undefined && view !== null && view.prefs !== undefined && view.prefs !== null ? writePrefs(view.prefs) : undefined
        report(stored === undefined ? { view } : { prefs: { ...next, ...stored }, view })
      }).catch((error) => {
        report({ status: `偏好未写入存储（只在本浏览器生效）：${String((error && error.message) || error)}` })
      })
      return next
    }

    const writePrefs = (patch) => {
      const next = { ...readPrefs(), ...patch }
      try {
        window.localStorage?.setItem(PREF_KEY, JSON.stringify(next))
      } catch {
        /* a browser that refuses storage keeps the default */
      }
      return next
    }


    const CSS = `
.wsp-root, .wsp-view, .wsp-chat-modal, .wsp-import-modal, .wsp-plugin-config, [data-plugin="dsh-agent-persona"], [data-plugin="agent-persona"] {
  --wsp-line: var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.25));
  --wsp-line-soft: rgba(128, 128, 128, 0.14);
  --wsp-line-strong: var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.4));
  --wsp-text: var(--dsw-alias-label-primary, inherit);
  --wsp-muted: var(--dsw-alias-label-tertiary, rgba(128, 128, 128, 0.85));
  --wsp-muted-2: var(--dsw-alias-label-caption, rgba(128, 128, 128, 0.62));
  --wsp-accent: var(--dsw-alias-brand-primary, #58a6ff);
  /* JSON keys need a hue of their own: brand-primary is the label colour in the default theme, which would
     make the import box look unhighlighted. */
  --wsp-json-key: #0a84ff;
  --wsp-mode: #7c5cff;
  --wsp-mode-soft: #a78bfa;
  --wsp-success: var(--dsw-alias-state-success-primary, #3fb950);
  --wsp-danger: var(--dsw-alias-state-error-primary, #f85149);
  --wsp-warn: var(--dsw-alias-state-warn-primary, #d29922);
  --wsp-surface: var(--dsw-alias-bg-layer-1, rgba(128, 128, 128, 0.04));
  --wsp-surface-2: var(--dsw-alias-bg-layer-2, rgba(128, 128, 128, 0.08));
  --wsp-surface-3: var(--dsw-alias-bg-layer-3, rgba(128, 128, 128, 0.12));
  --wsp-hover: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.1));
  --wsp-active: var(--dsw-alias-interactive-bg-active, rgba(128, 128, 128, 0.16));
  --wsp-card-shadow: var(--dsw-shadow-lv3, 0 2px 10px rgba(0, 0, 0, 0.10), 0 1px 2px rgba(0, 0, 0, 0.06));
  --wsp-radius: 8px;
  --wsp-radius-sm: 6px;
  --wsp-mono: var(--dsw-font-markdown-code-font-family, ui-monospace, SFMono-Regular, Menlo, monospace);
  display: flex; flex-direction: column; gap: 14px;
  width: 100%; max-width: 860px; min-width: 0;
  color: var(--wsp-text); -webkit-font-smoothing: antialiased;
}

.wsp-head { display: flex; flex-direction: column; gap: 12px; padding: 2px 0 2px; }
.wsp-title { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 18px; font-weight: 600; letter-spacing: -0.012em; line-height: 1.3; margin: 0; }
/* Project source addresses beside the settings title: two small pills plus the installed version. */
.wsp-srcs { display: inline-flex; align-items: center; gap: 5px; flex: none; }
.wsp-src { display: inline-flex; align-items: center; gap: 3px; height: 18px; padding: 0 7px; border: 1px solid var(--wsp-line); border-radius: 999px; background: var(--wsp-surface-3); font-size: 10.5px; font-weight: 500; line-height: 1; color: var(--wsp-muted); text-decoration: none; transition: color 150ms ease, background 150ms ease, border-color 150ms ease; }
.wsp-src svg { width: 11px; height: 11px; flex: none; opacity: 0.9; }
.wsp-src:hover { color: var(--wsp-text); background: var(--wsp-hover); border-color: var(--wsp-line-strong); }
.wsp-src:focus-visible { outline: 2px solid var(--wsp-accent); outline-offset: 1px; }
.wsp-ver { display: inline-flex; align-items: center; height: 18px; padding: 0 7px; border-radius: 999px; background: var(--wsp-surface-2); font-size: 10.5px; line-height: 1; color: var(--wsp-muted-2); font-variant-numeric: tabular-nums; }
.wsp-sub { font-size: 13px; line-height: 1.65; color: var(--wsp-muted); text-wrap: pretty; max-width: 72ch; margin: 0; }
.wsp-meta { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; font-size: 11.5px; color: var(--wsp-muted-2); }
.wsp-meta code { font-family: var(--wsp-mono); font-size: 11px; }
.wsp-sep { opacity: 0.45; }
.wsp-spacer { flex: 1; min-width: 6px; }

.wsp-badge { font-size: 10.5px; line-height: 1.6; padding: 0 7px; border-radius: 999px; border: 1px solid var(--wsp-line); color: var(--wsp-muted); white-space: nowrap; }
.wsp-badge-on { color: var(--wsp-success); border-color: color-mix(in srgb, var(--wsp-success) 40%, transparent); }
.wsp-badge-warn { color: var(--wsp-warn); border-color: color-mix(in srgb, var(--wsp-warn) 40%, transparent); }
.wsp-badge-off { opacity: 0.7; border-style: dashed; }
.wsp-dot { width: 7px; height: 7px; border-radius: 50%; flex: none; background: rgba(128, 128, 128, 0.4); }
.wsp-dot-on { background: var(--wsp-success); }
.wsp-dot-empty { background: var(--wsp-warn); }
.wsp-idx { font-size: 10.5px; font-variant-numeric: tabular-nums; color: var(--wsp-muted-2); min-width: 14px; text-align: right; }

/* ── cards: macOS-ish — soft radii, hairline border, a gentle lift ─────── */
.wsp-cards { display: flex; flex-direction: column; gap: 10px; }
.wsp-card {
  border: 1px solid var(--wsp-line);
  border-radius: 12px;
  background: var(--wsp-surface);
  box-shadow: 0 1px 1px rgba(0, 0, 0, 0.03);
  transition: box-shadow 190ms cubic-bezier(0.4, 0, 0.2, 1), border-color 150ms ease;
}
/* The whole collapsed card is the hover target: background and border follow the
   card's own 12px corners, instead of a second rounded box drawn inside it. */
.wsp-card:not(.wsp-card-open):hover { border-color: var(--wsp-line-strong); background: var(--wsp-surface-2); box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06); }
.wsp-card-open { border-color: var(--wsp-line-strong); box-shadow: 0 8px 24px rgba(0, 0, 0, 0.09), 0 1px 2px rgba(0, 0, 0, 0.04); }
/* Collapsing is the standard CSS accordion: a grid row that interpolates between 0fr and 1fr, with the item
   clipping its own overflow. One easing and one duration for both directions — the browser interpolates the
   row, so nothing here needs a measured height, a timer, or any scripting.

   The item must not carry padding or a border (that is what the inner box is for): padding cannot shrink, and
   12px + 14px + 1px was exactly the 27px the row used to stall at before the rest snapped away.

   overflow: hidden on the item plus min-height: 0 is what lets the row actually reach zero; the item is
   stretched by the grid, so its own child must be a plain block flow that keeps its natural height instead of
   being resized every frame (a flex container would squeeze its rows as the height falls). */
.wsp-card-body-wrap {
  display: grid;
  grid-template-rows: minmax(0, 0fr);
  overflow: hidden;
  visibility: hidden;
  transition: grid-template-rows 240ms ease, visibility 0s linear 240ms;
}
.wsp-card-open .wsp-card-body-wrap {
  grid-template-rows: minmax(0, 1fr);
  visibility: visible;
  transition: grid-template-rows 240ms ease, visibility 0s;
}
.wsp-chevron > svg, .wsp-chevron > span { transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1); }
.wsp-chevron[aria-expanded="true"] > svg, .wsp-chevron[aria-expanded="true"] > span { transform: rotate(90deg); }
.wsp-prefs { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; }
/* A store that could not be read, and the note left behind after the original was preserved. */
.wsp-alert { display: flex; flex-direction: column; gap: 4px; padding: 10px 12px; border-radius: 8px; font-size: 12px; line-height: 1.6; }
.wsp-alert strong { font-size: 12.5px; }
.wsp-alert code { font-family: var(--wsp-mono); font-size: 11px; word-break: break-all; }
.wsp-alert-reset { color: var(--wsp-warn, #d29922); border: 1px solid color-mix(in srgb, var(--wsp-warn, #d29922) 45%, transparent); background: color-mix(in srgb, var(--wsp-warn, #d29922) 12%, transparent); }
.wsp-alert-backed-up { color: var(--wsp-muted); border: 1px solid var(--wsp-line); background: var(--wsp-surface-2); }
.wsp-transfer { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
/* Import dialog: a source row, the text, then what was understood from it. */
.wsp-import { display: flex; flex-direction: column; gap: 12px; }
.wsp-import-source { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.wsp-import-file { display: none; }
/* Editor: a highlighted copy painted under a real textarea whose own text is transparent, so editing and
   colouring both work. The two layers must share font, padding and wrapping or the caret drifts. */
.wsp-import-editor { position: relative; border: 1px solid var(--wsp-line); border-radius: 8px; background: var(--wsp-surface-2); overflow: hidden; transition: border-color 150ms ease; }
.wsp-import-editor:focus-within { border-color: var(--wsp-accent); }
.wsp-import-modal .wsp-import-editor > pre, .wsp-import-modal .wsp-import-editor > textarea { margin: 0; padding: 10px 12px; border: 0; font-family: var(--wsp-mono); font-size: 11.5px; line-height: 1.6; white-space: pre-wrap; word-break: break-word; overflow-wrap: anywhere; tab-size: 2; }
.wsp-import-highlight { position: absolute; inset: 0; overflow: hidden; pointer-events: none; color: var(--wsp-muted); }
.wsp-import-text { position: relative; width: 100%; min-height: 132px; max-height: 260px; background: transparent; color: transparent; caret-color: var(--wsp-text); resize: none; display: block; }
.wsp-import-text::placeholder { color: var(--wsp-muted-2); }
.wsp-import-text:focus-visible { outline: none; }
/* JSON syntax colours. Keys must not borrow the brand token: in the default theme brand-primary IS the label
   colour, so keys would render exactly like plain text and the highlighting would be invisible. */
.wsp-json-key { color: var(--wsp-json-key); }
.wsp-json-string { color: var(--wsp-mode); }
.wsp-json-number { color: var(--wsp-success); }
.wsp-json-bool { color: var(--wsp-warn, #d29922); }
.wsp-json-null { color: var(--wsp-muted-2); }
.wsp-json-punct { color: var(--wsp-muted-2); }
.wsp-import-hint { font-size: 11.5px; color: var(--wsp-muted-2); }
.wsp-import-error { display: flex; align-items: center; gap: 6px; padding: 8px 10px; border-radius: 8px; font-size: 12px; color: var(--wsp-danger, #f85149); border: 1px solid color-mix(in srgb, var(--wsp-danger, #f85149) 40%, transparent); background: color-mix(in srgb, var(--wsp-danger, #f85149) 10%, transparent); }
.wsp-import-error svg { width: 14px; height: 14px; flex: none; }
.wsp-import-result { display: flex; flex-direction: column; gap: 10px; }
.wsp-import-preview { display: flex; flex-direction: column; gap: 4px; margin: 0; padding: 0 10px 0 0; list-style: none; max-height: 240px; overflow-y: auto; }
.wsp-import-preview li { display: flex; align-items: baseline; gap: 10px; padding: 7px 10px; border: 1px solid var(--wsp-line-soft); border-radius: 8px; background: var(--wsp-surface-2); font-size: 12px; }
.wsp-import-name { font-weight: 500; color: var(--wsp-text); }
.wsp-import-grow { flex: 1; }
.wsp-import-meta { color: var(--wsp-muted-2); font-size: 11.5px; font-variant-numeric: tabular-nums; }
.wsp-import-replace { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding-top: 2px; }
/* Scrollbars inside the dialog: thin, themed, and inset from the frame instead of hugging it. */
.wsp-import-modal * { scrollbar-width: thin; scrollbar-color: var(--wsp-line-strong) transparent; }
.wsp-import-modal ::-webkit-scrollbar { width: 8px; height: 8px; }
.wsp-import-modal ::-webkit-scrollbar-track { background: transparent; margin: 6px 0; }
.wsp-import-modal ::-webkit-scrollbar-thumb { background: var(--wsp-line-strong); border-radius: 999px; border: 2px solid transparent; background-clip: padding-box; }
.wsp-import-modal ::-webkit-scrollbar-thumb:hover { background: var(--wsp-muted-2); background-clip: padding-box; }
.wsp-import-content { padding-right: 14px; }
.wsp-prefs .wsp-switch-text { font-size: 12.5px; }
.wsp-row-head { display: flex; align-items: center; gap: 8px; padding: 9px 12px 3px; min-height: 44px; box-sizing: border-box; flex-wrap: wrap; border-radius: 12px 12px 0 0; }
/* 展开后的卡片：头部吸顶，保存按钮就在手边 */
.wsp-row-open { position: sticky; top: 0; z-index: 3; background: var(--wsp-surface); }
.wsp-row-switch { display: inline-flex; align-items: center; }
.wsp-row-switch .wsp-switch-text { display: none; }
.wsp-save-chip { height: 20px; padding: 0 9px; border: 1px solid color-mix(in srgb, var(--wsp-warn, #d29922) 45%, transparent); border-radius: 999px; background: color-mix(in srgb, var(--wsp-warn, #d29922) 14%, transparent); font: inherit; font-size: 11px; line-height: 1; color: var(--wsp-warn, #d29922); cursor: pointer; transition: background 150ms ease, border-color 150ms ease; }
.wsp-save-chip:hover { background: color-mix(in srgb, var(--wsp-warn, #d29922) 24%, transparent); border-color: color-mix(in srgb, var(--wsp-warn, #d29922) 65%, transparent); }
.wsp-save-chip:disabled { opacity: 0.6; cursor: default; }
.wsp-row-click { cursor: pointer; }
.wsp-row-click:focus-visible { outline: 2px solid var(--wsp-accent); outline-offset: -2px; }
.wsp-dragging { opacity: 0.55; }
.wsp-drop-before { box-shadow: 0 -2px 0 0 var(--wsp-accent); }
.wsp-drop-after { box-shadow: 0 2px 0 0 var(--wsp-accent); }
.wsp-chevron {
  flex: none; width: 22px; height: 22px; display: inline-flex; align-items: center; justify-content: center;
  border: 0; border-radius: 6px; background: transparent; color: var(--wsp-muted); cursor: pointer;
  transition: background 150ms ease, color 150ms ease;
}
.wsp-chevron:hover { background: var(--wsp-surface-2); color: var(--wsp-text); }
.wsp-chevron:active { cursor: grabbing; }
.wsp-chevron[draggable="true"] { cursor: grab; }
.wsp-chevron:focus-visible { outline: 2px solid var(--wsp-accent); outline-offset: 1px; }
.wsp-pname { font-size: 13px; font-weight: 600; letter-spacing: -0.005em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 220px; }
.wsp-chip { display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 9px; border: 1px solid var(--wsp-line); border-radius: 999px; font-size: 11.5px; line-height: 1; color: var(--wsp-muted); background: var(--wsp-surface-3); white-space: nowrap; font-variant-numeric: tabular-nums; }
.wsp-chip-on { color: var(--wsp-success); border-color: color-mix(in srgb, var(--wsp-success) 45%, transparent); background: color-mix(in srgb, var(--wsp-success) 14%, transparent); }
.wsp-chip-off { color: var(--wsp-muted-2); border-style: dashed; background: transparent; }
.wsp-chip-mode { color: var(--wsp-mode); border-color: color-mix(in srgb, var(--wsp-mode) 40%, transparent); background: color-mix(in srgb, var(--wsp-mode) 12%, transparent); }
.wsp-chip-mode-strong { color: var(--wsp-mode); border-color: color-mix(in srgb, var(--wsp-mode) 60%, transparent); background: color-mix(in srgb, var(--wsp-mode) 22%, transparent); font-weight: 500; }
.wsp-chip-warn { color: var(--wsp-warn, #d29922); border-color: color-mix(in srgb, var(--wsp-warn, #d29922) 45%, transparent); background: color-mix(in srgb, var(--wsp-warn, #d29922) 14%, transparent); }
/* The box that animates must be able to reach zero height, so padding and the top border live one level in:
   padding cannot shrink, and 12px + 14px + 1px is exactly the 27px the collapsing row used to stall at. */
.wsp-card-body { display: block; overflow: hidden; min-height: 0; padding: 0; border: 0; background: var(--wsp-surface); border-radius: 0 0 12px 12px; }
.wsp-card-body-inner { display: flex; flex-direction: column; gap: 12px; padding: 12px 14px 14px; border-top: 1px solid var(--wsp-line-soft); }
.wsp-search { display: flex; align-items: center; gap: 8px; }
.wsp-search > *:first-child { flex: 1; }
.wsp-conflict-notice { display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--wsp-warn); padding: 6px 9px; border: 1px solid color-mix(in srgb, var(--wsp-warn) 35%, transparent); border-radius: 8px; background: color-mix(in srgb, var(--wsp-warn) 8%, transparent); }
.wsp-kbd { font: inherit; font-size: 10.5px; line-height: 1.6; padding: 0 5px; border: 1px solid var(--wsp-line-strong); border-bottom-width: 2px; border-radius: 5px; color: var(--wsp-muted-2); }
.wsp-add-row {
  display: flex; align-items: center; justify-content: center; gap: 6px;
  padding: 11px; border: 1px dashed var(--wsp-line-strong); border-radius: 12px;
  color: var(--wsp-muted); font-size: 12.5px; cursor: pointer;
  transition: border-color 150ms ease, background 150ms ease, color 150ms ease;
}
.wsp-add-row:hover { border-color: var(--wsp-accent); color: var(--wsp-text); background: var(--wsp-surface); }
.wsp-add-row:focus-visible { outline: 2px solid var(--wsp-accent); outline-offset: 2px; }
.wsp-empty-card { border: 1px dashed var(--wsp-line-strong); border-radius: 12px; padding: 16px; text-align: center; color: var(--wsp-muted); font-size: 12px; display: flex; flex-direction: column; gap: 10px; align-items: center; }

/* ── fields ────────────────────────────────────────────────────────────── */
.wsp-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.wsp-field-row { display: flex; align-items: flex-end; gap: 8px; min-width: 0; }
.wsp-label { font-size: 11px; color: var(--wsp-muted); white-space: nowrap; }
.wsp-hint { font-size: 11px; line-height: 1.55; color: var(--wsp-muted-2); }
.wsp-warn { color: var(--wsp-warn); }
.wsp-sect-title { font-size: 11.5px; font-weight: 550; color: var(--wsp-muted); display: flex; align-items: center; gap: 6px; }
.wsp-group { display: flex; flex-direction: column; gap: 7px; padding: 9px 10px; border: 1px solid var(--wsp-line-soft); border-radius: var(--wsp-radius-sm); }
.wsp-input { width: 100%; box-sizing: border-box; padding: 6px 9px; border-radius: var(--wsp-radius-sm); border: 1px solid var(--wsp-line); background: var(--dsw-alias-bg-base, transparent); color: inherit; font: inherit; font-size: 12px; }
.wsp-input:focus-visible { outline: 2px solid var(--wsp-accent); outline-offset: -1px; }
.wsp-input-mono { font-family: var(--wsp-mono); font-size: 11.5px; }
.wsp-input-invalid { border-color: var(--wsp-danger); }
.wsp-select { padding: 5px 7px; border-radius: var(--wsp-radius-sm); border: 1px solid var(--wsp-line); background: var(--dsw-alias-bg-base, transparent); color: inherit; font: inherit; font-size: 12px; cursor: pointer; }
.wsp-select:focus-visible { outline: 2px solid var(--wsp-accent); outline-offset: -1px; }
/* ── scope rows: a segmented type switch plus a real picker ───────────── */
.wsp-scope-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0; }
.wsp-scope-row > span { flex: 1 1 190px; min-width: 0; }
.wsp-kind { display: inline-flex; flex: none; gap: 4px; }
.wsp-picker {
  width: 100%; min-width: 0; box-sizing: border-box;
  display: inline-flex; align-items: center; gap: 7px;
  padding: 6px 9px; border: 1px solid var(--wsp-line); border-radius: 7px;
  background: var(--dsw-alias-bg-layer-2, transparent); color: inherit;
  font: inherit; font-size: 12px; text-align: left; cursor: pointer;
  transition: border-color 150ms ease, background 150ms ease, box-shadow 150ms ease;
}
.wsp-picker:hover { border-color: var(--wsp-line-strong); background: var(--wsp-surface-2); }
.wsp-picker:focus-visible { outline: 2px solid var(--wsp-accent); outline-offset: -1px; }
.wsp-picker-empty { color: var(--wsp-muted-2); }
.wsp-picker-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wsp-scope-value { flex: 1 1 200px; }
.wsp-scope-match { flex: none; width: 96px; }
.wsp-scope-context { flex-basis: 100%; font-size: 10.5px; color: var(--wsp-muted-2); font-family: var(--wsp-mono); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding-left: 2px; }
.wsp-icon-btn { border: 1px solid transparent; background: transparent; color: var(--wsp-muted); border-radius: 6px; cursor: pointer; padding: 4px 6px; min-width: 28px; min-height: 28px; justify-content: center; display: inline-flex; align-items: center; gap: 4px; font: inherit; font-size: 11.5px; line-height: 1.2; }
.wsp-icon-btn:hover { background: var(--wsp-surface-2); color: var(--wsp-text); }
.wsp-icon-btn:focus-visible { outline: 2px solid var(--wsp-accent); outline-offset: 1px; }
.wsp-icon-btn:disabled { opacity: 0.4; cursor: default; }
.wsp-icon-btn-danger:hover { color: var(--wsp-danger); background: var(--dsw-alias-interactive-bg-hover-danger, rgba(248, 81, 73, 0.1)); }

/* ── switch ────────────────────────────────────────────────────────────── */
/* The Preferences section on the plugin's own page in the Plugins panel. It is not inside .wsp-app, so
   it carries the token scope itself (see the root selector above); otherwise var(--wsp-success) on a
   checked track resolves to nothing and the switch reads as a white dot on transparent. */
.wsp-plugin-config { display: flex; flex-direction: column; gap: 10px; max-width: none; width: auto; padding: 14px 16px; border: 1px solid var(--wsp-line); border-radius: 12px; background: var(--wsp-surface); }
.wsp-plugin-config-head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.wsp-plugin-config-title { font-size: 14px; font-weight: 600; color: var(--wsp-text); }
.wsp-plugin-config-note { font-size: 11px; color: var(--wsp-muted-2); }
.wsp-plugin-config-desc { margin: 0; font-size: 12px; line-height: 1.7; color: var(--wsp-muted); text-wrap: pretty; max-width: 76ch; }
.wsp-plugin-config-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 2px 26px; }
.wsp-plugin-config-grid .wsp-switch { justify-content: flex-start; gap: 9px; padding: 7px 0; border-top: 1px solid var(--wsp-line-soft); }
.wsp-plugin-config-grid .wsp-switch:first-child { border-top: 0; }
.wsp-plugin-config-grid .wsp-switch-text { font-size: 12.5px; }
.wsp-plugin-config-status { font-size: 11.5px; color: var(--wsp-muted); }
.wsp-plugin-config-status.is-error { color: var(--wsp-danger); }

.wsp-switch { display: inline-flex; align-items: center; gap: 7px; cursor: pointer; user-select: none; }
.wsp-switch input { position: absolute; opacity: 0; width: 0; height: 0; }
.wsp-switch-track { position: relative; width: 30px; height: 18px; border-radius: 999px; background: rgba(128, 128, 128, 0.3); transition: background 150ms ease; flex: none; }
.wsp-switch-track::after { content: ""; position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25); transition: transform 150ms ease; }
.wsp-switch input:checked + .wsp-switch-track { background: var(--wsp-success); }
.wsp-switch input:checked + .wsp-switch-track::after { transform: translateX(12px); }
.wsp-switch input:focus-visible + .wsp-switch-track { outline: 2px solid var(--wsp-accent); outline-offset: 2px; }
.wsp-sr-only {
  position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0;
  overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0;
}
.wsp-switch-text { font-size: 11.5px; color: var(--wsp-muted); }

/* ── editor / preview ──────────────────────────────────────────────────── */
.wsp-editor { border: 1px solid var(--wsp-line); border-radius: var(--wsp-radius-sm); background: var(--dsw-alias-bg-base, transparent); overflow: hidden; }
.wsp-textarea { display: block; width: 100%; box-sizing: border-box; min-height: 240px; max-height: 46vh; resize: vertical; padding: 11px 12px; border: 0; outline: none; background: transparent; color: inherit; font-family: var(--wsp-mono); font-size: 12.5px; line-height: 1.7; tab-size: 2; }
.wsp-textarea::placeholder { color: var(--wsp-muted-2); }
.wsp-textarea:focus-visible { box-shadow: inset 0 0 0 2px var(--wsp-accent); }
.wsp-preview { min-height: 240px; max-height: 46vh; overflow: auto; padding: 11px 13px; font-size: 13px; line-height: 1.7; }
.wsp-preview-empty { color: var(--wsp-muted-2); font-size: 12px; }

/* ── footer / status / tuning ──────────────────────────────────────────── */
.wsp-foot { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; border-top: 1px solid var(--wsp-line-soft); padding-top: 10px; }
.wsp-caption { font-size: 11px; color: var(--wsp-muted-2); font-variant-numeric: tabular-nums; }
.wsp-actions { display: flex; align-items: center; gap: 8px; margin-left: auto; }
.wsp-tune-fields { display: flex; flex-direction: column; gap: 9px; }
.wsp-proposal { border: 1px dashed var(--wsp-line-strong); border-radius: var(--wsp-radius-sm); padding: 10px 11px; display: flex; flex-direction: column; gap: 8px; }
.wsp-proposal-body { max-height: 32vh; overflow: auto; font-size: 12.5px; line-height: 1.7; border-top: 1px solid var(--wsp-line-soft); padding-top: 8px; }
/* Menus portal to <body>: global on purpose, and widened — the default card is
   far too narrow for "N 次对话 · id · 4 小时前" beside a title. */
.wsp-menu { min-width: 460px !important; max-width: min(600px, 92vw) !important; }
.wsp-opt-turns { color: var(--wsp-muted); }
.wsp-menu-tip { display: inline-block; max-width: 320px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; vertical-align: bottom; }
.wsp-opt { display: flex; align-items: center; gap: 8px; width: 100%; min-width: 0; }
.wsp-opt-text { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wsp-opt-owner { flex: none; font-size: 10.5px; color: var(--wsp-warn); }
.wsp-opt-id { flex: none; font-family: var(--wsp-mono); font-size: 10.5px; color: var(--wsp-muted-2); padding-left: 10px; }
.wsp-skeleton { display: inline-block; border-radius: 6px; background: var(--wsp-surface-2); }
.wsp-skeleton-chevron { width: 22px; height: 22px; }
.wsp-skeleton-name { width: 120px; height: 13px; }
.wsp-skeleton-chip { width: 180px; height: 12px; margin-left: auto; }
@keyframes wsp-pulse { 0%, 100% { opacity: 1 } 50% { opacity: 0.55 } }
.wsp-skeleton { animation: wsp-pulse 1.4s ease-in-out infinite; }
/* The scope line belongs to the collapsed card, so it collapses in the opposite direction from the body and
   over the same span. Without this it appeared and vanished in a single frame, which made the whole card jump
   by its height (34px plus the header's spacing) the instant a card was opened or closed. */
.wsp-scope-lines {
  display: grid;
  grid-template-rows: minmax(0, 1fr);
  overflow: hidden;
  visibility: visible;
  transition: grid-template-rows 240ms ease, visibility 0s;
}
.wsp-card-open .wsp-scope-lines {
  grid-template-rows: minmax(0, 0fr);
  visibility: hidden;
  transition: grid-template-rows 240ms ease, visibility 0s linear 240ms;
}
.wsp-scope-lines > .wsp-scope-inner { min-height: 0; display: flex; flex-direction: column; gap: 4px; padding: 0 12px 10px 40px; }
.wsp-scope-line { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; min-width: 0; }
.wsp-scope-label { flex: none; font-size: 10.5px; color: var(--wsp-muted-2); }
/* The dialog portals to <body>, so these rules are global on purpose and carry
   their own copies of the plugin variables (the scoped ones do not reach it). */
.wsp-chat-modal {
  --wsp-line: var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.25));
  --wsp-line-soft: rgba(128, 128, 128, 0.14);
  --wsp-text: var(--dsw-alias-label-primary, inherit);
  --wsp-muted-2: var(--dsw-alias-label-caption, rgba(128, 128, 128, 0.62));
  --wsp-success: var(--dsw-alias-state-success-primary, #3fb950);
  --wsp-surface-2: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.08));
  --wsp-mono: var(--dsw-font-markdown-code-font-family, ui-monospace, Menlo, monospace);
  width: min(980px, 94vw) !important;
  max-width: min(980px, 94vw) !important;
}
.wsp-chat-content { max-width: none !important; width: 100% !important; }
/* Fill the seat the shell hands us, the way dsh-context does (flex-1 + min-w-0); the column
   inside centres itself with auto margins. Widths are relative: no pixel caps. */
/* The seat is full width; the page keeps 80% of it and centres (narrow screens below use it all). */
.wsp-view { display: flex; flex-direction: column; overflow: auto; height: 100%; box-sizing: border-box; padding: 2.5% 2% 4%; flex: 0 1 auto; width: 90%; min-width: 0; max-width: none; margin-inline: auto; align-self: stretch; }
/* Inside the sidebar pane the column is narrow already: use all of it. */
.wsp-view[data-host="sidebar"] { width: 100%; }
/* Fluid column: it fills the conversation panel and only caps on very wide windows. */
.wsp-shell { display: flex; flex-direction: column; gap: 20px; width: 100%; max-width: none; margin-inline: auto; }
/* The manage panel reuses the settings component; centre it and let it fill the column. */
.wsp-panel-area > * { width: 100%; max-width: none; margin-inline: auto; box-sizing: border-box; }
/* The manage panel reuses the settings page: keep its chrome out of the tab, which has its own
   header, so the reader sees one short line instead of two overlapping descriptions. */
/* The manage panel reuses the settings component: its own heading and description would repeat
   the tab's, but its counts and store path are the useful part and stay. */
.wsp-panel-area .wsp-title, .wsp-panel-area .wsp-sub { display: none; }
.wsp-view-head { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
.wsp-view-headtext { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.wsp-view-title { margin: 0; font-size: 18px; font-weight: 600; line-height: 1.3; color: var(--wsp-text); }
.wsp-view-lead { margin: 0; font-size: 13px; line-height: 1.6; color: var(--wsp-muted); max-width: 68ch; }
.wsp-view-headactions { margin-left: auto; display: flex; align-items: center; gap: 10px; }
/* Tabs live on top, and the active one is a colour + underline (ux: Active State). */
.wsp-tabs { display: inline-flex; align-items: stretch; gap: 3px; height: 28px; padding: 0 3px; box-sizing: border-box; border: 1px solid var(--wsp-line); border-radius: 10px; background: rgba(128, 128, 128, 0.12); }
.wsp-tab { display: inline-flex; align-items: center; padding: 0 12px; border: 0; border-radius: 8px; background: transparent; font: inherit; font-size: 12.5px; color: var(--wsp-muted); cursor: pointer; transition: background 150ms ease, color 150ms ease, box-shadow 150ms ease; }
.wsp-tab:hover { color: var(--wsp-text); background: var(--wsp-hover); }
.wsp-tab:focus-visible { outline: 2px solid var(--wsp-accent); outline-offset: 2px; }
.wsp-tab-on { background: var(--wsp-surface); color: var(--wsp-text); font-weight: 600; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12), 0 2px 8px rgba(0, 0, 0, 0.08); }
/* Enter transitions: opacity + a 4px lift only, so nothing reflows and there is no flash.
   Each tab renders its own keyed panel, so the animation replays on every switch.

   They fill backwards, never with fill-mode both. A filled animation keeps applying its last keyframe, and a
   transform keyframe that ends at transform: none still leaves an identity matrix — which counts as a
   transform. Any transform other than none makes that element the containing block for position: fixed
   descendants, and the UI kit's tooltips are exactly that: fixed bubbles. With fill-mode both, every tooltip
   opened inside the view or the sidebar card was positioned against the panel instead of the viewport. */
.wsp-panel-area { display: flex; flex-direction: column; gap: 16px; animation: wsp-enter 260ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.wsp-shell > .wsp-view-head, .wsp-shell > .wsp-tabs { animation: wsp-enter 200ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
@keyframes wsp-enter { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }

/* Reading something: a hairline bar at the top of the column, and the icon turns. */
.wsp-progress { position: relative; height: 2px; margin: -6px 0 2px; border-radius: 999px; overflow: hidden; background: var(--wsp-line-soft); }
.wsp-progress-bar { position: absolute; inset: 0 auto 0 0; width: 40%; border-radius: 999px; background: var(--wsp-accent); animation: wsp-slide 1100ms ease-in-out infinite; }
@keyframes wsp-slide { 0% { transform: translateX(-100%); } 100% { transform: translateX(250%); } }
.wsp-spin { animation: wsp-rotate 900ms linear infinite; }
@keyframes wsp-rotate { to { transform: rotate(360deg); } }
.wsp-card-panel { display: flex; flex-direction: column; gap: 14px; padding: 0 20px 20px; border: 1px solid var(--wsp-line); border-radius: 16px; background: var(--wsp-surface); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05), 0 8px 24px rgba(0, 0, 0, 0.06); overflow: hidden; transition: box-shadow 200ms ease, border-color 200ms ease; }
.wsp-card-panel:hover { border-color: var(--wsp-line-strong); box-shadow: 0 2px 4px rgba(0, 0, 0, 0.06), 0 12px 28px rgba(0, 0, 0, 0.09); }
.wsp-card-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin: 0 -20px; padding: 14px 20px; border-bottom: 1px solid var(--wsp-line-soft); }
.wsp-card-title { margin: 0; font-size: 14.5px; font-weight: 600; color: var(--wsp-text); }
.wsp-card-title::before { content: ''; display: inline-block; width: 3px; height: 13px; margin-right: 8px; border-radius: 2px; background: var(--wsp-accent); vertical-align: -1px; }
.wsp-card-meta { font-size: 11.5px; color: var(--wsp-muted-2); font-variant-numeric: tabular-nums; }
.wsp-card-note { margin: 0; font-size: 12.5px; line-height: 1.7; color: var(--wsp-muted); width: 100%; max-width: none; }
.wsp-grow { flex: 1 1 auto; }
.wsp-tags { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.wsp-prose { font-size: 13px; line-height: 1.75; color: var(--wsp-text); width: 100%; max-width: none; }
.wsp-prose-scroll { padding-right: 4px; }
.wsp-source { margin: 0; padding: 14px 16px; border: 1px solid var(--wsp-line-soft); border-radius: 10px; background: var(--wsp-surface-3); font-family: var(--dsw-font-markdown-code-font-family, ui-monospace, monospace); font-size: 12px; line-height: 1.7; color: var(--wsp-text); white-space: pre-wrap; word-break: break-word; }
.wsp-switch { display: flex; align-items: center; gap: 2px; padding: 2px; border: 1px solid var(--wsp-line); border-radius: 9px; background: var(--wsp-surface); }
.wsp-switch-item { border: 0; border-radius: 7px; background: none; font: inherit; font-size: 12px; padding: 3px 10px; color: var(--wsp-muted); cursor: pointer; transition: background 150ms ease, color 150ms ease; }
.wsp-switch-item:hover { color: var(--wsp-text); }
.wsp-switch-on { background: var(--wsp-surface-3); color: var(--wsp-text); box-shadow: var(--wsp-card-shadow); font-weight: 500; }
.wsp-form { display: flex; flex-direction: column; gap: 14px; }
.wsp-field { display: flex; flex-direction: column; gap: 6px; }
.wsp-field-label { font-size: 12px; font-weight: 500; color: var(--wsp-muted); }
.wsp-field-hint { font-size: 12px; color: var(--wsp-muted-2); }
.wsp-seg { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.wsp-form-text { width: 100%; min-height: 280px; resize: vertical; box-sizing: border-box; padding: 12px 14px; border: 1px solid var(--wsp-line); border-radius: 10px; font-family: var(--dsw-font-markdown-code-font-family, ui-monospace, monospace); font-size: 12.5px; line-height: 1.7; color: var(--wsp-text); background: var(--wsp-surface); transition: border-color 150ms ease; }
.wsp-form-text:focus-visible { outline: 2px solid var(--wsp-accent); outline-offset: 1px; }
.wsp-form-actions { display: flex; align-items: center; gap: 8px; }
.wsp-alert { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border: 1px solid color-mix(in srgb, var(--wsp-danger, #f85149) 40%, transparent); border-radius: 10px; font-size: 12.5px; color: var(--wsp-text); background: color-mix(in srgb, var(--wsp-danger, #f85149) 8%, transparent); box-sizing: border-box; }
.wsp-skel { display: flex; flex-direction: column; gap: 10px; }
.wsp-skel-line { height: 12px; border-radius: 6px; background: var(--wsp-surface-2); animation: wsp-pulse 1.4s ease-in-out infinite; }
@keyframes wsp-pulse { 0%, 100% { opacity: 0.55; } 50% { opacity: 1; } }
.wsp-view button, .wsp-view [role="button"] { cursor: pointer; }
.wsp-view textarea, .wsp-view input { cursor: text; }
@media (max-width: 640px) {
  .wsp-view { padding: 16px 14px 24px; gap: 14px; }
  .wsp-view-head { flex-direction: column; align-items: stretch; gap: 10px; }
  .wsp-view-headactions { margin-left: 0; justify-content: space-between; }
  .wsp-view-lead { font-size: 12.5px; }
  .wsp-tabs { overflow-x: auto; padding-bottom: 0; }
  .wsp-tab { flex: none; padding: 6px 14px 7px; }
  .wsp-shell { gap: 16px; }
  .wsp-view { width: 100%; padding: 4% 3% 6%; }
  .wsp-card-panel { padding: 0 14px 16px; border-radius: 14px; }
  .wsp-card-head { margin: 0 -14px; padding: 12px 14px; }
  .wsp-card-title { font-size: 14px; }
  .wsp-card-note, .wsp-prose { max-width: none; }
  .wsp-form-text { min-height: 200px; font-size: 12px; }
  .wsp-form-actions { flex-wrap: wrap; }
}
@media (prefers-reduced-motion: reduce) {
  .wsp-skel-line, .wsp-panel-area, .wsp-shell > .wsp-view-head, .wsp-shell > .wsp-tabs { animation: none; }
  .wsp-tab, .wsp-card-panel, .wsp-form-text, .wsp-switch-item { transition: none; }
  .wsp-spin { animation: none; }
  .wsp-progress-bar { animation: none; width: 100%; }
  .wsp-card-body-wrap, .wsp-card-open .wsp-card-body-wrap { transition: none; }
}
.wsp-md { display: flex; flex-direction: column; gap: 6px; }
.wsp-md-fallback { display: flex; flex-direction: column; gap: 4px; }
.wsp-md-note { font-size: 10.5px; color: var(--wsp-warn, #d29922); }
.wsp-plain { margin: 0; font-family: var(--wsp-mono, ui-monospace, Menlo, monospace); font-size: 11.5px; white-space: pre-wrap; overflow-wrap: anywhere; }
/* A clipped message says so on its own row, behind a dashed rule, instead of running into the
   prose — and carries the action that fixes it. */
.wsp-trunc { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: 10px; padding-top: 8px; border-top: 1px dashed var(--wsp-line); font-size: 11.5px; color: var(--wsp-muted); }
.wsp-trunc svg { flex: none; opacity: 0.8; color: var(--wsp-warn, #d29922); }
.wsp-trunc-text { min-width: 0; }
.wsp-trunc-quiet svg { display: none; }
.wsp-trunc .wsp-expand-btn { margin-top: 0; margin-left: auto; }
/* Expanding a clipped message: a pill, so it reads as an action and not as prose with an
   underline. Visible surface at rest, darker on hover, ring on keyboard focus. */
.wsp-expand-btn {
  align-self: flex-start; display: inline-flex; align-items: center; gap: 4px;
  height: 24px; padding: 0 10px 0 8px; margin-top: 2px;
  border: 1px solid var(--wsp-line); border-radius: 999px; background: var(--wsp-surface-2);
  font: inherit; font-size: 11.5px; line-height: 1; color: var(--wsp-muted); cursor: pointer;
  transition: color 150ms ease, background 150ms ease, border-color 150ms ease;
}
.wsp-expand-btn:hover { color: var(--wsp-text); background: var(--wsp-hover); border-color: var(--wsp-line-strong); }
.wsp-expand-btn:focus-visible { outline: 2px solid var(--wsp-accent); outline-offset: 1px; }
.wsp-expand-btn:disabled { opacity: 0.6; cursor: default; }
.wsp-expand-btn svg { flex: none; opacity: 0.75; }
.wsp-msg-mine .wsp-expand-btn { align-self: flex-end; }
.wsp-chat {
  display: flex; flex-direction: column; gap: 16px;
  max-height: 64vh; overflow: auto; padding: 6px 4px;
}
.wsp-msg { display: flex; align-items: flex-start; gap: 10px; }
.wsp-msg-mine { flex-direction: row-reverse; }
.wsp-avatar {
  flex: none; width: 32px; height: 32px; border-radius: 9px;
  display: inline-flex; align-items: center; justify-content: center;
  background: var(--wsp-surface-2); color: var(--wsp-muted-2);
}
.wsp-msg-mine .wsp-avatar { background: color-mix(in srgb, var(--wsp-success) 26%, transparent); color: var(--wsp-text); }
.wsp-msg-col { display: flex; flex-direction: column; gap: 3px; max-width: 74%; min-width: 0; }
.wsp-msg-mine .wsp-msg-col { align-items: flex-end; }
.wsp-msg-who { font-size: 10.5px; color: var(--wsp-muted-2); padding: 0 4px; }
.wsp-bubble {
  position: relative; padding: 9px 12px; border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2, rgba(128, 128, 128, 0.06));
  border: 1px solid var(--wsp-line-soft); color: var(--wsp-text);
  font-size: 12.5px; line-height: 1.65; max-width: 100%; overflow-wrap: anywhere;
}
.wsp-bubble::before {
  content: ''; position: absolute; top: 13px; left: -5px; width: 9px; height: 9px;
  background: inherit; border-left: 1px solid var(--wsp-line-soft); border-bottom: 1px solid var(--wsp-line-soft);
  transform: rotate(45deg);
}
.wsp-bubble-mine {
  background: color-mix(in srgb, var(--wsp-success) 20%, var(--dsw-alias-bg-layer-2, #fff));
  border-color: color-mix(in srgb, var(--wsp-success) 34%, transparent);
}
.wsp-msg-mine .wsp-bubble::before {
  left: auto; right: -5px; border-left: 0; border-bottom: 0;
  border-right: 1px solid color-mix(in srgb, var(--wsp-success) 34%, transparent);
  border-top: 1px solid color-mix(in srgb, var(--wsp-success) 34%, transparent);
}
/* Markdown inside a bubble should read like a message, not a document. */
.wsp-bubble > *:first-child { margin-top: 0 !important; }
.wsp-bubble > *:last-child { margin-bottom: 0 !important; }
.wsp-bubble p { margin: 0 0 6px; }
.wsp-bubble h1, .wsp-bubble h2, .wsp-bubble h3, .wsp-bubble h4 { font-size: 13px; font-weight: 600; margin: 8px 0 4px; }
.wsp-bubble ul, .wsp-bubble ol { margin: 0 0 6px; padding-left: 18px; }
.wsp-bubble li { margin: 2px 0; }
.wsp-bubble pre { max-width: 100%; overflow: auto; margin: 6px 0; }
.wsp-bubble code { font-family: var(--wsp-mono); font-size: 11.5px; }
.wsp-bubble blockquote { margin: 6px 0; padding-left: 8px; border-left: 2px solid var(--wsp-line-soft); color: var(--wsp-muted-2); }
.wsp-bubble table { border-collapse: collapse; font-size: 11.5px; }
.wsp-bubble th, .wsp-bubble td { border: 1px solid var(--wsp-line-soft); padding: 2px 6px; }
.wsp-status { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--wsp-muted); }
.wsp-status-ok { color: var(--wsp-success); }
.wsp-status-err { color: var(--wsp-danger); }
.wsp-status svg { flex: none; }

@media (prefers-reduced-motion: reduce) {
  [data-plugin="dsh-agent-persona"] * { transition: none !important; }
}

.wsp-versions { display: flex; flex-direction: column; gap: 12px; max-height: 58vh; }
.wsp-versions-list { display: flex; flex-direction: row; gap: 8px; overflow-x: auto; padding-bottom: 4px; }
.wsp-version-row { display: flex; flex-direction: column; gap: 2px; text-align: left; min-width: 150px; max-width: 150px; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--wsp-line); background: transparent; color: inherit; cursor: pointer; font: inherit; }
.wsp-version-row:hover { border-color: var(--wsp-line-strong); }
.wsp-version-row.is-active { border-color: var(--dsw-alias-brand-primary, #4f8cff); background: var(--dsw-alias-bg-l2, rgba(79, 140, 255, 0.08)); }
.wsp-version-title { font-size: 13px; font-weight: 600; }
.wsp-version-meta { font-size: 11px; opacity: 0.72; font-variant-numeric: tabular-nums; }
.wsp-version-preview { font-size: 11px; opacity: 0.6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.wsp-version-hash { font-family: var(--wsp-mono, ui-monospace, SFMono-Regular, Menlo, monospace); font-size: 11px; opacity: 0.55; }
.wsp-versions-diff { display: flex; flex-direction: column; gap: 8px; min-width: 0; overflow: hidden; }
.wsp-diff-head { font-size: 12px; opacity: 0.75; font-variant-numeric: tabular-nums; }
.wsp-diff-body { overflow: auto; border: 1px solid var(--wsp-line); border-radius: 8px; padding: 8px 0; background: var(--wsp-line-soft); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; line-height: 1.55; }
.wsp-diff-line { padding: 0 10px; white-space: pre-wrap; word-break: break-word; }
.wsp-diff-add { background: rgba(46, 160, 67, 0.16); }
.wsp-diff-del { background: rgba(248, 81, 73, 0.14); }
.wsp-diff-skip { padding: 2px 10px; opacity: 0.5; font-size: 11px; }
`

    let styleElement
    /**
     * Create the stylesheet once per page. The cached node has to be forgotten when its owner removes it:
     * a plugin re-applied after a reload kept handing out the detached element, so the page rendered
     * unstyled with the <style> sitting in the DOM of nothing.
     */
    const injectStyles = () => {
      if (styleElement !== undefined && styleElement.isConnected) return styleElement
      if (styleElement !== undefined) styleElement.remove()
      styleElement = document.createElement('style')
      styleElement.setAttribute('data-dsh-agent-persona', '')
      styleElement.textContent = CSS
      document.head.appendChild(styleElement)
      return styleElement
    }

    /**
     * Renders one message with the conversation's own component, and contains a
     * failure: a render error degrades that message to plain text instead of taking
     * the settings entry down (the slot boundary abdicates the cell on an uncaught
     * error, and one odd message must not cost the page).
     */
    class SafeMarkdown extends React.Component {
      constructor(props) {
        super(props === undefined || props === null ? {} : props)
        this.state = { failed: false, reason: undefined }
      }

      static getDerivedStateFromError() {
        return { failed: true }
      }

      componentDidCatch(error) {
        // eslint-disable-next-line no-console
        console.warn('[agent-persona] message markdown failed to render; showing plain text', error)
        // Through state, not an instance field: the fallback was already rendered by the
        // time this runs, so an instance field never reaches the screen (the note said
        // 原因未知 for exactly that reason).
        this.setState({ reason: String((error && error.message) || error).slice(0, 220) })
      }

      render() {
        const text = typeof this.props.text === 'string' ? this.props.text : ''
        if (this.state.failed) {
          return h('div', { className: 'wsp-md-fallback' }, [
            h('div', { className: 'wsp-md-note', key: 'n' }, `这条消息没能按 Markdown 渲染（${this.state.reason ?? '原因未知'}），下面是原文：`),
            h('pre', { className: 'wsp-plain', key: 'p' }, text),
          ])
        }
        // The transcript's component is not exported to plugins, so the
        // dialog uses the kit's document renderer and hands it transcript-safe text:
        // tag-shaped prose is escaped, real HTML and code are left alone.
        // The chrome labels are part of the API: the renderer reads `labels.code` for
        // every code block, and without them it throws ("Cannot read properties of
        // undefined (reading code)") on exactly the messages that contain a fence.
        return h(MarkdownText, { text, labels: { code: { copyLabel: '复制', copiedLabel: '已复制' }, footnotes: '' } })
      }
    }

    /**
     * React reports a missing element type only as minified error #130 with no name,
     * and the slot boundary then swallows the whole entry. Checking the elements this
     * file renders turns that into a named error, which our own render guard shows in
     * place of the page.
     */
    const verifyElements = () => {
      const table = {
        Button, DisclosureRow, Input, MarkdownText, Menu, Modal, Pill, Toast, Tooltip,
        Badge, Dot, Switch, SafeMarkdown, WorkspacePersonaSection,
        IconAgentPresetOutline16, IconBrowseOutline16, IconCheckOutline14, IconChevronDownOutline14,
        IconChevronRightOutline14, IconChevronUpOutline14, IconCloseOutline16, IconEditOutline16,
        IconEllipsisOutline16, IconEnhanceOutline16, IconFolderOpen16, IconListPenOutline16,
        IconPersonalizationOutline16, IconPlusOutline16, IconTrashOutline16, IconUserOutline16,
        IconWarningOutline16,
      }
      const missing = Object.entries(table).filter(([, value]) => value === undefined).map(([name]) => name)
      if (missing.length > 0) throw new Error(`UI 组件缺失（宿主组件库没有导出）：${missing.join('、')}`)
    }

    /** Captured while the plugin applies — slot inject props are not guaranteed. */
    let capturedApi

    const apiOf = (props) => (props !== undefined && props !== null && props.api !== undefined ? props.api : capturedApi)

    /** `{ok:true,value}` / `{ok:false,error}`; a host failure arrives as `{error}`. */
    const unwrapEnvelope = (raw) => {
      if (raw !== null && typeof raw === 'object' && 'ok' in raw) {
        if (raw.ok === false) {
          const error = raw.error
          throw new Error(typeof error === 'string' ? error : String((error && (error.message || error.code)) || '远程调用失败'))
        }
        return raw.value
      }
      if (raw !== null && typeof raw === 'object' && 'error' in raw) {
        const error = raw.error
        throw new Error(typeof error === 'string' ? error : String((error && (error.message || error.code)) || '远程调用失败'))
      }
      return raw
    }

    /**
     * The「人设」tab of the conversation page: the persona this session uses, its text as
     * Markdown (editable, saved straight into the store) and the system prompt the session
     * last sent, read from its own log.
     */
    /** The persona page as it appears inside the sidebar plugin's right pane. */
    /**
     * The session this view is showing, from whichever seat it was mounted in. The conversation slot passes
     * `sessionId` (or a `session` object); the sidebar plugin passes a `scope` — its `TabComponentProps` has
     * `ctx` / `store` / `scope` / `tab` and no session id of its own, so a view that only looked at the slot
     * props could never work in the sidebar.
     */
    const sessionIdOf = (props) => {
      const id = props?.sessionId ?? props?.session?.id ?? props?.scope?.sessionId
      return typeof id === 'string' && id !== '' ? id : null
    }

    const SidebarPersonaView = (props) => h(PersonaView, { ...props, host: 'sidebar' })

    class PersonaView extends React.Component {
      constructor(props) {
        super(props === undefined || props === null ? {} : props)
        this.state = { loading: true, data: null, error: '', busy: '', draft: null, editing: false, copied: false, tab: 'persona', promptView: 'render' }
      }

      componentDidMount() {
        void this.load()
      }

      /**
       * A sidebar tab stays mounted while the reader moves between sessions, so the view has to follow the
       * session it is showing; otherwise it keeps rendering the one it was first opened for.
       */
      componentDidUpdate(previous) {
        if (this.sessionId() !== sessionIdOf(previous)) {
          void this.load()
          return
        }
        // A finished turn may have produced a new system prompt while the tab stayed open. Reload so
        // 「提示词」 is current; skip while the inline editor is open so typing is never clobbered.
        if (previous.running === true && this.props.running === false && this.state.editing !== true) void this.load()
      }

      sessionId() {
        return sessionIdOf(this.props)
      }

      async load() {
        const api = apiOf(this.props)
        const sessionId = this.sessionId()
        if (api === undefined || typeof api.sessionPrompt !== 'function') {
          this.setState({ loading: false, error: '远程服务还没就绪，稍后重试' })
          return
        }
        if (sessionId === null) {
          this.setState({ loading: false, error: '这个视图没有拿到会话 id' })
          return
        }
        this.setState({ busy: 'load', error: '' })
        try {
          const data = unwrapEnvelope(await api.sessionPrompt({ id: sessionId }))
          this.setState({
            loading: false,
            busy: '',
            data,
            draft: data?.persona === null || data?.persona === undefined
              ? null
              : {
                name: data.persona.name,
                text: data.persona.text,
                mode: data.persona.mode,
                // The card's own switch edits this, so it has to be in the draft: without it the
                // switch looked inert (no dirty state) and saving wrote the old value back.
                fallback: data.persona.fallback === true,
              },
          })
        } catch (error) {
          this.setState({ loading: false, busy: '', error: String((error && error.message) || error) })
        }
      }

      async save() {
        const api = apiOf(this.props)
        const { data, draft } = this.state
        if (api === undefined || data?.persona === null || draft === null) return
        this.setState({ busy: 'save', error: '' })
        try {
          unwrapEnvelope(await api.savePersona({
            id: data.persona.id,
            name: draft.name,
            enabled: data.persona.enabled,
            fallback: draft.fallback === true,
            mode: draft.mode,
            text: draft.text,
            targets: data.persona.targets ?? [],
          }))
          await this.load()
          this.setState({ busy: '', error: '' })
        } catch (error) {
          this.setState({ busy: '', error: String((error && error.message) || error) })
        }
      }

      async copyPrompt() {
        const prompt = this.state.data?.prompt ?? ''
        if (prompt === '') return
        try {
          await navigator.clipboard.writeText(prompt)
          this.setState({ copied: true })
          setTimeout(() => this.setState({ copied: false }), 1600)
        } catch (error) {
          this.setState({ error: `复制失败：${String((error && error.message) || error)}` })
        }
      }

      patch(patch) {
        this.setState((previous) => ({ draft: { ...previous.draft, ...patch } }))
      }

      render() {
        const { data, draft, error, busy, loading, editing, copied, tab, promptView } = this.state
        const persona = data?.persona ?? null
        const dirty = persona !== null && draft !== null
          && (draft.text !== persona.text
            || draft.name !== persona.name
            || draft.mode !== persona.mode
            || (draft.fallback === true) !== (persona.fallback === true))
        const matched = data?.matchedBy ?? []
        const prompt = data?.prompt ?? null
        const promptSync = data?.promptSync?.status

        const TABS = [
          { id: 'persona', label: '人设' },
          { id: 'prompt', label: '提示词' },
          { id: 'manage', label: '管理' },
        ]
        const tabs = h('div', { className: 'wsp-tabs', key: 'tabs', role: 'tablist' }, TABS.map((item) => h('button', {
          key: item.id,
          type: 'button',
          role: 'tab',
          'aria-selected': tab === item.id,
          className: tab === item.id ? 'wsp-tab wsp-tab-on' : 'wsp-tab',
          onClick: () => {
            if (item.id === tab) return
            const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
            this.setState({ tab: item.id })
            this.scroller?.scrollTo?.({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
            // 人设可以在「管理」里被启用/停用/改范围，所以这两个标签每次都重新读一遍，
            // 不然显示的会是上一次的结果。
            if (item.id !== 'manage') void this.load()
          },
        }, item.label)))

        const header = h('header', { className: 'wsp-view-head', key: 'head' }, [
          h('div', { className: 'wsp-view-headtext', key: 't' }, [
            h('h2', { className: 'wsp-view-title', key: 'h' }, 'Agent 人设'),
            h('p', { className: 'wsp-view-lead', key: 'p' }, '查看当前会话的人设、实际发送的提示词，以及管理全部人设。'),
          ]),
          busy === '' ? null : h('div', { className: 'wsp-progress', key: 'prog', role: 'status', 'aria-label': '正在读取' },
            h('span', { className: 'wsp-progress-bar' })),
          h('div', { className: 'wsp-view-headactions', key: 'a' }, [
            tabs,
            h(Button, {
              key: 'reload',
              variant: 'outline',
              size: 'sm',
              icon: h(IconRefreshOutline16, { className: busy === 'load' ? 'wsp-spin' : undefined }),
              disabled: busy === 'load',
              onClick: () => void this.load(),
            }, busy === 'load' ? '刷新中…' : '刷新'),
          ]),
        ])


        const alerts = []
        if (error !== '') {
          alerts.push(h('div', { className: 'wsp-alert', role: 'alert', key: 'err' }, [
            h(IconWarningOutline16, { key: 'i' }),
            h('span', { key: 't' }, error),
            h(Button, { key: 'r', variant: 'outline', size: 'sm', onClick: () => void this.load() }, '重试'),
          ]))
        }

        const card = (opts) => h('section', { className: 'wsp-card-panel', key: opts.key }, [
          h('div', { className: 'wsp-card-head', key: 'h' }, [
            h('h3', { className: 'wsp-card-title', key: 't' }, opts.title),
            opts.meta === undefined ? null : h('span', { className: 'wsp-card-meta', key: 'm' }, opts.meta),
            ...(opts.tags ?? []),
            h('span', { className: 'wsp-grow', key: 'g' }),
            ...(opts.actions ?? []),
          ]),
          ...(opts.extra ?? []),
          opts.note === undefined ? null : h('p', { className: 'wsp-card-note', key: 'n' }, opts.note),
          ...(opts.body ?? []),
        ])

        let panel
        if (loading) {
          panel = h('div', { className: 'wsp-panel-area', key: 'sk' }, h('div', { className: 'wsp-skel' }, [
            h('div', { className: 'wsp-skel-line', key: 'a', style: { width: '38%' } }),
            h('div', { className: 'wsp-skel-line', key: 'b', style: { width: '92%' } }),
            h('div', { className: 'wsp-skel-line', key: 'c', style: { width: '74%' } }),
          ]))
        } else if (tab === 'persona') {
          if (persona === null) {
            // No persona matched: this session runs on DSH's own system prompt. Say exactly that,
            // and let 提示词 show that prompt verbatim rather than dressing the case up.
            panel = h('div', { className: 'wsp-panel-area', key: 'empty' }, card({
              key: 'c',
              title: '这条会话没有命中任何人设',
              note: '它使用 DSH 自带的 system prompt —— 在「提示词」里可以看到完整内容。要给它指定人设，去「管理」新建一条，并把适用范围指到这条会话或它的工作区。',
            }))
          } else {
          panel = h('div', { className: 'wsp-panel-area', key: 'persona' }, card({
            key: 'c',
            title: persona.name,
            meta: undefined,
            tags: [
              h('span', { className: 'wsp-card-meta', key: 'n' }, `${persona.text.length} 字`),
              h('span', {
                key: 'e',
                className: persona.enabled ? 'wsp-chip wsp-chip-on' : 'wsp-chip wsp-chip-off',
                title: persona.enabled ? '这条人设已启用，会参与注入' : '这条人设已停用，不参与注入',
              }, persona.enabled ? '在用' : '已停用'),
              persona.fallback === true
                ? h('span', { className: 'wsp-chip wsp-chip-on', key: 'fb', title: '未命中任何位置的会话都用这条人设' }, '默认人设')
                : null,
              h('span', {
                key: 'm',
                className: persona.mode === 'replace' ? 'wsp-chip wsp-chip-mode-strong' : 'wsp-chip wsp-chip-mode',
                title: persona.mode === 'replace'
                  ? '替换：DSH 自带的身份句与部署身份都去掉，只用这条人设'
                  : '追加：DSH 自带的身份说明保留，这条人设接在后面',
              }, persona.mode === 'replace' ? '替换 DSH 身份' : '追加在 DSH 身份之后'),
              dirty
                ? h('span', { key: 'd', className: 'wsp-chip wsp-chip-warn', title: '编辑区的内容与已保存的正文不一致' }, '有未保存的修改')
                : null,
            ],
            actions: [
              h(Button, { key: 'edit', variant: 'outline', size: 'sm', onClick: () => this.setState({ editing: !editing }) },
                editing ? '取消编辑' : '编辑正文'),
            ],
            body: [
              editing && draft !== null
                ? h('div', { className: 'wsp-form', key: 'form' }, [
                  h('label', { className: 'wsp-field', key: 'name' }, [
                    h('span', { className: 'wsp-field-label', key: 'l' }, '名称'),
                    h(Input, { key: 'i', value: draft.name, onChange: (event) => this.patch({ name: event.target.value }) }),
                  ]),
                  h('div', { className: 'wsp-field', key: 'fallback' }, [
                    h('span', { className: 'wsp-field-label', key: 'l' }, '默认人设'),
                    h('div', { className: 'wsp-seg', key: 's' }, [
                      h(Switch, {
                        key: 'fb',
                        checked: draft.fallback === true,
                        label: '作为默认人设（未命中任何位置的会话都用它，同一时刻只能有一条）',
                        onChange: (next) => this.patch({ fallback: next }),
                      }),
                    ]),
                  ]),
                  h('div', { className: 'wsp-field', key: 'mode' }, [
                    h('span', { className: 'wsp-field-label', key: 'l' }, '注入方式'),
                    h('div', { className: 'wsp-seg', key: 's' }, [
                      h(Pill, { key: 'a', active: draft.mode !== 'replace', onClick: () => this.patch({ mode: 'append' }) }, '追加'),
                      h(Pill, { key: 'r', active: draft.mode === 'replace', onClick: () => this.patch({ mode: 'replace' }) }, '替换'),
                      h('span', { className: 'wsp-field-hint', key: 'h' }, draft.mode === 'replace'
                        ? 'DSH 自带的身份句和部署身份都去掉，只用这条人设。'
                        : 'DSH 自带的身份说明保留，这条人设接在后面。'),
                    ]),
                  ]),
                  h('label', { className: 'wsp-field', key: 'body' }, [
                    h('span', { className: 'wsp-field-label', key: 'l' }, '正文（Markdown）'),
                    h('textarea', {
                      key: 't',
                      className: 'wsp-form-text',
                      value: draft.text,
                      spellCheck: false,
                      onChange: (event) => this.patch({ text: event.target.value }),
                    }),
                  ]),
                  h('div', { className: 'wsp-form-actions', key: 'a' }, [
                    h('span', { className: 'wsp-card-meta', key: 'c' }, `${draft.text.length} 字 · 保存后自动刷新会话提示词`),
                    h('span', { className: 'wsp-grow', key: 'g' }),
                    h(Button, { key: 'cancel', variant: 'outline', size: 'sm', disabled: busy !== '', onClick: () => this.setState({ editing: false }) }, '放弃修改'),
                    h(Button, {
                      key: 'save',
                      variant: 'primary',
                      size: 'sm',
                      disabled: busy !== '' || !dirty,
                      onClick: () => void this.save(),
                    }, busy === 'save' ? '保存中…' : '保存'),
                  ]),
                ])
                : h('div', { className: 'wsp-prose', key: 'body' }, h(SafeMarkdown, { text: draft?.text ?? persona.text })),
              ],
            }))
          }
        } else if (tab === 'manage') {
          panel = h('div', { className: 'wsp-panel-area', key: 'manage' },
            h(WorkspacePersonaSection, { key: 'settings', api: this.props?.api ?? capturedApi }))
        } else {
          panel = h('div', { className: 'wsp-panel-area', key: 'prompt' }, card({
            key: 'c',
            title: 'System Prompt',
            meta: prompt === null
              ? '还没有记录'
              : `${prompt.length} 字 · 会话最新记录${promptSync === 'pending' ? ' · 正在刷新' : ''}`,
            note: prompt === null
              ? '这条会话还没有发起过请求，因此没有 system prompt 记录。'
              : promptSync === 'pending'
                ? '人设已保存，宿主正在刷新 system prompt；运行中的会话会在空闲后自动完成刷新。'
                : promptSync === 'unknown'
                  ? '这里显示会话最近记录的 system prompt；当前进程没有对应的人设组装记录。'
                  : '这里显示会话最近记录的 system prompt。保存或切换人设后，宿主会自动重新组装，无需发送消息。',
            actions: prompt === null ? [] : [
              h('div', { className: 'wsp-switch', key: 'sw' }, [
                h('button', { key: 'r', type: 'button', className: promptView === 'render' ? 'wsp-switch-item wsp-switch-on' : 'wsp-switch-item', onClick: () => this.setState({ promptView: 'render' }) }, '渲染'),
                h('button', { key: 's', type: 'button', className: promptView === 'source' ? 'wsp-switch-item wsp-switch-on' : 'wsp-switch-item', onClick: () => this.setState({ promptView: 'source' }) }, '源码'),
              ]),
              h(Button, { key: 'copy', variant: 'outline', size: 'sm', onClick: () => void this.copyPrompt() }, copied ? '已复制' : '复制'),
            ],
            body: prompt === null
              ? []
              : [promptView === 'source'
                ? h('pre', { className: 'wsp-source', key: 'src' }, prompt)
                : h('div', { className: 'wsp-prose wsp-prose-scroll', key: 'md' }, h(SafeMarkdown, { text: prompt }))],
          }))
        }

        return h('div', { className: 'wsp-view', ref: (node) => { this.scroller = node }, 'data-plugin': NS, 'data-host': this.props?.host === 'sidebar' ? 'sidebar' : undefined },
          h('div', { className: 'wsp-shell' }, [header, ...alerts, panel]))
      }
    }


    /**
     * The conversation tab receives the session snapshot hooks; the sidebar card does not. Subscribe
     * here so a turn that finishes while 「提示词」 is open can refresh itself instead of showing the
     * previous turn's prompt until the reader reloads the page.
     */
    const PersonaViewLive = (props) => {
      const running = props.useSession((snapshot) => snapshot?.running === true)
      return h(PersonaView, { ...props, running })
    }

    const dotState = (persona) => {
      if (persona === undefined) return 'off'
      if (!persona.enabled) return 'off'
      return (persona.text || '').trim() === '' ? 'empty' : 'on'
    }

    const targetValid = (target) => {
      if ((target.value || '').trim() === '') return false
      if (target.match !== 'regex') return true
      try {
        new RegExp(target.value)
        return true
      } catch {
        return false
      }
    }

    const describeTarget = (target) => `${MATCH_LABEL[target.match] ?? target.match} ${target.value}`

/** "this persona" reads very differently from "someone else's". */
const ownerMark = (owner, personaId) => (owner.id === personaId ? '当前人设' : `已被「${owner.name}」用`)

/** A session id shortened to what a human can compare at a glance. */
const shortSessionId = (id) => {
  const uuid = /^session-([0-9a-f]{8})/i.exec(id)
  if (uuid !== null) return `session-${uuid[1]}`
  return id.length <= 26 ? id : `${id.slice(0, 12)}…${id.slice(-6)}`
}

/** "3 分钟前" style label for a session's creation time. */
const since = (timestamp) => {
  const seconds = Math.max(0, Math.round((Date.now() - timestamp) / 1000))
  if (seconds < 60) return '刚刚'
  if (seconds < 3600) return `${Math.round(seconds / 60)} 分钟前`
  if (seconds < 86400) return `${Math.round(seconds / 3600)} 小时前`
  return `${Math.round(seconds / 86400)} 天前`
}

    const Dot = ({ state }) => h('span', { className: `wsp-dot wsp-dot-${state}`, 'aria-hidden': 'true' })

    const Badge = ({ children, tone }) => h('span', {
      className: tone === undefined ? 'wsp-badge' : `wsp-badge wsp-badge-${tone}`,
    }, children)

    /**
     * `label` is what the switch reads as on the page; `hint` is the longer explanation, shown in a real
     * tooltip on hover or keyboard focus. Without a hint the label doubles as the native title, because a
     * tooltip that only repeats the label explains nothing.
     */
    let switchId = 0
    const Switch = ({ checked, disabled, label, hint, onChange }) => {
      const descriptionId = React.useMemo(() => `wsp-switch-hint-${(switchId += 1)}`, [])
      const control = h('label', { className: 'wsp-switch', title: hint === undefined ? label : undefined }, [
        h('input', {
          key: 'i',
          type: 'checkbox',
          // Role and state, not just appearance: a checkbox announced as "checkbox" next to a track that
          // says "switch" is two different controls to a screen reader. The hint belongs in the
          // description, not in the name — a name that reads a whole sentence is unusable in a list.
          role: 'switch',
          'aria-checked': checked === true,
          checked,
          disabled,
          'aria-label': label,
          'aria-describedby': hint === undefined ? undefined : descriptionId,
          onChange: (event) => onChange(event.target.checked),
        }),
        h('span', { key: 't', className: 'wsp-switch-track' }),
        h('span', { key: 'l', className: 'wsp-switch-text' }, label),
        hint === undefined ? null : h('span', { key: 'd', id: descriptionId, className: 'wsp-sr-only' }, hint),
      ])
      return hint === undefined ? control : h(Tooltip, { label: hint, side: 'top', delayMs: 260, maxWidth: 320 }, control)
    }

    // ── the settings page ───────────────────────────────────────────────────

    class WorkspacePersonaSection extends React.Component {
      constructor(props) {
        super(props === undefined || props === null ? {} : props)
        this.state = { prefs: readPrefs(),
          view: undefined,
          openId: undefined,
          draft: undefined,
          pane: 'edit',
          confirmDelete: undefined,
          picker: undefined,
          menu: undefined,
          filter: '',
          dragId: undefined,
          dropIndex: undefined,
          history: undefined,
          historyBusy: undefined,
          versions: undefined,
          versionsBusy: '',
          versionsError: '',
          versionDiff: undefined,
          versionIndex: undefined,
          versionConfirm: false,
          models: [],
          model: '',
          tuneOpen: false,
          tuneMode: 'polish',
          instruction: '',
          proposal: '',
          targets: { workspaces: [], sessions: [], hidden: { subagents: 0, archived: 0, blank: 0 } },
          busy: '',
          error: '',
          status: '',
          // Bumped on every status write. The toast is keyed on it, so the same sentence twice in a
          // row (toggling one switch off and on again) remounts instead of silently extending the
          // toast that is already on screen.
          statusSeq: 0,
          transfer: undefined,
        }
        this.mounted = false
        this.rootRef = React.createRef()
        this.importFileRef = React.createRef()
        this.importTextRef = React.createRef()
        this.importHighlightRef = React.createRef()
        this.importTimer = undefined
        this.statusSeq = 0
        // Sequence tokens: "this reply still belongs to the newest request". Both exist for the same reason —
        // a slow answer to an older question must not overwrite the state a newer one installed.
        this.saveSeq = 0
        this.versionSeq = 0
        // One stable callback for the toast: a fresh arrow on every render re-armed the host toast's
        // timer on every parent re-render, which is how a three-second toast stayed up for minutes.
        this.clearStatus = () => this.onChange({ status: '' })
        this.onChange = (patch) => {
          if (!this.mounted) return
          if (patch !== null && typeof patch === 'object' && 'status' in patch) {
            this.statusSeq += 1
            this.setState({ ...patch, statusSeq: this.statusSeq })
            return
          }
          this.setState(patch)
        }
        this.onKeyDown = (event) => {
          if (!(event.metaKey || event.ctrlKey) || String(event.key).toLowerCase() !== 's') return
          const root = this.rootRef.current
          if (root === null || !root.contains(event.target)) return
          event.preventDefault()
          if (this.state.busy === 'save') return
          void this.save()
        }
      }

      componentDidMount() {
        this.mounted = true
        document.addEventListener('keydown', this.onKeyDown)
        void this.loadTargets()
        void this.loadModels()
        void this.load()
      }

      componentWillUnmount() {
        // A pending debounce means the last edit exists only in this component. Fire it before the panel
        // goes away: the request is already on its way, and dropping it loses what the user just typed.
        if (this.autosaveTimer !== undefined && this.isDirty()) {
          clearTimeout(this.autosaveTimer)
          this.autosaveTimer = undefined
          void this.save()
        }
        clearTimeout(this.autosaveTimer)
        clearTimeout(this.importTimer)
        this.mounted = false
        document.removeEventListener('keydown', this.onKeyDown)
      }

      api() {
        return apiOf(this.props)
      }

      /** `{ok:true,value}` / `{ok:false,error}`; a host failure arrives as `{error}`. */
      unwrap(raw) {
        if (raw !== null && typeof raw === 'object' && raw.ok === false) {
          const failure = raw.error
          const code = failure !== null && typeof failure === 'object' && typeof failure.code === 'string'
            ? failure.code
            : typeof failure === 'string' && failure !== '' ? failure : 'gateway'
          const message = failure !== null && typeof failure === 'object' && typeof failure.message === 'string' ? `: ${failure.message}` : ''
          throw new Error(`${code}${message}`)
        }
        const value = raw !== null && typeof raw === 'object' && raw.ok === true ? raw.value : raw
        if (value !== null && typeof value === 'object' && typeof value.error === 'string') throw new Error(value.error)
        return value
      }

      async loadModels() {
        const api = this.api()
        if (api === undefined) return
        try {
          const result = this.unwrap(await api.listModels())
          const models = Array.isArray(result?.models) ? result.models : []
          const first = models[0]
          this.onChange({ models, model: first === undefined ? '' : `${first.provider}/${first.model}` })
        } catch {
          /* the tuning panel then simply offers the default model */
        }
      }

      /** Refresh the list; keeps the expanded card open when it still exists. */
      async load(keepOpen = false) {
        const api = this.api()
        if (api === undefined) {
          // The remote namespace mounts asynchronously, so a first render can
          // land before it exists. Retry briefly instead of flashing an error.
          this.apiRetries = (this.apiRetries ?? 0) + 1
          if (this.apiRetries <= 12) {
            setTimeout(() => {
              if (this.mounted) void this.load(keepOpen)
            }, 150)
            return
          }
          this.onChange({ error: '插件还没加载好：请重启 dsh web 后再打开这个页面' })
          return
        }
        this.apiRetries = 0
        this.onChange({ busy: 'load', error: '' })
        try {
          const view = this.unwrap(await api.listPersonas())
          // The store is the truth, not this tab's localStorage mirror: adopting it here is what makes an
          // instance that just moved the store path, or another tab's switch, show up in the switch row.
          const stored = view?.prefs !== undefined && view?.prefs !== null ? writePrefs(view.prefs) : undefined
          const wanted = keepOpen === true ? this.state.openId : undefined
          const persona = wanted === undefined ? undefined : (view.personas || []).find((item) => item.id === wanted)
          this.onChange({
            view,
            busy: '',
            ...(stored === undefined ? {} : { prefs: { ...this.state.prefs, ...stored } }),
            openId: persona === undefined ? undefined : wanted,
            draft: persona === undefined ? undefined : this.draftFrom(persona),
          })
        } catch (error) {
          this.onChange({ busy: '', error: String((error && error.message) || error) })
        }
      }

      /** Which row's picker or which card's action menu is open (one at a time). */
      togglePicker(key) {
        this.onChange({ picker: this.state.picker === key ? undefined : key, menu: undefined })
      }

      toggleMenu(key) {
        this.onChange({ menu: this.state.menu === key ? undefined : key, picker: undefined })
      }

      closePopovers() {
        if (this.state.picker !== undefined || this.state.menu !== undefined) {
          this.onChange({ picker: undefined, menu: undefined })
        }
      }

      /** "自定义输入…" is always the last row of a picker menu. */
      customItem() {
        return { id: '__custom__', label: '自己输入…', icon: h(IconEditOutline16, {}) }
      }

      workspaceItems(personaId) {
        const workspaces = this.state.targets.workspaces ?? []
        if (workspaces.length === 0) {
          return [{ type: 'label', id: 'empty', text: '宿主没有返回工作区列表，请用「自己输入…」' }]
        }
        return workspaces.map((workspace) => ({
          id: workspace.path,
          label: h('span', { className: 'wsp-opt' }, [
            h('span', { className: 'wsp-opt-text', key: 't' }, workspace.sessionCount > 0 ? `${workspace.title} · ${workspace.sessionCount} 个会话` : workspace.title),
            workspace.owner === undefined ? null : h('span', { className: 'wsp-opt-owner', key: 'o' }, ownerMark(workspace.owner, personaId)),
            h('span', { className: 'wsp-opt-id', key: 'i' }, workspace.path.replace(/^\/Users\/[^/]+/, '~')),
          ]),
          icon: h(IconFolderOpen16, {}),
        }))
      }

      sessionItems(personaId) {
        const sessions = this.state.targets.sessions ?? []
        if (sessions.length === 0) {
          return [{ type: 'label', id: 'empty', text: '宿主没有返回会话列表，请用「自己输入…」' }]
        }
        // Left: what the session is (its title, or its first prompt). Right: the
        // short id and age, so two sessions with the same title stay tellable apart.
        const optionLabel = (session) => h('span', { className: 'wsp-opt' }, [
          h('span', { className: 'wsp-opt-text', key: 't' }, session.title ?? '（还没有标题）'),
          session.owner === undefined ? null : h('span', { className: 'wsp-opt-owner', key: 'o' }, ownerMark(session.owner, personaId)),
          h('span', { className: 'wsp-opt-id', key: 'i' }, [
            session.turns === undefined ? null : h('span', { className: 'wsp-opt-turns', key: 't' }, `${session.turns} 次对话`),
            session.turns === undefined ? null : ' · ',
            shortSessionId(session.id),
            session.createdAt === null || session.createdAt === undefined ? null : ` · ${since(session.createdAt)}`,
          ]),
        ])
        type PickerItem = {
          id: string
          type?: string
          text?: string
          label?: unknown
          icon?: unknown
          submenu?: unknown[]
        }
        const items: PickerItem[] = [{ type: 'label', id: 'recent', text: '最近的会话' }]
        for (const session of sessions.slice(0, 10)) {
          items.push({ id: session.id, label: optionLabel(session), icon: h(IconListPenOutline16, {}) })
        }
        // Everything older is grouped under its working directory: a flat list of
        // hundreds of sessions is unusable, a folder per project is not.
        const groups = new Map()
        for (const session of sessions.slice(10)) {
          const key = session.cwd ?? '(未知目录)'
          if (!groups.has(key)) groups.set(key, [])
          groups.get(key).push(session)
        }
        if (groups.size > 0) {
          const titleOf = (cwd) => (this.state.targets.workspaces ?? []).find((workspace) => workspace.path === cwd)?.title ?? cwd
          items.push({ type: 'separator', id: 'sep' })
          items.push({ type: 'label', id: 'older', text: '更早的会话（按目录）' })
          for (const [cwd, group] of groups) {
            items.push({
              id: `dir:${cwd}`,
              label: `${titleOf(cwd)}（${group.length}）`,
              icon: h(IconFolderOpen16, {}),
              submenu: group.slice(0, 40).map((session) => ({ id: session.id, label: optionLabel(session) })),
            })
          }
        }
        return items
      }

      /** Version history: list, diff, restore. Opt-in through the settings switch. */
      async openVersions(id) {
        const api = this.api()
        if (api === undefined || typeof api.listVersions !== 'function') {
          this.onChange({ versionsError: '这个版本还没有版本历史接口：请更新插件后重启 dsh web' })
          return
        }
        this.onChange({ versionsBusy: 'list', versionsError: '', versions: { id }, versionDiff: undefined, versionIndex: undefined, versionConfirm: false })
        try {
          const data = this.unwrap(await api.listVersions({ id }))
          this.onChange({ versionsBusy: '', versions: data })
          await this.readVersion((data?.versions?.length ?? 0) - 1)
        } catch (error) {
          this.onChange({ versionsBusy: '', versions: undefined, versionsError: String((error && error.message) || error) })
        }
      }

      /** Load one version's diff; the modal swaps its right pane. */
      async readVersion(index) {
        const api = this.api()
        const versions = this.state.versions
        if (api === undefined || versions === undefined || index < 0) return
        const seq = (this.versionSeq += 1)
        this.onChange({ versionsBusy: 'diff', versionIndex: index, versionsError: '', versionConfirm: false })
        try {
          const diff = this.unwrap(await api.versionDiff({ id: versions.id, index }))
          // Rows are clickable while a diff is loading: without this token two clicks in a row can show the
          // first answer under the second row's highlight.
          if (seq !== this.versionSeq) return
          this.onChange({ versionsBusy: '', versionDiff: diff })
        } catch (error) {
          if (seq !== this.versionSeq) return
          this.onChange({ versionsBusy: '', versionDiff: undefined, versionsError: String((error && error.message) || error) })
        }
      }

      /** Put one version back as the persona text (itself recorded as a new version). */
      async restoreVersion(index) {
        const api = this.api()
        const versions = this.state.versions
        if (api === undefined || versions === undefined) return
        // Restoring replaces the text: a debounced autosave still in the air would save the text the user
        // is about to discard, and an in-flight save would land its draft over the restored one.
        clearTimeout(this.autosaveTimer)
        this.autosaveTimer = undefined
        this.saveSeq += 1
        this.onChange({ versionsBusy: 'restore', versionsError: '' })
        try {
          const view = this.unwrap(await api.restoreVersion({ id: versions.id, index }))
          const found = (view?.personas ?? []).find((item) => item.id === versions.id)
          this.onChange({
            view,
            versionsBusy: '',
            status: view?.notice ?? '已恢复',
            draft: this.state.openId === versions.id && found !== undefined ? this.draftFrom(found) : this.state.draft,
          })
          await this.openVersions(versions.id)
        } catch (error) {
          this.onChange({ versionsBusy: '', versionsError: String((error && error.message) || error) })
        }
      }

      /**
       * Delete one stored version. Two clicks: the first arms the footer button, the second deletes — a
       * history entry is the only copy of a text that may not exist anywhere else.
       */
      async deleteVersion(index) {
        const api = this.api()
        const versions = this.state.versions
        if (api === undefined || versions === undefined) return
        if (this.state.versionConfirm !== true) {
          this.onChange({ versionConfirm: true })
          return
        }
        clearTimeout(this.autosaveTimer)
        this.autosaveTimer = undefined
        this.saveSeq += 1
        this.onChange({ versionsBusy: 'delete', versionsError: '', versionConfirm: false })
        try {
          const view = this.unwrap(await api.deleteVersion({ id: versions.id, index }))
          const found = (view?.personas ?? []).find((item) => item.id === versions.id)
          this.onChange({
            view,
            versionsBusy: '',
            status: view?.notice ?? '已删除该版本',
            draft: this.state.openId === versions.id && found !== undefined ? this.draftFrom(found) : this.state.draft,
          })
          await this.openVersions(versions.id)
        } catch (error) {
          this.onChange({ versionsBusy: '', versionsError: String((error && error.message) || error) })
        }
      }

      /** Read a session's recent messages so the user can recognise it. */
      async openHistory(sessionId) {
        const api = this.api()
        if (api === undefined || typeof api.sessionHistory !== 'function') {
          this.onChange({ status: '', error: '这个版本还没有会话历史接口：请更新插件后重启 dsh web' })
          return
        }
        this.onChange({ historyBusy: sessionId, history: undefined, error: '' })
        try {
          const result = this.unwrap(await api.sessionHistory({ id: sessionId, offset: 0, events: 2000 }))
          this.onChange({ historyBusy: undefined, history: { ...result, mode: 'head', shown: result?.messages?.length ?? 0 } })
        } catch (error) {
          this.onChange({ historyBusy: undefined, history: { id: sessionId, available: false, messages: [], error: String((error && error.message) || error) } })
        }
      }

      /** Append the next window of the conversation (only when asked). */
      async loadMoreHistory() {
        const current = this.state.history
        const api = this.api()
        if (current === undefined || api === undefined) return
        if (current.nextOffset === null || current.nextOffset === undefined) return
        this.onChange({ historyBusy: current.id, error: '' })
        try {
          const next = this.unwrap(await api.sessionHistory({ id: current.id, offset: current.nextOffset, events: 2000 }))
          this.onChange({
            historyBusy: undefined,
            history: {
              ...next,
              messages: [...(current.messages ?? []), ...(next?.messages ?? [])],
              shown: (current.shown ?? 0) + (next?.messages?.length ?? 0),
            },
          })
        } catch (error) {
          this.onChange({ historyBusy: undefined, error: String((error && error.message) || error) })
        }
      }

      /**
       * Jump to the end: the list is replaced by the last exchange only, so one
       * click answers "what were we just talking about".
       */
      /** Re-read one message in full: one event, one bubble replaced. */
      async expandMessage(index) {
        const api = this.api()
        const current = this.state.history
        const message = current?.messages?.[index]
        if (api === undefined || message === undefined || message.at === undefined) return
        this.onChange({ historyBusy: `msg:${index}`, error: '' })
        try {
          const page = this.unwrap(await api.sessionHistory({ id: current.id, offset: message.at, events: 1, maxChars: 100000 }))
          const full = page?.messages?.[0]?.text
          if (typeof full !== 'string' || full === '') throw new Error('这条消息读不出完整内容')
          const messages = current.messages.map((item, i) => (i === index
            ? { ...item, text: full, expanded: true, shortText: item.text }
            : item))
          this.onChange({ historyBusy: undefined, history: { ...current, messages } })
        } catch (error) {
          this.onChange({ historyBusy: undefined, error: String((error && error.message) || error) })
        }
      }

      /** Put the shortened text back (no re-read: it was kept). */
      collapseMessage(index) {
        const current = this.state.history
        const message = current?.messages?.[index]
        if (message?.shortText === undefined) return
        const messages = current.messages.map((item, i) => (i === index
          ? { ...item, text: item.shortText, expanded: false, shortText: undefined }
          : item))
        this.onChange({ history: { ...current, messages } })
      }

      /**
       * Back to the beginning of the conversation. The dialog stays mounted and only
       * its contents are replaced: clearing `history` would unmount the modal and
       * mount a new one, which reads as a flash.
       */
      async readHeadHistory() {
        const api = this.api()
        const current = this.state.history
        if (api === undefined || current === undefined) return
        this.onChange({ historyBusy: current.id, error: '' })
        try {
          const head = this.unwrap(await api.sessionHistory({ id: current.id, offset: 0, events: 2000 }))
          this.onChange({
            historyBusy: undefined,
            history: { ...head, mode: 'head', shown: head?.messages?.length ?? 0 },
          })
        } catch (error) {
          this.onChange({ historyBusy: undefined, error: String((error && error.message) || error) })
        }
      }

      async readTailHistory() {
        const api = this.api()
        const current = this.state.history
        if (api === undefined || current === undefined) return
        this.onChange({ historyBusy: current.id, error: '' })
        try {
          const tail = this.unwrap(await api.sessionHistory({ id: current.id, tail: true, keep: 4, events: 2000 }))
          this.onChange({
            historyBusy: undefined,
            history: { ...tail, mode: 'tail', shown: tail?.messages?.length ?? 0 },
          })
        } catch (error) {
          this.onChange({ historyBusy: undefined, error: String((error && error.message) || error) })
        }
      }

      draftFrom(persona) {
        return {
          id: persona.id,
          name: persona.name,
          enabled: persona.enabled,
          fallback: persona.fallback === true,
          mode: persona.mode === 'replace' ? 'replace' : 'append',
          text: persona.text,
          targets: (persona.targets || []).map((target) => ({ kind: target.kind, match: target.match, value: target.value })),
        }
      }

      open(persona) {
        const lost = this.isDirty() && persona.id !== this.state.openId
        this.onChange({
          openId: persona.id,
          draft: this.draftFrom(persona),
          pane: 'edit',
          confirmDelete: undefined,
          proposal: '',
          instruction: '',
          error: '',
          status: lost ? '上一条人设的改动没有保存' : '',
        })
      }

      /**
       * Collapsing is a CSS transition on the card's own class, so this only flips the state: nothing is
       * unmounted, nothing is timed, and the body stays in the document for the transition to run on. A card
       * that is closed keeps rendering the stored values — it is clipped and out of the tab order, so those
       * are never read — which is what keeps the body mounted without a second render.
       */
      close() {
        const lost = this.isDirty()
        this.onChange({
          openId: undefined,
          draft: undefined,
          proposal: '',
          confirmDelete: undefined,
          status: lost ? '改动没有保存' : this.state.status,
        })
      }

      /**
       * Drop the dragged persona at the boundary the pointer picked. `from < to`
       * means the item leaves a slot behind itself, hence the `- 1`.
       */
      async drop() {
        const id = this.state.dragId
        const boundary = this.state.dropIndex
        const api = this.api()
        this.onChange({ dragId: undefined, dropIndex: undefined })
        if (id === undefined || boundary === undefined || api === undefined) return
        const personas = this.state.view?.personas ?? []
        const from = personas.findIndex((persona) => persona.id === id)
        if (from === -1) return
        const to = from < boundary ? boundary - 1 : boundary
        if (to === from) return
        this.onChange({ busy: 'reorder' })
        try {
          const view = this.unwrap(await api.reorderPersona({ id, toIndex: to }))
          this.onChange({ view, busy: '', status: '顺序已更新' })
        } catch (error) {
          this.onChange({ busy: '', error: String((error && error.message) || error) })
        }
      }

      /** Draft vs saved, ignoring UI-only keys (`custom`, `invalid`). */
      isDirty() {
        const draft = this.state.draft
        const saved = (this.state.view?.personas ?? []).find((persona) => persona.id === this.state.openId)
        if (draft === undefined || saved === undefined) return false
        const shape = (value) => JSON.stringify({
          n: value.name,
          e: value.enabled,
          f: value.fallback === true,
          m: value.mode ?? 'append',
          t: value.text,
          g: (value.targets ?? []).map((target) => [target.kind, target.match, target.value]),
        })
        return shape(draft) !== shape(saved)
      }

      /** Persist one interface preference. The two position switches apply on the next page load. */
      setPref(patch) {
        persistPrefs(this.api(), (result) => this.unwrap(result), this.state.prefs ?? DEFAULT_PREFS, patch, (update) => this.onChange(update))
      }

      /** Debounced autosave, armed only while the preference is on. */
      scheduleAutosave() {
        if (this.state.prefs?.autosave !== true) return
        clearTimeout(this.autosaveTimer)
        this.autosaveTimer = setTimeout(() => {
          this.autosaveTimer = undefined
          // One toast per save, at the end. Announcing "saving" first meant a user who kept typing saw a
          // pair of toasts every 1.2 seconds, half of them about a save that had already been superseded.
          void this.save()
        }, 1200)
      }

      /**
       * @param patch - the fields to merge into the draft.
       * @param options.autosave - false for edits that are only one step of a longer choice
       *   (picking a workspace/session, adding or removing a rule row). Those must not save on
       *   their own: the row would be stored half-filled, and a queued autosave from an earlier
       *   edit would land in the middle of the picking.
       */
      patchDraft(patch, options: { autosave?: boolean } = {}) {
        const draft = this.state.draft
        if (draft === undefined) return
        this.onChange({ draft: Object.assign({}, draft, patch) })
        if (options.autosave === false) {
          clearTimeout(this.autosaveTimer)
          this.autosaveTimer = undefined
        } else {
          this.scheduleAutosave()
        }
      }

      patchTarget(index, patch) {
        const draft = this.state.draft
        if (draft === undefined) return
        const targets = draft.targets.map((target, i) => (i === index ? Object.assign({}, target, patch) : target))
        this.patchDraft({ targets }, { autosave: false })
      }

      addTarget() {
        const draft = this.state.draft
        if (draft === undefined) return
        this.patchDraft({ targets: [...draft.targets, { kind: 'workspace', match: 'exact', value: '' }] }, { autosave: false })
      }

      removeTarget(index) {
        const draft = this.state.draft
        if (draft === undefined) return
        this.patchDraft({ targets: draft.targets.filter((_target, i) => i !== index) }, { autosave: false })
      }

      async create() {
        const api = this.api()
        if (api === undefined) return
        const before = (this.state.view?.personas || []).map((persona) => persona.id)
        this.onChange({ busy: 'create', error: '', status: '' })
        try {
          // Created disabled: adding a persona must never change what a session gets.
          const view = this.unwrap(await api.savePersona({ name: '新人设', enabled: false, text: '', targets: [] }))
          const created = (view.personas || []).find((item) => !before.includes(item.id))
          this.onChange({ view, busy: '' })
          if (created !== undefined) {
            this.open(created)
            this.onChange({ status: '已新建（默认停用）：选好位置后打开开关就会生效' })
          }
        } catch (error) {
          this.onChange({ busy: '', error: String((error && error.message) || error) })
        }
      }

      /** Flip one persona on or off straight from the list, without opening its card. */
      async toggleEnabled(persona, checked) {
        const api = this.api()
        if (api === undefined) return
        this.onChange({ busy: 'save' })
        try {
          const view = this.unwrap(await api.savePersona({
            id: persona.id,
            name: persona.name,
            enabled: checked,
            fallback: persona.fallback === true,
            mode: persona.mode,
            text: persona.text,
            targets: persona.targets ?? [],
          }))
          // The switch writes straight to the store, so an open card's draft has to follow it:
          // otherwise the draft keeps the old value, the card reads as 未保存, and pressing 保存
          // puts the old value back (the switch's change silently undone).
          const openDraft = this.state.openId === persona.id && this.state.draft !== undefined && this.state.draft !== null
            ? { ...this.state.draft, enabled: checked }
            : undefined
          this.onChange({
            view,
            busy: '',
            status: checked ? `已启用「${persona.name}」` : `已停用「${persona.name}」`,
            ...(openDraft === undefined ? {} : { draft: openDraft }),
          })
        } catch (error) {
          this.onChange({ busy: '', status: `保存失败：${String((error && error.message) || error)}` })
        }
      }

      /** Write the portable document to a file, and keep a copy on the clipboard for pasting into chat. */
      async exportPersonas() {
        const view = this.state.view
        if (view === undefined) return
        const document = exportDocument(view.personas)
        const text = `${JSON.stringify(document, null, 2)}\n`
        const stamp = new Date().toISOString().slice(0, 10)
        downloadText(`dsh-agent-persona-${stamp}.json`, text)
        let copied = false
        try {
          await navigator.clipboard.writeText(text)
          copied = true
        } catch {
          copied = false
        }
        this.onChange({ status: `已导出 ${document.personas.length} 条人设${copied ? '（内容也已复制到剪贴板）' : ''}` })
      }

      openImport() {
        this.onChange({ transfer: { text: '', preview: undefined, error: '', busy: false, replace: false, fileName: undefined, parsing: false } })
      }

      closeImport() {
        clearTimeout(this.importTimer)
        this.onChange({ transfer: undefined })
      }

      /**
       * Reading as you type beats a button that has to be pressed before anything is visible: the preview
       * appears on its own a moment after the text settles, and a chosen file goes through the same path.
       *
       * The parse is handed the transfer it should build on and a sequence token, rather than reading state:
       * setState is asynchronous, so a parse that ran right after a file was picked would otherwise see the
       * previous (empty) text and quietly do nothing.
       */
      nextImportSeq() {
        this.importSeq = (this.importSeq ?? 0) + 1
        return this.importSeq
      }

      /** Keep the highlighted copy exactly behind the text while the box scrolls. */
      syncImportScroll(source) {
        const target = this.importHighlightRef?.current
        if (target === undefined || target === null || source === undefined || source === null) return
        target.scrollTop = source.scrollTop
        target.scrollLeft = source.scrollLeft
      }

      onImportText(value) {
        const transfer = this.state.transfer
        if (transfer === undefined) return
        const next = { ...transfer, text: value, fileName: undefined, parsing: value.trim() !== '', preview: undefined, error: '' }
        const seq = this.nextImportSeq()
        this.onChange({ transfer: next })
        clearTimeout(this.importTimer)
        this.importTimer = setTimeout(() => this.parseImportText(value, seq, next), 300)
      }

      parseImportText(value, seq, base) {
        // A newer keystroke or a closed dialog makes this run stale; the token is what makes it safe.
        if (this.mounted !== true || seq !== this.importSeq) return
        if (value.trim() === '') {
          this.onChange({ transfer: { ...base, parsing: false, preview: undefined, error: '' } })
          return
        }
        try {
          const preview = parseImportDocument(value)
          this.onChange({ transfer: { ...base, parsing: false, preview, error: '' } })
        } catch (error) {
          this.onChange({ transfer: { ...base, parsing: false, preview: undefined, error: String((error && error.message) || error) } })
        }
      }

      /**
       * Import through the same call the page uses to save, so every document passes the host's own
       * validation. Each persona arrives as a new, disabled entry at the end of the list: importing can
       * never take a target away from a persona this machine already has, and never claims the default slot.
       */
      async applyImport() {
        const api = this.api()
        const transfer = this.state.transfer
        if (api === undefined || transfer === undefined || transfer.preview === undefined) return
        const replace = transfer.replace === true
        this.onChange({ transfer: { ...transfer, busy: true, error: '' } })
        try {
          if (replace) {
            for (const persona of this.state.view?.personas ?? []) {
              this.unwrap(await api.deletePersona({ id: persona.id }))
            }
          }
          let view
          let dropped = 0
          for (const item of transfer.preview) {
            dropped += item.droppedTargets
            view = this.unwrap(await api.savePersona({
              name: item.name,
              enabled: false,
              mode: item.mode,
              text: item.text,
              targets: item.targets,
            }))
          }
          this.onChange({
            view,
            transfer: undefined,
            status: `已导入 ${transfer.preview.length} 条人设（全部停用）${replace ? '，并替换了原有列表' : ''}${dropped > 0 ? `；有 ${dropped} 条规则没通过校验被略过` : ''}`,
          })
        } catch (error) {
          // A replace-import deletes before it writes, so a failure halfway leaves the store in a state this
          // component never saw. Re-read it: showing the pre-import list would offer saves for personas that
          // no longer exist and hide the ones that do.
          this.onChange({ transfer: { ...transfer, busy: false, error: `导入失败：${String((error && error.message) || error)}` } })
          await this.load(true)
        }
      }

      async pickImportFile(event) {
        const input = event?.target
        const file = input?.files?.[0]
        if (file === undefined || file === null) return
        const text = await file.text()
        const transfer = this.state.transfer ?? { preview: undefined, error: '', busy: false, replace: false, parsing: false }
        const next = { ...transfer, text, fileName: file.name, parsing: true, preview: undefined, error: '' }
        const seq = this.nextImportSeq()
        this.onChange({ transfer: next })
        clearTimeout(this.importTimer)
        this.parseImportText(text, seq, next)
        // Re-arm the same input: picking the same file twice has to work (a second try after an error).
        if (input !== undefined && input !== null) input.value = ''
      }

      async save() {
        const api = this.api()
        const draft = this.state.draft
        if (api === undefined || draft === undefined) return
        if (this.state.busy === 'save') return
        const seq = (this.saveSeq += 1)
        this.onChange({ busy: 'save', error: '', status: '' })
        try {
          const view = this.unwrap(await api.savePersona({
            id: draft.id,
            name: draft.name,
            enabled: draft.enabled,
            fallback: draft.fallback === true,
            mode: draft.mode,
            text: draft.text,
            targets: draft.targets,
          }))
          // A save that has been overtaken (a restore, or a second save) must not write its older view
          // over the state a newer request already installed.
          if (seq !== this.saveSeq) return
          const persona = (view.personas || []).find((item) => item.id === draft.id)
          const latest = this.state.draft
          // Adopt the server's copy only while the draft is still the one that was sent. If the user typed
          // during the round trip, their draft object is a new one — replacing it would delete those keys.
          const draftAfter = latest === draft && persona !== undefined ? this.draftFrom(persona) : latest
          this.onChange({ view, busy: '', draft: draftAfter, status: view.notice ?? '已保存，下一条消息就会用上' })
        } catch (error) {
          if (seq !== this.saveSeq) return
          this.onChange({ busy: '', error: String((error && error.message) || error) })
        }
      }

      async remove(id) {
        const api = this.api()
        if (api === undefined) return
        this.onChange({ busy: 'remove', error: '', status: '' })
        try {
          const view = this.unwrap(await api.deletePersona({ id }))
          this.onChange({ view, busy: '', openId: undefined, draft: undefined, confirmDelete: undefined, status: '人设已删除' })
        } catch (error) {
          this.onChange({ busy: '', error: String((error && error.message) || error) })
        }
      }

      async move(id, delta) {
        const api = this.api()
        if (api === undefined) return
        this.onChange({ busy: 'move', error: '', status: '' })
        try {
          const view = this.unwrap(await api.movePersona({ id, delta }))
          this.onChange({ view, busy: '', status: delta < 0 ? '已上移' : '已下移' })
        } catch (error) {
          this.onChange({ busy: '', error: String((error && error.message) || error) })
        }
      }

      async duplicate(id) {
        const api = this.api()
        if (api === undefined) return
        this.onChange({ busy: 'duplicate', error: '', status: '' })
        try {
          const view = this.unwrap(await api.duplicatePersona({ id }))
          this.onChange({ view, busy: '', status: '已复制（副本默认停用）' })
        } catch (error) {
          this.onChange({ busy: '', error: String((error && error.message) || error) })
        }
      }

      /** Candidate workspaces and sessions for the dropdowns (never fatal). */
      async loadTargets() {
        const api = this.api()
        if (api === undefined || typeof api.listTargets !== 'function') return
        try {
          const result = this.unwrap(await api.listTargets())
          this.onChange({
            targets: {
              workspaces: Array.isArray(result?.workspaces) ? result.workspaces : [],
              sessions: Array.isArray(result?.sessions) ? result.sessions : [],
              hidden: result?.hidden ?? { subagents: 0, archived: 0, blank: 0 },
            },
          })
        } catch {
          /* the page falls back to typing a value */
        }
      }

      /** Switching a row's kind clears its value: a path is not a session id. */
      setKind(index, kind) {
        this.patchTarget(index, { kind, match: 'exact', value: '', custom: false })
      }

      pickTarget(index, value) {
        if (value === '__custom__') {
          this.patchTarget(index, { value: '', custom: true })
          return
        }
        this.patchTarget(index, { value, custom: false })
      }

      async tune() {
        const api = this.api()
        const draft = this.state.draft
        if (api === undefined || draft === undefined) return
        const parts = this.state.model.split('/')
        this.onChange({ busy: 'tune', error: '', status: '', proposal: '' })
        try {
          const result = this.unwrap(await api.tunePersona({
            mode: this.state.tuneMode,
            instruction: this.state.instruction,
            text: draft.text,
            ...(this.state.model === '' ? {} : { provider: parts[0], model: parts.slice(1).join('/') }),
          }))
          this.onChange({
            busy: '',
            proposal: (result && result.text) || '',
            status: `已生成建议（${(result && result.provider) || ''}/${(result && result.model) || ''}）`,
          })
        } catch (error) {
          this.onChange({ busy: '', error: String((error && error.message) || error) })
        }
      }

      render() {
        try {
          return this.renderBody()
        } catch (error) {
          return h('div', { className: 'wsp-status wsp-status-err', 'data-plugin': SCOPE },
            `Agent 人设页渲染异常：${String((error && error.message) || error)}`)
        }
      }

      renderBody() {
        verifyElements()
        const state = this.state
        const view = state.view
        const rootProps = { 'data-plugin': SCOPE, ref: this.rootRef }

        const busy = state.busy !== ''
        const personas = view?.personas ?? []
        /** Session lookup at renderBody scope: the list and the history dialog both need it. */
        const sessionById = (id) => (state.targets.sessions ?? []).find((item) => item.id === id)

        // The title and the description are static, so they paint immediately;
        // only the counts, the store path and the cards wait for the host. Nobody
        // should stare at "加载中…" for content that never changes.
        const header = h('div', { className: 'wsp-head', key: 'head' }, [
          h('h2', { className: 'wsp-title', key: 't' }, [
            'Agent 人设',
            h('span', { className: 'wsp-srcs', key: 'src' }, [
              ...PROJECT_LINKS.map((link) => h('a', {
                className: 'wsp-src',
                key: link.id,
                href: link.href,
                title: link.title,
                target: '_blank',
                rel: 'noreferrer noopener',
              }, [h(link.icon, { key: 'i' }), h('span', { key: 'l' }, link.label)])),
              view === undefined || view.pluginVersion === ''
                ? null
                : h('span', {
                  className: 'wsp-ver',
                  key: 'ver',
                  title: view.installOrigin === 'npm'
                    ? `当前安装的版本：${view.pluginVersion}（来自 npm 安装）`
                    : `当前版本：${view.pluginVersion}（本地开发目录加载）`,
                }, view.pluginVersion),
            ]),
          ]),
          h('p', { className: 'wsp-sub', key: 's' }, DESCRIPTION),
          h('div', { className: 'wsp-meta', key: 'm' }, view === undefined
            ? ['正在读取人设…']
            : [
              h(Badge, { key: 'total' }, `${view.counts.total} 条人设`),
              h(Badge, { key: 'enabled', tone: view.counts.enabled > 0 ? 'on' : 'off' }, `${view.counts.enabled} 条在用`),
              h('span', { className: 'wsp-spacer', key: 'sp' }),
              '保存在 ',
              h('code', { key: 'c' }, view.storePath),
            ]),
        ])

        if (view === undefined) {
          const status = state.error === ''
            ? h('div', { className: 'wsp-status', key: 'st' }, '正在读取人设…')
            : h('div', { className: 'wsp-status wsp-status-err', key: 'st', 'aria-live': 'polite' }, state.error)
          const skeleton = h('div', { className: 'wsp-cards', key: 'cards', 'aria-hidden': 'true' },
            [0, 1].map((i) => h('div', { className: 'wsp-card', key: `s${i}` },
              h('div', { className: 'wsp-row-head' }, [
                h('span', { className: 'wsp-skeleton wsp-skeleton-chevron', key: 'c' }),
                h('span', { className: 'wsp-skeleton wsp-skeleton-name', key: 'n' }),
                h('span', { className: 'wsp-skeleton wsp-skeleton-chip', key: 'g' }),
              ]))))
          return h('div', rootProps, [header, skeleton, status])
        }
        const modelOptions = state.models.length === 0
          ? [h('option', { key: 'none', value: '' }, '默认模型')]
          : state.models.map((item) => h('option', { key: `${item.provider}/${item.model}`, value: `${item.provider}/${item.model}` }, item.name))

        // ── header
        // ── one collapsed row
        const cardHead = (persona, index) => {
          const isOpen = state.openId === persona.id
          const menuKey = `card:${persona.id}`
          const toggle = () => (isOpen ? this.close() : this.open(persona))
          return h('div', {
            key: `h${persona.id}`,
            className: isOpen ? 'wsp-row-head wsp-row-open wsp-row-click' : 'wsp-row-head wsp-row-click wsp-row-head-switch',
            role: isOpen ? undefined : 'button',
            'aria-expanded': isOpen,
            tabIndex: isOpen ? undefined : 0,
            onClick: toggle,
            onKeyDown: (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                toggle()
              }
            },
          }, [
            h('button', {
              key: 'chev',
              type: 'button',
              draggable: true,
              className: 'wsp-chevron',
              title: '点击展开 / 收起；按住拖动可调整这条人设的顺序',
              'aria-label': isOpen ? `收起 ${persona.name}` : `展开 ${persona.name}`,
              'aria-expanded': isOpen,
              onClick: (event) => {
                event.stopPropagation()
                toggle()
              },
              onDragStart: (event) => {
                this.onChange({ dragId: persona.id, dropIndex: undefined })
                if (event.dataTransfer) {
                  event.dataTransfer.effectAllowed = 'move'
                  try {
                    event.dataTransfer.setData('text/plain', persona.id)
                  } catch {
                    /* some engines refuse setData for non-text drags */
                  }
                }
              },
              onDragEnd: () => this.onChange({ dragId: undefined, dropIndex: undefined }),
            // One icon, turned by CSS. Swapping the glyph as well would turn it twice, i.e. 180°.
            }, h(IconChevronRightOutline14, {})),
            h(Dot, { key: 'd', state: dotState(persona) }),
            h('span', { className: 'wsp-pname', key: 'n', title: persona.name }, persona.name),
            h('span', { className: 'wsp-spacer', key: 'sp' }),
            h('span', { className: 'wsp-idx', key: 'i', title: `优先级第 ${index + 1} 位（越靠上越优先）` }, String(index + 1)),
            h(Badge, {
              key: 'b1',
              tone: persona.enabled ? (persona.text.trim() === '' ? 'warn' : 'on') : 'off',
            }, persona.enabled ? (persona.text.trim() === '' ? '在用·正文空' : '在用') : '已停用'),
            ...(persona.fallback === true ? [h(Badge, { key: 'fb', tone: 'on', title: '未命中任何位置的会话都用这条人设' }, '默认')] : []),
            ...(conflicts.has(persona.id) ? [h(Badge, { key: 'conflict', tone: 'warn', title: (conflicts.get(persona.id) ?? []).join('\n') }, '可能被覆盖')] : []),
            ...(state.openId === persona.id && this.isDirty()
              ? [h('button', {
                key: 'dirty',
                type: 'button',
                className: 'wsp-save-chip',
                title: '编辑区与已保存的内容不一致：点这里立即保存',
                disabled: state.busy !== '',
                onClick: (event) => { event.stopPropagation(); void this.save() },
              }, state.busy === 'save' ? '保存中…' : '未保存 · 点击保存')]
              : []),
            h('span', { key: 'on', className: 'wsp-row-switch', onClick: (event) => event.stopPropagation() },
              h(Switch, {
                checked: persona.enabled,
                disabled: state.busy !== '',
                label: persona.enabled ? '已启用，点击停用' : '已停用，点击启用',
                onChange: (checked) => void this.toggleEnabled(persona, checked),
              })),
            h('span', { className: 'wsp-caption', key: 'c' }, `${persona.chars} 字`),
            h(Menu, {
              key: 'more',
              open: state.menu === menuKey,
              portal: true,
              align: 'end',
              items: [
                { id: 'up', label: '上移（具体度相同时更优先）', icon: h(IconChevronUpOutline14, {}), disabled: index === 0 },
                { id: 'down', label: '下移（具体度相同时更靠后）', icon: h(IconChevronDownOutline14, {}), disabled: index === personas.length - 1 },
                { type: 'separator', id: 'sep-order' },
                { id: 'duplicate', label: '复制一份（副本默认停用）', icon: h(IconEditOutline16, {}) },
                { type: 'separator', id: 'sep' },
                { id: 'delete', label: '删除…', icon: h(IconTrashOutline16, {}), danger: true },
              ],
              onSelect: (id) => {
                this.onChange({ menu: undefined })
                if (id === 'up') void this.move(persona.id, -1)
                if (id === 'down') void this.move(persona.id, 1)
                if (id === 'duplicate') void this.duplicate(persona.id)
                if (id === 'delete') {
                  // Straight to a confirmation dialog: the menu closes itself on select, so an
                  // in-menu "确认删除" state was never visible and the delete looked broken.
                  this.onChange({ confirmDelete: persona.id, menu: undefined })
                }
              },
              onClose: () => this.onChange({ menu: undefined }),
              anchor: h('button', {
                key: 'a',
                type: 'button',
                className: 'wsp-icon-btn',
                title: '更多操作',
                'aria-label': `更多操作 ${persona.name}`,
                'aria-haspopup': 'menu',
                onClick: (event) => {
                  event.stopPropagation()
                  this.toggleMenu(menuKey)
                },
              }, h(IconEllipsisOutline16, {})),
            }),
          ])
        }

        /** Human-readable name for one scope row (workspace titles, session titles). */
        const targetLabel = (target) => {
          if (target.invalid) return '没填匹配值'
          const exact = target.match === 'exact'
          if (target.kind === 'workspace') {
            const workspace = (state.targets.workspaces ?? []).find((item) => item.path === target.value)
            if (exact && workspace !== undefined) return workspace.title
            return `${MATCH_LABEL[target.match] ?? target.match} ${target.value}`
          }
          const session = (state.targets.sessions ?? []).find((item) => item.id === target.value)
          if (exact && session !== undefined) return `${session.title ?? '（没有标题）'} · ${shortSessionId(target.value)}`
          return `${MATCH_LABEL[target.match] ?? target.match} ${shortSessionId(target.value)}`
        }

        // Scope lives on its own line, split by type: many rows used to push the
        // card's ⋯ menu off the header.
        const scopeLine = (persona, kind, text) => {
          const rows = (persona.targets ?? []).filter((target) => target.kind === kind)
          if (rows.length === 0) return null
          return h('div', { className: 'wsp-scope-line', key: kind }, [
            h('span', { className: 'wsp-scope-label', key: 'l' }, text),
            ...rows.map((target, i) => h('span', {
              key: `t${i}`,
              className: target.invalid ? 'wsp-chip wsp-warn' : 'wsp-chip',
              title: target.invalid ? '这条规则没有匹配值，不会生效' : `${MATCH_LABEL[target.match] ?? target.match} ${target.value}`,
            }, targetLabel(target))),
          ])
        }

        const scopeLines = (persona) => h('div', { className: 'wsp-scope-lines', key: 'sl' }, [
          h('div', { className: 'wsp-scope-inner', key: 'in' }, (persona.targets ?? []).length === 0
            ? [h('div', { className: 'wsp-scope-line', key: 'default' }, [
              h('span', { className: 'wsp-scope-label', key: 'l' }, '范围'),
              h('span', { className: persona.fallback === true ? 'wsp-chip wsp-chip-on' : 'wsp-chip wsp-chip-warn', key: 'c' }, persona.fallback === true ? '默认人设：未命中位置的会话都用它' : '未设置位置：不生效，该会话仍用 DSH 自带的 prompt'),
            ])]
            : [scopeLine(persona, 'workspace', '工作区'), scopeLine(persona, 'sessionId', '会话')]),
        ])

        // ── expanded editor
        const draft = state.draft
        const cardBody = (persona) => {
          // Always rendered, with the stored values when the card is closed: the wrapper has to stay in the
          // document for its CSS transition to have something to run on, and the card's own class decides
          // whether it is open. A closed body is clipped and out of the tab order, so nothing reads it.
          const isOpen = state.openId === persona.id
          const draft = (isOpen ? state.draft : undefined) ?? this.draftFrom(persona)
          const targets = draft.targets || []
          const knownValues = new Set([
            ...(state.targets.workspaces ?? []).map((item) => item.path),
            ...(state.targets.sessions ?? []).map((item) => item.id),
          ])
          const titleOfPath = (path) => (state.targets.workspaces ?? []).find((item) => item.path === path)?.title ?? path
          const sessionOf = (id) => (state.targets.sessions ?? []).find((item) => item.id === id)

          const targetRows = targets.map((target, index) => {
            const key = `${persona.id}:${index}`
            // "自己输入…" is the only mode where a match mode makes sense: a value
            // picked from a list is always compared exactly.
            const isCustom = target.custom === true || (target.value !== '' && !knownValues.has(target.value))
            const picked = target.kind === 'workspace'
              ? (target.value === '' ? undefined : { label: titleOfPath(target.value) })
              : (target.value === '' ? undefined : { label: sessionOf(target.value)?.title ?? target.value })
            const session = target.kind === 'sessionId' && target.value !== '' ? sessionOf(target.value) : undefined
            const context = isCustom || target.value === ''
              ? undefined
              : (target.kind === 'workspace'
                ? target.value
                : [session?.cwd ?? null, session?.createdAt === null || session?.createdAt === undefined ? null : since(session.createdAt), target.value].filter(Boolean).join(' · '))
            return h('div', { className: 'wsp-scope-row', key: `t${index}` }, [
              h('div', { className: 'wsp-kind', key: 'k', role: 'group', 'aria-label': '选择类型' }, [
                h(Pill, { key: 'w', active: target.kind === 'workspace', onClick: () => this.setKind(index, 'workspace') }, '工作区'),
                h(Pill, { key: 's', active: target.kind === 'sessionId', onClick: () => this.setKind(index, 'sessionId') }, '某个会话'),
              ]),
              h(Menu, {
                key: 'p',
                open: state.picker === key,
                portal: true,
                items: target.kind === 'workspace' ? this.workspaceItems(persona.id) : this.sessionItems(persona.id),
                className: 'wsp-menu',
                ...(isCustom || target.value === '' ? {} : { selectedId: target.value }),
                footer: [
                  ...(target.kind === 'sessionId' && target.value !== ''
                    ? [{
                      id: '__history__',
                      icon: h(IconBrowseOutline16, {}),
                      label: h(Tooltip, { label: '打开这个会话最近聊过的内容（只读，不会改动任何东西）' },
                        h('span', { className: 'wsp-menu-tip', title: '打开这个会话最近聊过的内容（只读）' }, '查看这条会话的对话详情')),
                    }]
                    : []),
                  this.customItem(),
                ],
                onSelect: (id) => {
                  this.onChange({ picker: undefined })
                  if (id === '__history__') {
                    void this.openHistory(target.value)
                    return
                  }
                  this.pickTarget(index, id)
                },
                onClose: () => this.onChange({ picker: undefined }),
                anchor: h('button', {
                  type: 'button',
                  className: isCustom || target.value === '' ? 'wsp-picker wsp-picker-empty' : 'wsp-picker',
                  'aria-haspopup': 'menu',
                  'aria-expanded': state.picker === key,
                  onClick: () => this.togglePicker(key),
                }, [
                  h(isCustom ? IconEditOutline16 : target.kind === 'workspace' ? IconFolderOpen16 : IconListPenOutline16, { key: 'i' }),
                  h('span', { className: 'wsp-picker-label', key: 'l', title: isCustom ? undefined : picked?.label },
                    isCustom ? '自己输入…' : (picked?.label ?? (target.kind === 'workspace' ? '选择一个工作区…' : '选择一条会话…'))),
                  h(IconChevronDownOutline14, { key: 'c' }),
                ]),
              }),
              isCustom
                ? h('input', {
                  key: 'v',
                  className: targetValid(target) ? 'wsp-input wsp-input-mono wsp-scope-value' : 'wsp-input wsp-input-mono wsp-scope-value wsp-input-invalid',
                  value: target.value,
                  spellCheck: false,
                  'aria-label': '匹配值',
                  placeholder: target.kind === 'workspace'
                    ? (target.match === 'exact' ? '/Users/you/code/my-project' : target.match === 'regex' ? '^/Users/you/code/' : '/Users/you/code')
                    : (target.match === 'exact' ? 'session-id' : target.match === 'regex' ? '^im-bot-.*-g[0-9]+$' : 'im-bot-'),
                  onChange: (event) => this.patchTarget(index, { value: event.target.value, custom: true }),
                })
                : null,
              isCustom
                ? h('select', {
                  key: 'm',
                  className: 'wsp-select wsp-scope-match',
                  value: target.match,
                  'aria-label': '匹配方式',
                  onChange: (event) => this.patchTarget(index, { match: event.target.value }),
                }, (view.targetMatches || []).map((mode) => h('option', { key: mode, value: mode }, MATCH_LABEL[mode] ?? mode)))
                : null,
              h('button', {
                key: 'x',
                type: 'button',
                className: 'wsp-icon-btn',
                title: '删掉这一行',
                'aria-label': `删掉第 ${index + 1} 行`,
                onClick: () => this.removeTarget(index),
              }, h(IconCloseOutline16, {})),
            ], context === undefined ? null : h('div', { className: 'wsp-scope-context', key: 'c' }, context))
          })

          const tuneBlock = h(DisclosureRow, {
            key: 'tune',
            icon: h(IconEnhanceOutline16, {}),
            title: '用 AI 改一版',
            open: state.tuneOpen,
            expandable: true,
            onToggle: () => this.onChange({ tuneOpen: !state.tuneOpen }),
            expandOnRowClick: true,
            keepContentWhenOpen: true,
          }, state.tuneOpen ? h('div', { className: 'wsp-tune-fields', style: { paddingTop: '10px' } }, [
            h('div', { className: 'wsp-row-head', key: 'r', style: { padding: 0, minHeight: 'auto', gap: '8px' } }, [
              h('span', { className: 'wsp-label', key: 'l1' }, '模式'),
              h('select', {
                key: 'mode',
                className: 'wsp-select',
                value: state.tuneMode,
                'aria-label': '调优模式',
                onChange: (event) => this.onChange({ tuneMode: event.target.value }),
              }, MODES.map((item) => h('option', { key: item.value, value: item.value }, item.label))),
              h('span', { className: 'wsp-label', key: 'l2' }, '模型'),
              h('select', {
                key: 'model',
                className: 'wsp-select',
                value: state.model,
                'aria-label': '调优使用的模型',
                onChange: (event) => this.onChange({ model: event.target.value }),
              }, modelOptions),
              h('span', { className: 'wsp-spacer', key: 'sp' }),
              h(Button, {
                key: 'go',
                variant: 'outline',
                size: 'sm',
                disabled: busy,
                icon: h(IconEnhanceOutline16, {}),
                onClick: () => void this.tune(),
              }, state.busy === 'tune' ? '生成中…' : '生成建议'),
            ]),
            h(Input, {
              key: 'ins',
              value: state.instruction,
              placeholder: '补充要求（可选）：例如「先给结论再给证据」「加入禁止外传内部数据的约束」',
              'aria-label': '对 AI 的补充要求',
              onChange: (event) => this.onChange({ instruction: event.target.value }),
            }),
            h('span', { className: 'wsp-hint', key: 'h' }, `使用当前模型 ${state.model === '' ? '（DSH 默认）' : state.model} 生成一版建议，只显示在下面，不会自动保存。`),
            state.proposal === '' ? null : h('div', { className: 'wsp-proposal', key: 'prop' }, [
              h('div', { className: 'wsp-row-head', key: 'ph', style: { padding: 0, minHeight: 'auto' } }, [
                h('span', { className: 'wsp-label', key: 'l' }, 'AI 建议（还没保存）'),
                h('span', { className: 'wsp-spacer', key: 'sp' }),
                h(Button, { key: 'use', variant: 'primary', size: 'sm', onClick: () => this.onChange({ draft: Object.assign({}, draft, { text: state.proposal }), proposal: '', status: '建议已替换到编辑区' }) }, '采用'),
                h(Button, { key: 'app', variant: 'ghost', size: 'sm', onClick: () => this.onChange({ draft: Object.assign({}, draft, { text: `${draft.text.trim()}\n\n${state.proposal.trim()}\n` }), proposal: '', status: '建议已追加到编辑区' }) }, '追加'),
                h(Button, { key: 'drop', variant: 'ghost', size: 'sm', onClick: () => this.onChange({ proposal: '' }) }, '放弃'),
              ]),
              h('div', { className: 'wsp-proposal-body', key: 'pb' }, h(SafeMarkdown, { text: state.proposal })),
            ]),
          ]) : null)

          // The wrapper is always in the document; the card's own `wsp-card-open` class drives its transition.
          return h('div', {
            className: 'wsp-card-body-wrap',
            key: `b${persona.id}`,
          }, [h('div', { className: 'wsp-card-body', key: 'body' }, [
            h('div', { className: 'wsp-card-body-inner', key: 'inner' }, [
            h('div', { className: 'wsp-field-row', key: 'name' }, [
              h('div', { className: 'wsp-field', key: 'f', style: { flex: 1 } }, [
                h('span', { className: 'wsp-label', key: 'l' }, '名称'),
                h(Input, {
                  key: 'i',
                  value: draft.name,
                  'aria-label': '人设名称',
                  placeholder: '例如：前端项目助手 / 安全值班 / 代码审查',
                  onChange: (event) => this.patchDraft({ name: event.target.value }),
                }),
              ]),
              h('div', { className: 'wsp-field', key: 'sw' }, [
                h('span', { className: 'wsp-label', key: 'l' }, '状态'),
                h(Switch, {
                  checked: draft.enabled,
                  label: draft.enabled ? '启用' : '停用',
                  onChange: (next) => this.patchDraft({ enabled: next }),
                }),
              ]),
            ]),
            h('div', { className: 'wsp-field-row', key: 'fallback' }, [
              h('div', { className: 'wsp-field', key: 'f' }, [
                h('span', { className: 'wsp-label', key: 'l' }, '默认人设'),
                h('div', { className: 'wsp-kind', key: 'k', role: 'group', 'aria-label': '默认人设' }, [
                  h(Switch, {
                    key: 'fb',
                    checked: draft.fallback === true,
                    label: '作为默认人设：未命中任何位置的会话都用它（同一时刻只能有一条）',
                    onChange: (next) => this.patchDraft({ fallback: next }),
                  }),
                ]),
              ]),
            ]),
            h('div', { className: 'wsp-field-row', key: 'mode' }, [
              h('div', { className: 'wsp-field', key: 'f' }, [
                h('span', { className: 'wsp-label', key: 'l' }, '注入方式'),
                h('div', { className: 'wsp-kind', key: 'k', role: 'group', 'aria-label': '注入方式' }, [
                  h(Pill, { key: 'a', active: draft.mode !== 'replace', title: '两句都生效：先 DSH 自带身份，再这条人设', onClick: () => this.patchDraft({ mode: 'append' }) }, '追加'),
                  h(Pill, { key: 'r', active: draft.mode === 'replace', title: '只用这条人设：DSH 自带的身份句与部署身份都去掉（Agent 预设自己写的身份不动）', onClick: () => this.patchDraft({ mode: 'replace' }) }, '替换'),
                ]),
              ]),
              h('span', { className: 'wsp-hint', key: 'h', style: { flex: '1 1 200px', minWidth: '160px' } },
                draft.mode === 'replace'
                  ? '替换：DSH 自带的身份句和部署身份说明都去掉，只用这条人设。'
                  : '追加：DSH 自带的身份说明保留，这条人设接在后面。'),
            ]),
            h('div', { className: 'wsp-group', key: 'scope' }, [
              h('div', { className: 'wsp-row-head', key: 'gh', style: { padding: 0, minHeight: 'auto' } }, [
                h('span', { className: 'wsp-sect-title', key: 't' }, '用在哪些地方'),
                h('span', { className: 'wsp-spacer', key: 'sp' }),
                h('span', { className: 'wsp-hint', key: 'h' }, '满足任意一行就生效；越具体越优先（会话 > 工作区，精确 > 前缀/正则），同样具体才看列表顺序'),
              ]),
              ...targetRows,
              h('div', { className: 'wsp-row-head', key: 'add', style: { padding: 0, minHeight: 'auto' } }, [
                h(Button, {
                  key: 'add',
                  variant: 'ghost',
                  size: 'sm',
                  icon: h(IconPlusOutline16, {}),
                  onClick: () => this.addTarget(),
                }, '再加一个位置'),
                h('span', { className: 'wsp-spacer', key: 'sp' }),
                h('span', { className: targets.length === 0 ? 'wsp-hint wsp-warn' : 'wsp-hint', key: 'h' }, targets.length === 0
                  ? (draft.fallback === true
                    ? '一个位置都没加，但它是默认人设 → 所有未命中任何位置的会话都用它'
                    : '一个位置都没加 → 这条人设不生效，相关会话继续使用 DSH 自带的 system prompt')
                  : `共 ${targets.length} 个位置`),
              ]),
            ]),
            h('div', { className: 'wsp-field', key: 'body' }, [
              h('div', { className: 'wsp-row-head', key: 'bh', style: { padding: 0, minHeight: 'auto' } }, [
                h('span', { className: 'wsp-sect-title', key: 't' }, '人设内容（Markdown）'),
                h('span', { className: 'wsp-spacer', key: 'sp' }),
                h(Button, { key: 'e', variant: state.pane === 'edit' ? 'outline' : 'ghost', size: 'sm', onClick: () => this.onChange({ pane: 'edit' }) }, '编辑'),
                h(Button, { key: 'p', variant: state.pane === 'preview' ? 'outline' : 'ghost', size: 'sm', onClick: () => this.onChange({ pane: 'preview' }) }, '预览'),
              ]),
              h('div', { className: 'wsp-editor', key: 'ed' }, state.pane === 'edit'
                ? h('textarea', {
                  className: 'wsp-textarea',
                  'aria-label': '人设 Markdown 正文',
                  spellCheck: false,
                  placeholder: '在这里写人设。可以用 {{model}} 和 {{cwd}}，发送时会替换成当前的值。\n\n留空表示：这条人设匹配到的会话，不加任何人设。',
                  value: draft.text,
                  onChange: (event) => this.patchDraft({ text: event.target.value }),
                })
                : h('div', { className: 'wsp-preview' }, draft.text.trim() === ''
                  ? h('span', { className: 'wsp-preview-empty' }, '（正文为空 → 这些地方不加人设）')
                  : h(SafeMarkdown, { text: draft.text }))),
            ]),
            tuneBlock,
            h('div', { className: 'wsp-foot', key: 'foot' }, [
              h('span', { className: 'wsp-caption', key: 'c' }, `${draft.text.length} 字 · ⌘/Ctrl+S 保存`),
              h('div', { className: 'wsp-actions', key: 'a' }, [
                this.state.prefs?.history === true
                  ? h(Button, {
                    key: 'ver',
                    variant: 'ghost',
                    size: 'sm',
                    disabled: busy,
                    title: '查看这条人设的版本历史',
                    onClick: () => void this.openVersions(draft.id),
                  }, '版本历史')
                  : null,
                h(Button, { key: 'dup', variant: 'ghost', size: 'sm', disabled: busy, onClick: () => void this.duplicate(draft.id) }, '复制'),
                state.confirmDelete === draft.id
                  ? h(Button, { key: 'del2', variant: 'ghost', size: 'sm', className: 'wsp-icon-btn-danger', disabled: busy, onClick: () => void this.remove(draft.id) }, '确认删除')
                  : h(Button, {
                    key: 'del',
                    variant: 'ghost',
                    size: 'sm',
                    className: 'wsp-icon-btn-danger',
                    disabled: busy,
                    icon: h(IconTrashOutline16, {}),
                    onClick: () => this.onChange({ confirmDelete: draft.id }),
                  }, '删除'),
                h('kbd', { className: 'wsp-kbd', key: 'kbd', title: '保存的快捷键' }, `${MOD_KEY}S`),
                h(Button, {
                  key: 'save',
                  variant: 'primary',
                  size: 'sm',
                  disabled: busy,
                  title: `保存（${MOD_KEY}S）`,
                  ...(state.busy === 'save' ? {} : { icon: h(IconCheckOutline14, {}) }),
                  onClick: () => void this.save(),
                }, state.busy === 'save' ? '保存中…' : '保存'),
              ]),
            ]),
            ]),
          ])])
        }

        // Overlaps worth warning about: an exact row that an *earlier* persona's
        // pattern row also matches — that earlier row wins, so the exact claim
        // below never fires. Patterns are undecidable in general; this is the
        // detectable and actionable case.
        const conflicts = new Map()
        const patternHits = (row, kind, value) => {
          if (row.kind !== kind || row.value.trim() === '') return false
          const needle = row.value.trim()
          if (row.match === 'exact') return false
          if (row.match === 'prefix') return value.startsWith(needle)
          if (row.match === 'contains') return value.includes(needle)
          if (row.match === 'regex') {
            try {
              return new RegExp(needle).test(value)
            } catch {
              return false
            }
          }
          return false
        }
        const enabled = personas.filter((persona) => persona.enabled)
        for (let i = 0; i < enabled.length; i += 1) {
          for (let j = i + 1; j < enabled.length; j += 1) {
            const winner = enabled[i]
            const loser = enabled[j]
            for (const row of loser.targets ?? []) {
              if (row.match !== 'exact' || row.value.trim() === '') continue
              if (!(winner.targets ?? []).some((candidate) => patternHits(candidate, row.kind, row.value))) continue
              const notes = conflicts.get(loser.id) ?? []
              const note = `这条规则（${row.kind === 'workspace' ? '工作区' : '会话'} ${row.value}）会被上面的「${winner.name}」先命中`
              if (!notes.includes(note)) notes.push(note)
              conflicts.set(loser.id, notes)
            }
          }
        }

        const needle = state.filter.trim().toLowerCase()
        const matches = (persona) => [
          persona.name,
          ...(persona.targets ?? []).map((target) => targetLabel(target)),
          ...(persona.targets ?? []).map((target) => target.value),
        ].join(' ').toLowerCase().includes(needle)
        const visible = needle === '' ? personas : personas.filter(matches)
        const searchRow = personas.length < 4 ? null : h('div', { className: 'wsp-search', key: 'search' }, [
          h(Input, {
            value: state.filter,
            placeholder: '搜索人设：名称、工作区、会话',
            'aria-label': '搜索人设',
            onChange: (event) => this.onChange({ filter: event.target.value }),
          }),
          state.filter === '' ? null : h(Button, {
            key: 'clear',
            variant: 'ghost',
            size: 'sm',
            onClick: () => this.onChange({ filter: '' }),
          }, '清空'),
        ])


        const conflictNotice = conflicts.size === 0 ? null : h('div', { className: 'wsp-conflict-notice', key: 'conflicts' }, [
          h(IconWarningOutline16, { key: 'i' }),
          `${conflicts.size} 条人设的范围可能被上面的人设先命中（鼠标悬停对应卡片看原因）`,
        ])

        const cards = personas.length === 0
          ? [h('div', { className: 'wsp-empty-card', key: 'empty' }, [
            h('span', { key: 't' }, '还没有人设。新建一条，选好它用在哪些工作区或会话上，再打开开关。'),
            h(Button, { key: 'new', variant: 'primary', size: 'sm', icon: h(IconPlusOutline16, {}), onClick: () => void this.create() }, '新建人设'),
          ])]
          : visible.length === 0
            ? [h('div', { className: 'wsp-empty-card', key: 'nomatch' }, `没有匹配「${state.filter}」的人设`)]
            : [...visible.map((persona, index) => h('div', {
            key: persona.id,
            className: [
              state.openId === persona.id ? 'wsp-card wsp-card-open' : 'wsp-card',
              needle !== '' ? '' : (state.dropIndex === index ? 'wsp-drop-before' : state.dropIndex === index + 1 ? 'wsp-drop-after' : ''),
              state.dragId === persona.id ? 'wsp-dragging' : '',
            ].filter(Boolean).join(' '),
            onDragOver: needle !== '' || state.dragId === undefined ? undefined : (event) => {
              event.preventDefault()
              const rect = event.currentTarget.getBoundingClientRect()
              const boundary = event.clientY > rect.top + rect.height / 2 ? index + 1 : index
              if (state.dropIndex !== boundary) this.onChange({ dropIndex: boundary })
            },
            onDrop: needle !== '' || state.dragId === undefined ? undefined : (event) => {
              event.preventDefault()
              void this.drop()
            },
          }, [
            cardHead(persona, index),
            // Always rendered: the scope line collapses through its own CSS transition when the card opens, in
            // the opposite direction from the body. Mounting and unmounting it instead made the whole card jump
            // by its height the instant a card was opened or closed.
            scopeLines(persona),
            cardBody(persona),
          ])), h('div', {
            className: 'wsp-add-row',
            key: 'add',
            role: 'button',
            tabIndex: 0,
            'aria-label': '新建人设',
            onClick: () => void this.create(),
            onKeyDown: (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                void this.create()
              }
            },
          }, [h(IconPlusOutline16, { key: 'i' }), h('span', { key: 't' }, busy ? '正在新建…' : '新建人设')])]

        // ── status
        // Success/failure feedback is a toast: it never reserves layout, so an idle
        // page has no empty bar sitting over the content.
        const status = state.error !== ''
          ? h('div', { className: 'wsp-status wsp-status-err', key: 'st', 'aria-live': 'polite' }, state.error)
          : state.status === ''
            ? null
            : h(Toast, {
              // Keyed on the sequence, not on a constant: a repeated sentence has to mount a fresh
              // toast. With a fixed key React reuses the instance, its dismiss timer keeps running,
              // and the second flip of a switch produced no toast at all.
              key: `st-${String(state.statusSeq)}`,
              text: state.status,
              icon: h(IconCheckOutline14, {}),
              onDone: this.clearStatus,
            })

        const history = state.history
        const historyModal = h(Modal, {
          key: 'history',
          className: 'wsp-chat-modal',
          contentClassName: 'wsp-chat-content',
          open: history !== undefined,
          closeLabel: '关闭',
          onClose: () => this.onChange({ history: undefined }),
          title: history === undefined ? '' : (sessionById(history.id)?.title ?? `会话 ${history.id}`),
          description: history === undefined ? undefined : [
            history.cwd,
            `已显示 ${history.shown ?? 0} 条`,
            (history.skipped ?? 0) > 0 ? `已隐藏 ${history.skipped} 条插件注入内容（工作区指令、skill 目录等）` : null,
          ].filter(Boolean).join(' · '),
          footer: history === undefined || history.unavailable === true ? null : h('div', { className: 'wsp-actions', key: 'f' }, [
            h('span', { className: 'wsp-caption', key: 'c' }, history.mode === 'tail'
              ? `只显示最后一次往来（共 ${history.total ?? 0} 条消息，从结尾定位）`
              : history.done === true
                ? `已读完整条会话 · ${history.shown ?? 0} 条消息`
                : `已读到 ${history.shown ?? 0} 条（从会话开头顺序读）`),
            h(Button, {
              key: 'all',
              variant: 'ghost',
              size: 'sm',
              disabled: state.historyBusy !== undefined,
              onClick: () => void (history.mode === 'tail' ? this.readHeadHistory() : this.readTailHistory()),
            }, history.mode === 'tail' ? '从头看' : '跳到最新'),
            h(Button, {
              key: 'more',
              variant: 'outline',
              size: 'sm',
              disabled: state.historyBusy !== undefined || history.mode === 'tail' || history.done === true,
              onClick: () => void this.loadMoreHistory(),
            }, state.historyBusy === history.id ? '读取中…' : '继续读后面的'),
          ]),
        }, history === undefined ? null : (history.available === false
          ? h('div', { className: 'wsp-hint' }, history.error ?? (history.unavailable
            ? '宿主没有提供读取这条会话的接口（可能是 DSH 版本差异）。'
            : '这条会话里没有可显示的消息。'))
          : h('div', { className: 'wsp-chat' }, (history.messages ?? []).map((message, i) => {
            const mine = message.role === 'user'
            return h('div', { className: mine ? 'wsp-msg wsp-msg-mine' : 'wsp-msg', key: `m${i}` }, [
              h('span', { className: 'wsp-avatar', key: 'a', 'aria-hidden': 'true' },
                h(mine ? IconUserOutline16 : IconAgentPresetOutline16, {})),
              h('div', { className: 'wsp-msg-col', key: 'c' }, [
                h('span', { className: 'wsp-msg-who', key: 'w' }, [
                  mine ? '你' : 'Agent',
                ]),
                h('div', { className: mine ? 'wsp-bubble wsp-bubble-mine' : 'wsp-bubble', key: 'b' }, [
                  h(SafeMarkdown, { key: 'md', text: message.text }),
                  message.truncated === true && message.expanded !== true
                  ? h('div', { className: 'wsp-trunc', key: 'trunc' }, [
                  h(IconWarningOutline16, { key: 'i' }),
                  h('span', { className: 'wsp-trunc-text', key: 't' }, `内容过长，只显示开头（前 ${(message.shortText ?? message.text ?? '').length} 字）`),
                  h('button', {
                  key: 'exp',
                  type: 'button',
                  className: 'wsp-expand-btn',
                  disabled: state.historyBusy === `msg:${i}`,
                  title: '读取这条消息的完整内容（只重画这一个气泡）',
                  onClick: () => void this.expandMessage(i),
                  }, [
                  h(IconChevronDownOutline14, { key: 'i' }),
                  h('span', { key: 'l' }, state.historyBusy === `msg:${i}` ? '展开中…' : '展开全文'),
                  ]),
                  ])
                  : message.expanded === true
                  ? h('div', { className: 'wsp-trunc wsp-trunc-quiet', key: 'trunc' }, [
                  h('span', { className: 'wsp-trunc-text', key: 't' }, '已显示全文'),
                  h('button', {
                  key: 'exp',
                  type: 'button',
                  className: 'wsp-expand-btn',
                  disabled: state.historyBusy === `msg:${i}`,
                  title: '只显示前一段',
                  onClick: () => void this.collapseMessage(i),
                  }, [
                  h(IconChevronUpOutline14, { key: 'i' }),
                  h('span', { key: 'l' }, '收起全文'),
                  ]),
                  ])
                  : null
                ]),

              ]),
            ])
          }))))

        const prefs = state.prefs ?? DEFAULT_PREFS
        const prefsRow = h('div', { className: 'wsp-prefs', key: 'prefs' }, [
          h(Switch, {
            key: 'settings',
            checked: prefs.showSettings !== false,
            label: '在设置左栏显示「Agent 人设」',
            hint: '设置对话框左侧的「Agent 人设」入口。关掉后仍在「插件 → dsh-agent-persona」这个页面里改人设，所以随时能回来。',
            onChange: (next) => this.setPref({ showSettings: next }),
          }),
          h(Switch, {
            key: 'auto',
            checked: prefs.autosave === true,
            label: '编辑后自动保存',
            hint: '编完正文或改完适用范围就立刻写入存储，不用再点保存。关掉后由你手动点保存。',
            onChange: (next) => this.setPref({ autosave: next }),
          }),
          h(Switch, {
            key: 'tab',
            checked: prefs.showTab !== false,
            label: '在对话页显示「人设」标签',
            hint: '在每条会话顶部显示「人设」标签：能看到这条会话命中了哪条人设、实际发出去的 system prompt，并就地管理全部人设。',
            onChange: (next) => this.setPref({ showTab: next }),
          }),
          ...(sidebarProbe() === undefined ? [] : [h(Switch, {
            key: 'side',
            checked: prefs.showSidebar !== false,
            label: '注册到 dsh-better-sidebar',
            hint: '把这个页面挂进 dsh-better-sidebar 的右侧栏；在它的「侧边卡片 → 侧边栏内容」里会多出「Agent 人设」。注销即刻移除。',
            onChange: (next) => this.setPref({ showSidebar: next }),
          })]),
          h(Switch, {
            key: 'guard',
            checked: prefs.guard !== false,
            label: '禁止模型改写人设文件',
            hint: '按能力判定：任何会写入或删除人设存储（含它的历史文件与备份副本）的工具调用都会被拒，不看工具叫什么名字；读取、搜索、把路径写进笔记都不受影响。这是行为层面的限制，不是安全边界：本机上的其它程序仍可修改。',
            onChange: (next) => this.setPref({ guard: next }),
          }),
          h(Switch, {
            key: 'history',
            checked: prefs.history === true,
            label: '保存人设版本历史',
            hint: '打开后每次保存都会把这次的正文改动记成一条 diff（另存 personas.history.json），可以在编辑器的「版本历史」里对比，并把任意一条恢复成当前正文。只记正文，不记名称与范围。',
            onChange: (next) => this.setPref({ history: next }),
          }),
        ])

        const pendingDelete = state.confirmDelete === undefined || state.confirmDelete === null
          ? undefined
          : personas.find((item) => item.id === state.confirmDelete)
        const confirmModal = pendingDelete === undefined ? null : h(Modal, {
          key: 'confirm',
          open: true,
          closeLabel: '关闭',
          onClose: () => this.onChange({ confirmDelete: undefined }),
          title: '删除这条人设？',
          description: `「${pendingDelete.name}」会从存储里移除，无法撤销。`,
          footer: h('div', { className: 'wsp-form-actions' }, [
            h(Button, { key: 'cancel', variant: 'outline', size: 'sm', onClick: () => this.onChange({ confirmDelete: undefined }) }, '取消'),
            h(Button, { key: 'ok', variant: 'primary', size: 'sm', disabled: busy, onClick: () => void this.remove(pendingDelete.id) }, '删除'),
          ]),
        }, h('div', { className: 'wsp-card-note' }, `名称：${pendingDelete.name}　·　${pendingDelete.chars} 字　·　${pendingDelete.targets?.length ?? 0} 条适用范围`))

        // ── version history modal: list on the left, the selected diff on the right
        const versionsState = state.versions
        const diffState = state.versionDiff
        const versionRows = versionsState === undefined
          ? []
          : [...(versionsState.versions ?? [])].reverse()
        const diffLines = []
        if (diffState !== undefined) {
          for (const op of diffState.ops ?? []) {
            if (op.t === '=') {
              diffLines.push(h('div', { className: 'wsp-diff-skip', key: `s${diffLines.length}` }, `⋯ ${op.n} 行未改动`))
              continue
            }
            for (const line of op.lines ?? []) {
              diffLines.push(h('div', {
                className: `wsp-diff-line ${op.t === '+' ? 'wsp-diff-add' : 'wsp-diff-del'}`,
                key: `d${diffLines.length}`,
              }, `${op.t === '+' ? '+' : '−'} ${line === '' ? ' ' : line}`))
            }
          }
        }
        const versionsModal = versionsState === undefined && state.versionsError === '' ? null : h(Modal, {
          key: 'versions',
          open: true,
          closeLabel: '关闭',
          onClose: () => this.onChange({ versions: undefined, versionDiff: undefined, versionsError: '', versionIndex: undefined }),
          title: `版本历史${versionsState?.name === undefined ? '' : ` · ${versionsState.name}`}`,
          description: '每次保存记一条正文 diff。恢复会把选中的版本写回当前人设，并作为一条新记录，所以恢复本身也能再回滚。',
          footer: h('div', { className: 'wsp-form-actions' }, [
            h(Button, {
              key: 'close',
              variant: 'outline',
              size: 'sm',
              onClick: () => this.onChange({ versions: undefined, versionDiff: undefined, versionsError: '', versionIndex: undefined }),
            }, '关闭'),
            h(Button, {
              key: 'delete',
              variant: 'outline',
              size: 'sm',
              disabled: state.versionsBusy !== '' || state.versionIndex === undefined || diffState === undefined,
              onClick: () => void this.deleteVersion(state.versionIndex),
            }, state.versionsBusy === 'delete' ? '删除中…' : state.versionConfirm === true ? '再点一次：删除' : '删除此版本'),
            h(Button, {
              key: 'restore',
              variant: 'primary',
              size: 'sm',
              disabled: state.versionsBusy !== '' || state.versionIndex === undefined || diffState === undefined,
              onClick: () => void this.restoreVersion(state.versionIndex),
            }, state.versionsBusy === 'restore' ? '恢复中…' : '恢复到此版本'),
          ]),
        }, h('div', { className: 'wsp-versions' }, [
          h('div', { className: 'wsp-versions-list', key: 'l' }, versionRows.length === 0
            ? h('div', { className: 'wsp-card-note' }, state.versionsError !== ''
              ? state.versionsError
              : '还没有历史版本：先在开关里打开「保存人设版本历史」，然后保存一次正文。')
            : versionRows.map((version) => h('button', {
              type: 'button',
              key: version.index,
              className: `wsp-version-row${state.versionIndex === version.index ? ' is-active' : ''}`,
              onClick: () => void this.readVersion(version.index),
            }, [
              h('span', { className: 'wsp-version-title', key: 't' }, `第 ${version.index + 1} 版`),
              h('span', { className: 'wsp-version-meta', key: 'm' },
                `${String(version.at).replace('T', ' ').slice(5, 19)}　+${version.added} / −${version.removed}`),
              h('span', { className: 'wsp-version-hash', key: 'h' }, `${version.hash ?? ''}`),
              h('span', { className: 'wsp-version-preview', key: 'p' }, version.preview || '（无可显示的改动行）'),
            ]))),
          h('div', { className: 'wsp-versions-diff', key: 'd' }, diffState === undefined
            ? h('div', { className: 'wsp-card-note' }, '左侧选一个版本，这里显示它相对上一版的改动。')
            : [
              h('div', { className: 'wsp-diff-head', key: 'h' },
                `${String(diffState.at).replace('T', ' ').slice(0, 19)}　·　${diffState.action === 'restore' ? '恢复' : diffState.action === 'create' ? '新建' : '修改'}　·　+${diffState.added} / −${diffState.removed}　·　${diffState.hash ?? ''}`),
              h('div', { className: 'wsp-diff-body', key: 'b' }, diffLines),
            ]),
        ]))

        // A store that could not be read is worth interrupting for: the page shows an empty list, which
        // otherwise looks exactly like "I have not created anything yet", and the next save would replace
        // the file. The note says what happened, where the original is, and what the next save will do.
        const health = view?.storeHealth
        const healthNote = health === undefined || health.status === 'ok' ? null : h('div', {
          className: `wsp-alert wsp-alert-${health.status}`,
          key: 'health',
          role: 'status',
        }, health.status === 'reset'
          ? [
            h('strong', { key: 't' }, '人设文件读不出来，已从空存储开始'),
            h('span', { key: 'r' }, `原因：${health.reason ?? '未知'}`),
            h('code', { key: 'p' }, health.path),
            h('span', { key: 'w' }, '现在保存不会丢掉它：写入之前会先把原文件复制到同目录的 personas.json.bak-<时间戳>。'),
          ]
          : [
            h('strong', { key: 't' }, '已保留读不出来的人设文件'),
            h('span', { key: 'r' }, '本次保存之前已把原文件复制到：'),
            h('code', { key: 'p' }, health.backupPath ?? ''),
            h('span', { key: 'w' }, '需要恢复时，把这份备份复制回原名并重启 dsh web 即可。'),
          ])

        const transfer = state.transfer
        const transferRow = h('div', { className: 'wsp-transfer', key: 'transfer' }, [
          h(Button, { key: 'export', variant: 'outline', size: 'sm', disabled: view === undefined, onClick: () => void this.exportPersonas() }, '导出人设'),
          h(Button, { key: 'import', variant: 'outline', size: 'sm', disabled: view === undefined, onClick: () => this.openImport() }, '导入人设'),
          h('span', { className: 'wsp-caption', key: 'c' }, '导出为一份 JSON 文件；导入的人设一律新建并停用。'),
        ])

        const importSummary = transfer === undefined
          ? ''
          : transfer.busy === true
            ? '正在导入…'
            : transfer.preview === undefined
              ? '还没有可导入的内容'
              : `共 ${transfer.preview.length} 条 · ${transfer.preview.reduce((sum, item) => sum + item.text.length, 0)} 字 · 全部新建并停用`

        const importModal = transfer === undefined ? null : h(Modal, {
          key: 'import',
          className: 'wsp-import-modal',
          contentClassName: 'wsp-import-content',
          open: true,
          closeLabel: '关闭',
          onClose: () => this.closeImport(),
          title: '导入人设',
          description: '选一个导出的 .json 文件，或把内容粘贴到下面。导入的人设一律新建并停用，默认人设不会被替换。',
          footer: h('div', { className: 'wsp-form-actions' }, [
            h('span', { className: 'wsp-caption', key: 'c' }, importSummary),
            h('span', { className: 'wsp-grow', key: 'g' }),
            h(Button, { key: 'cancel', variant: 'ghost', size: 'sm', disabled: transfer.busy === true, onClick: () => this.closeImport() }, '取消'),
            h(Button, {
              key: 'apply',
              variant: 'primary',
              size: 'sm',
              disabled: transfer.busy === true || transfer.preview === undefined,
              onClick: () => void this.applyImport(),
            }, transfer.busy === true ? '导入中…' : transfer.preview === undefined ? '导入' : `导入 ${transfer.preview.length} 条`),
          ]),
        }, h('div', { className: 'wsp-import' }, [
          h('div', { className: 'wsp-import-source', key: 'source' }, [
            h('input', {
              key: 'file',
              ref: this.importFileRef,
              className: 'wsp-import-file',
              type: 'file',
              accept: 'application/json,.json',
              onChange: (event) => void this.pickImportFile(event),
            }),
            h(Button, {
              key: 'pick',
              variant: 'outline',
              size: 'sm',
              icon: h(IconFolderOpen16, {}),
              onClick: () => this.importFileRef.current?.click(),
            }, '选择文件'),
            h('span', { className: 'wsp-caption', key: 'name' }, transfer.fileName ?? '或把 JSON 粘贴到下面'),
          ]),
          h('div', { className: 'wsp-import-editor', key: 'editor' }, [
            h('pre', { className: 'wsp-import-highlight', key: 'hl', 'aria-hidden': 'true', ref: this.importHighlightRef },
              highlightJson(transfer.text ?? '') ?? h('span', { className: 'wsp-import-highlight-plain' }, transfer.text ?? '')),
            h('textarea', {
              key: 'text',
              className: 'wsp-import-text',
              spellCheck: false,
              placeholder: '{ "personas": [ … ] }',
              value: transfer.text ?? '',
              ref: this.importTextRef,
              onScroll: (event) => this.syncImportScroll(event.target),
              onChange: (event) => this.onImportText(event.target.value),
            }),
          ]),
          transfer.error === undefined || transfer.error === ''
            ? null
            : h('div', { className: 'wsp-import-error', key: 'error' }, [
              h(IconWarningOutline16, { key: 'i' }),
              h('span', { key: 't' }, transfer.error),
            ]),
          transfer.parsing === true
            ? h('div', { className: 'wsp-import-hint', key: 'parsing' }, '正在读取…')
            : null,
          transfer.preview === undefined
            ? null
            : h('div', { className: 'wsp-import-result', key: 'result' }, [
              h('ul', { className: 'wsp-import-preview', key: 'list' },
                transfer.preview.slice(0, 40).map((item, index) => h('li', { key: `p${index}` }, [
                  h('span', { className: 'wsp-import-name', key: 'n' }, item.name),
                  h('span', { className: 'wsp-import-grow', key: 'g' }),
                  h('span', { className: 'wsp-import-meta', key: 'm' }, `${item.text.length} 字 · ${item.targets.length} 条规则${item.droppedTargets > 0 ? ` · ${item.droppedTargets} 条无效已略过` : ''}`),
                ]))),
              transfer.preview.length > 40
                ? h('div', { className: 'wsp-import-hint', key: 'more' }, `只列出前 40 条，共 ${transfer.preview.length} 条`)
                : null,
              h('div', { className: 'wsp-import-replace', key: 'replace' }, [
                h(Switch, {
                  key: 'sw',
                  checked: transfer.replace === true,
                  label: '导入时替换现有列表',
                  onChange: (next) => this.onChange({ transfer: { ...transfer, replace: next } }),
                }),
                h('span', { className: 'wsp-caption', key: 'note' }, transfer.replace === true
                  ? `会先删除现有 ${view?.personas?.length ?? 0} 条，无法撤销`
                  : `现有 ${view?.personas?.length ?? 0} 条保持不变`),
              ]),
            ]),
        ]))

        return h('div', rootProps, [header, healthNote, prefsRow, transferRow, searchRow, conflictNotice, h('div', { className: 'wsp-cards', key: 'cards' }, cards), status, historyModal, confirmModal, versionsModal, importModal])
      }
    }

    // ── the plugin's own configuration page ─────────────────────────────────

    /**
     * The「界面与功能」section on the plugin's page in the Plugins panel (`plugins.bundle.config`,
     * keyed by the bundle package name). Same preferences as the Settings page, rendered where the
     * plugin is installed and switched on: once the Settings entry is hidden, this page is the way
     * back in. No form and no staged edits — every switch saves immediately, so the page and this
     * section never disagree about what is on.
     */
    class PluginConfigSection extends React.Component {
      constructor(props) {
        super(props)
        this.state = { prefs: readPrefs(), status: '', error: '' }
        this.mounted = false
        this.onChange = (patch) => {
          if (!this.mounted) return
          this.setState(patch)
        }
      }

      componentDidMount() {
        this.mounted = true
      }

      componentWillUnmount() {
        this.mounted = false
      }

      api() {
        return apiOf(this.props)
      }

      unwrap(raw) {
        return unwrapEnvelope(raw)
      }

      setPref(patch) {
        this.onChange({ error: '' })
        persistPrefs(this.api(), (result) => this.unwrap(result), this.state.prefs ?? DEFAULT_PREFS, patch, (update) => {
          if (update === null || typeof update !== 'object') return
          const next: { prefs?: unknown; status?: string } = {}
          if (update.prefs !== undefined) next.prefs = update.prefs
          if (update.view !== undefined && update.view !== null && update.view.prefs !== undefined) next.prefs = update.view.prefs
          if (typeof update.status === 'string') next.status = update.status
          this.onChange(next)
        })
      }

      render() {
        const prefs = this.state.prefs ?? DEFAULT_PREFS
        const rows = [
          h(Switch, {
            key: 'auto',
            checked: prefs.autosave === true,
            label: '编辑后自动保存',
            hint: '编完正文或改完适用范围就立刻写入存储，不用再点保存。关掉后由你手动点保存。',
            onChange: (next) => this.setPref({ autosave: next }),
          }),
          h(Switch, {
            key: 'settings',
            checked: prefs.showSettings !== false,
            label: '在设置左栏显示「Agent 人设」',
            hint: '设置对话框左侧的「Agent 人设」入口。关掉后仍在「插件 → dsh-agent-persona」这个页面里改人设，所以随时能回来。',
            onChange: (next) => this.setPref({ showSettings: next }),
          }),
          h(Switch, {
            key: 'tab',
            checked: prefs.showTab !== false,
            label: '在对话页显示「人设」标签',
            hint: '在每条会话顶部显示「人设」标签：能看到这条会话命中了哪条人设、实际发出去的 system prompt，并就地管理全部人设。',
            onChange: (next) => this.setPref({ showTab: next }),
          }),
          ...(sidebarProbe() === undefined ? [] : [h(Switch, {
            key: 'side',
            checked: prefs.showSidebar !== false,
            label: '注册到 dsh-better-sidebar',
            hint: '把这个页面挂进 dsh-better-sidebar 的右侧栏；在它的「侧边卡片 → 侧边栏内容」里会多出「Agent 人设」。注销即刻移除。',
            onChange: (next) => this.setPref({ showSidebar: next }),
          })]),
          h(Switch, {
            key: 'history',
            checked: prefs.history === true,
            label: '保存人设版本历史',
            hint: '打开后每次保存都会把这次的正文改动记成一条 diff（另存 personas.history.json），可以在编辑器的「版本历史」里对比，并把任意一条恢复成当前正文。只记正文，不记名称与范围。',
            onChange: (next) => this.setPref({ history: next }),
          }),
          h(Switch, {
            key: 'guard',
            checked: prefs.guard !== false,
            label: '禁止模型改写人设文件',
            hint: '按能力判定：任何会写入或删除人设存储（含它的历史文件与备份副本）的工具调用都会被拒，不看工具叫什么名字；读取、搜索、把路径写进笔记都不受影响。这是行为层面的限制，不是安全边界：本机上的其它程序仍可修改。',
            onChange: (next) => this.setPref({ guard: next }),
          }),
        ]
        return h('div', { className: 'wsp-plugin-config' }, [
          h('div', { className: 'wsp-plugin-config-head', key: 'head' }, [
            h('span', { className: 'wsp-plugin-config-title', key: 'title' }, '界面与功能'),
            h('span', { className: 'wsp-plugin-config-note', key: 'note' }, '开关立刻生效，并写进人设文件'),
          ]),
          h('p', { className: 'wsp-plugin-config-desc', key: 'desc' }, '决定这个插件在 DSH 里出现在哪，以及编辑时有哪些保护。人设内容仍在「设置 → Agent 人设」里编辑；把设置左栏入口关掉后，这个页面就是回来的路。'),
          h('div', { className: 'wsp-plugin-config-grid', key: 'grid' }, rows),
          this.state.error === '' ? null : h('div', { className: 'wsp-plugin-config-status is-error', key: 'err', role: 'alert' }, this.state.error),
          this.state.status === '' ? null : h('div', { className: 'wsp-plugin-config-status', key: 'status', role: 'status', 'aria-live': 'polite' }, this.state.status),
        ])
      }
    }

    // ── plugin ──────────────────────────────────────────────────────────────

    const inject = ['slots', 'remote', 'connection']

    function apply(ctx) {
      const style = injectStyles()
      ctx.effect(() => () => {
        style.remove()
        if (styleElement === style) styleElement = undefined
      }, `${NS}: styles`)

      // Register SYNCHRONOUSLY so the entry is live for the renderer's first pass. The two seat switches
      // own a registration each and keep its disposer, so turning one off takes the entry away right then
      // — the preference is the source of truth, and both the Settings page and the plugin's own page on
      // the Plugins panel write it.
      let tabSeatMounted = false
      let settingsSeatMounted = false
      let disposeTabSeat
      let disposeSettingsSeat
      const mountTabSeat = () => {
        if (tabSeatMounted) return
        tabSeatMounted = true
        disposeTabSeat = ctx.slots.inject('conversation.view', () => ctx.slots.register({
          name: 'conversation.view',
          id: 'agent-persona',
          order: 30,
          label: () => '人设',
        }, PersonaViewLive))
      }
      const dropTabSeat = () => {
        if (!tabSeatMounted) return
        tabSeatMounted = false
        if (typeof disposeTabSeat === 'function') disposeTabSeat()
        disposeTabSeat = undefined
      }
      const mountSettingsSeat = () => {
        if (settingsSeatMounted) return
        settingsSeatMounted = true
        disposeSettingsSeat = ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: NS,
          order: 22,
          label: () => 'Agent 人设',
          inject: () => ({ api: capturedApi }),
        }, WorkspacePersonaSection))
      }
      const dropSettingsSeat = () => {
        if (!settingsSeatMounted) return
        settingsSeatMounted = false
        if (typeof disposeSettingsSeat === 'function') disposeSettingsSeat()
        disposeSettingsSeat = undefined
      }
      syncDisplaySeats = () => {
        const current = readPrefs()
        if (current.showTab === false) dropTabSeat(); else mountTabSeat()
        if (current.showSettings === false) dropSettingsSeat(); else mountSettingsSeat()
      }
      syncDisplaySeats()

      // The sidebar is adapted through the sidebar plugin's own service (dsh-better-sidebar):
      // it owns the tab list, and a registered tab type with a guide entry is what appears
      // there. No footer button, and nothing happens when the plugin is absent.
      sidebarProbe = () => {
        try {
          return ctx.get('betterSidebar')
        } catch {
          return undefined
        }
      }

      // Third-party plugins register their sidebar card through the sidebar plugin's own service
      // (`betterSidebar.registerTab`) — that is the call the working plugins use, and it is what puts
      // the card into the sidebar's own 侧边栏内容 list, where the user can also toggle it.
      //
      // The service has to be *awaited*, not read once. Plugin load order is not guaranteed, so after a
      // restart our client half can apply before the sidebar plugin provides its service; reading it once
      // and giving up left the card missing until the switch was toggled by hand, while the switch itself
      // still read `true` from the store's preferences — a different source — and looked correct.
      {
        let disposeTab
        /** The service, once it exists. Kept so the preference switch can re-register without re-resolving. */
        let sidebarService
        const resolveSidebar = (from = undefined) => {
          try {
            return (from ?? ctx).get('betterSidebar')
          } catch {
            return undefined
          }
        }
        const dropTab = () => {
          if (typeof disposeTab === 'function') {
            disposeTab()
            disposeTab = undefined
          }
        }
        const mountTab = (service) => {
          sidebarService = service
          dropTab()
          if (readPrefs().showSidebar === false) return
          sidebarAvailable = service !== undefined && service !== null && typeof service.registerTab === 'function'
          if (sidebarAvailable !== true) return
          disposeTab = service.registerTab({
            id: NS,
            title: () => 'Agent 人设',
            order: 30,
            single: true,
            component: SidebarPersonaView,
          })
        }
        // The switch calls this: it acts on the preference either way, and re-registers when it is on again.
        syncSidebarModule = () => mountTab(sidebarService ?? resolveSidebar())

        const present = resolveSidebar()
        if (present !== undefined) {
          mountTab(present)
        } else if (typeof ctx.inject === 'function') {
          // Wait for the provider instead of giving up: this is the path a restart takes whenever the
          // sidebar plugin loads second.
          ctx.inject(['betterSidebar'], (sidebarCtx) => {
            const service = resolveSidebar(sidebarCtx)
            if (service === undefined) return
            sidebarCtx.effect(() => {
              mountTab(service)
              return () => dropTab()
            }, `${NS}: sidebar tab`)
          })
        }
      }

      // The bundle's own configuration page on the Plugins panel. Keyed by the BUNDLE package name:
      // that is what the page looks up in its configuration ledger, and it renders this section
      // between the bundle's description and its rows only when that key is registered here.
      // This page is the way back in once the Settings entry is switched off.
      // A keyed slot keys on `key`/`priority`; `order` is meaningless here (and silently ignored).
      ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
        name: 'plugins.bundle.config',
        key: 'dsh-agent-persona',
      }, PluginConfigSection))

      // Mount the Remote namespace, then expose it to the already-registered pages.
      void (async () => {
        try {
          await ctx.remote.$mount(RPC_REMOTE)
          capturedApi = ctx.get('remote:agentPersona') ?? ctx.get('remote.agentPersona')
        } catch (error) {
          ctx.logger?.warn?.(`[${NS}] could not mount remote namespace: ${String(error)}`)
        }
      })()
    }

    module.exports = { name: NS, inject, apply }
    return module.exports
  },
})
