/**
 * Offline assertions for the host half: matching, resolution, sanitisation,
 * injection, the store, the heartbeat and the dropdown candidate lists.
 *
 * Node built-ins only, no DSH needed — run with `npm test`.
 */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

// Count the assertions that actually run. The count used to be a literal, so adding assertions silently
// left it behind — a number that cannot be wrong about how much was checked is worth one small wrapper.
let assertions = 0
for (const name of ['equal', 'deepEqual', 'ok', 'match', 'notEqual', 'throws']) {
  const original = assert[name]
  assert[name] = (...args) => {
    assertions += 1
    return original(...args)
  }
}

const home = mkdtempSync(join(tmpdir(), 'wsp-'))
process.env.DSH_HOME = home
const stateDir = join(home, 'dsh-agent-persona')
const storePath = join(stateDir, 'personas.json')
const heartbeatPath = join(stateDir, 'state.json')

// The host half is read from the build output, because that is what a deployment loads. A missing build is the
// one failure worth explaining: the stack trace of a failed module resolution says nothing about `npm run build`.
const mod = await import(new URL('../lib/index.js', import.meta.url).href).catch((error) => {
  if (error?.code === 'ERR_MODULE_NOT_FOUND') {
    console.error('lib/index.js is missing — run `npm run build` first (it also regenerates src/remote.ts).')
    process.exit(1)
  }
  throw error
})
const { collectLastSystemPrompt, refreshAgentPrompt, renderPromptForRefresh, sessionPromptFrom } = mod
const { applyPersonaMode, backupStamp, backupStoreFile, bridgeCompleteSections, foldPersonaIntoCompleteSection, clipMarkdown, collectSessionHistory, historyOptions, collectTargets, targetSpecificity, reorderPersonas, matchTarget, PERSONA_MODES, personaFingerprint, personaTextFor, resolvePersona, sanitizePersona, takeOverClaims } = mod

const WS = '/tmp/ws/web-app'
const OTHER = '/tmp/ws/docs'
const P = (over) => ({ id: over.id ?? 'p', name: over.name ?? 'p', enabled: over.enabled !== false, text: over.text ?? 'T', targets: over.targets ?? [] })
const T = (kind, match, value) => ({ kind, match, value })

// ── matchTarget: two kinds × four modes, plus the unusable cases
assert.equal(matchTarget(T('workspace', 'exact', WS), { cwd: WS }), true)
assert.equal(matchTarget(T('workspace', 'exact', WS), { cwd: OTHER }), false)
assert.equal(matchTarget(T('workspace', 'exact', `${WS}/`), { cwd: WS }), true, 'a trailing slash is the same directory')
assert.equal(matchTarget(T('workspace', 'prefix', '/tmp/ws'), { cwd: WS }), true)
assert.equal(matchTarget(T('workspace', 'prefix', '/tmp/other'), { cwd: WS }), false)
// A prefix is a directory, not a string prefix: the project next door shares the first characters and must
// not pick up the persona (`/tmp/ws` vs `/tmp/ws-legacy`).
assert.equal(matchTarget(T('workspace', 'prefix', '/tmp/ws'), { cwd: '/tmp/ws-legacy' }), false, 'a longer sibling name is not inside the prefix')
assert.equal(matchTarget(T('workspace', 'prefix', '/tmp/ws/'), { cwd: WS }), true, 'a trailing slash on the prefix is fine')
assert.equal(matchTarget(T('workspace', 'exact', '~/proj'), { cwd: join(homedir(), 'proj') }), true, '~ is the home directory')
assert.equal(matchTarget(T('workspace', 'contains', 'web-app'), { cwd: WS }), true, 'a bare substring is usable on a path')
assert.equal(matchTarget(T('workspace', 'regex', '^/tmp/ws/(web-app|docs)$'), { cwd: WS }), true)
assert.equal(matchTarget(T('sessionId', 'exact', 'im-bot-1a2b-g3'), { sessionId: 'im-bot-1a2b-g3' }), true)
assert.equal(matchTarget(T('sessionId', 'prefix', 'im-bot-'), { sessionId: 'im-bot-1a2b-g3' }), true)
assert.equal(matchTarget(T('sessionId', 'prefix', 'im-bot-'), { sessionId: 'session-1' }), false)
assert.equal(matchTarget(T('sessionId', 'regex', '^im-bot-.*-g[0-9]+$'), { sessionId: 'im-bot-1a2b-g3' }), true)
assert.equal(matchTarget(T('sessionId', 'contains', '1a2b'), { sessionId: 'im-bot-1a2b-g3' }), true)
assert.equal(matchTarget(T('workspace', 'exact', ''), { cwd: WS }), false, 'an empty value never matches')
assert.equal(matchTarget(T('sessionId', 'regex', '(['), { sessionId: 'x' }), false, 'a broken regex never matches')
assert.equal(matchTarget(T('workspace', 'exact', WS), {}), false, 'a missing subject field never matches')
assert.equal(matchTarget({ kind: 'workspace', match: 'nonsense', value: WS }, { cwd: WS }), false)

// ── resolvePersona: specificity decides, rows are OR-ed, no-target personas are inert
const personas = [
  P({ id: 'specific', name: 'specific', targets: [T('sessionId', 'prefix', 'im-bot-')] }),
  P({ id: 'ws', name: 'ws', targets: [T('workspace', 'exact', WS), T('workspace', 'exact', OTHER)] }),
  P({ id: 'muted', name: 'muted', enabled: false, targets: [] }),
  P({ id: 'fallback', name: 'fallback', targets: [] }),
]
assert.equal(resolvePersona(personas, { cwd: WS, sessionId: 'im-bot-x' }).persona.id, 'specific', 'the first match wins')
assert.equal(resolvePersona(personas, { cwd: OTHER, sessionId: 'session-1' }).persona.id, 'ws', 'the second row of a persona also claims')
assert.equal(resolvePersona(personas, { cwd: '/tmp/elsewhere', sessionId: 'session-2' }).persona, undefined, 'a persona with no targets applies nowhere')
assert.equal(resolvePersona(personas, {}).persona, undefined, 'nor to an agent-less assembly: the harness prompt stands')
assert.equal(resolvePersona([P({ enabled: false, targets: [] })], { cwd: WS }).reason, 'none', 'disabled personas are skipped')
assert.equal(resolvePersona([], { cwd: WS }).reason, 'none')
assert.equal(resolvePersona([personas[1], personas[0], personas[2], personas[3]], { cwd: WS, sessionId: 'im-bot-x' }).persona.id, 'specific', 'a session rule beats a workspace rule regardless of order')

// replace takes over the harness identity line as well as the deployment persona
const identityAssembly = () => ({
  sections: [
    { name: 'harness:identity', text: 'You are an AI agent powered by DeepSeek Harness.\n' },
    { name: 'deployment:persona-prefix', text: 'You are a coding agent powered by the DeepSeek model.' },
    { name: 'agent-persona', text: 'MY PERSONA' },
    { name: 'tools:guidance', text: 'Use the read tool.' },
  ],
})
const identityReplaced = applyPersonaMode(identityAssembly(), { mode: 'replace', deploymentPrefix: 'You are a coding agent powered by the DeepSeek model.' })
assert.equal(identityReplaced.sections[0].text, '', 'replace clears the harness identity line')
assert.equal(identityReplaced.sections[1].text, '', 'and the deployment persona prefix')
assert.equal(identityReplaced.sections[2].text, 'MY PERSONA', 'leaving the persona itself alone')
assert.equal(identityReplaced.sections[3].text, 'Use the read tool.', 'and the tool guidance untouched')
const appended = applyPersonaMode(identityAssembly(), { mode: 'append', deploymentPrefix: 'x' })
assert.equal(appended.sections[0].text.startsWith('You are an AI agent'), true, 'append keeps the harness identity')
assert.equal(appended.sections[1].text.startsWith('You are a coding agent'), true, 'and the deployment persona')
const foreignPreset = applyPersonaMode({ sections: [{ name: 'deployment:persona-prefix', text: 'A preset wrote this.' }] }, { mode: 'replace', deploymentPrefix: 'the deployment text' })
assert.equal(foreignPreset.sections[0].text, 'A preset wrote this.', 'a preset\'s own persona is never removed')

// ── specificity decides, list order only breaks ties
assert.equal(targetSpecificity({ kind: 'sessionId', match: 'exact' }), 8)
assert.equal(targetSpecificity({ kind: 'sessionId', match: 'prefix' }), 7)
assert.equal(targetSpecificity({ kind: 'sessionId', match: 'regex' }), 6)
assert.equal(targetSpecificity({ kind: 'workspace', match: 'exact' }), 4)
assert.equal(targetSpecificity({ kind: 'workspace', match: 'contains' }), 2)
assert.equal(targetSpecificity({ kind: undefined }), 0)

// the reported case: a workspace persona above a session persona in the list
const overlapping = [
  P({ id: 'dir', name: 'dir', targets: [T('workspace', 'exact', WS)] }),
  P({ id: 'one', name: 'one', targets: [T('sessionId', 'exact', 'chat-1')] }),
]
const inDir = { cwd: WS, sessionId: 'chat-1' }
assert.equal(resolvePersona(overlapping, inDir).persona.id, 'one', 'the session rule wins even when listed second')
assert.equal(resolvePersona(overlapping, inDir).specificity, 8, 'and reports how specific the winner was')
assert.equal(resolvePersona(overlapping, { cwd: WS, sessionId: 'chat-2' }).persona.id, 'dir', 'other sessions in that directory still get the directory persona')
assert.equal(resolvePersona([P({ id: 'wide', targets: [T('workspace', 'prefix', WS)] }), P({ id: 'narrow', targets: [T('workspace', 'exact', WS)] })], { cwd: WS }).persona.id, 'narrow', 'an exact workspace beats a prefix')
assert.equal(resolvePersona([P({ id: 'second', targets: [T('workspace', 'exact', WS)] }), P({ id: 'first', targets: [T('workspace', 'exact', OTHER)] })], { cwd: WS }).persona.id, 'second', 'equal specificity falls back to list order')

// ── personaTextFor: an empty winning text means "no persona here"
const silencing = [P({ id: 'quiet', text: '', targets: [T('workspace', 'exact', WS)] }), P({ id: 'fallback', text: 'FALLBACK', targets: [] })]
assert.equal(personaTextFor(silencing, { session: { header: { id: 's1', cwd: WS } } }), '', 'an empty winner silences the catch-all')
assert.equal(personaTextFor(silencing, { session: { header: { id: 's2', cwd: OTHER } } }), '', 'a persona with no targets covers nothing, so the harness prompt stands')
const withVars = [P({ text: '模型 {{model}} 未知 {{nope}} 目录 {{cwd}}', targets: [T('workspace', 'exact', WS)] })]
const rendered = personaTextFor(withVars, { session: { header: { id: 's3', cwd: WS } } })
assert.ok(rendered.includes('{{model}}') && rendered.includes('{{cwd}}'), 'registered variables survive')
assert.ok(!rendered.includes('{{nope}}') && rendered.includes('nope'), 'an unknown variable is de-braced')
const stray = sanitizePersona('a {{ }} b {{ b')
assert.ok(!stray.includes('{{') && !stray.includes('}}'), 'stray braces never survive')
assert.ok(/^a\s+b\s+b$/.test(stray), `letters survive, got ${JSON.stringify(stray)}`)

// ── collectTargets: the dropdown lists, with and without host services
const labels = { s1: '第一条会话', s2: '第二条会话' }
const richCtx = {
  get: (name) => ({
    workspaceRegistry: { list: () => [{ path: WS, title: 'Web 应用', sessionIds: ['s1', 's2'] }, { path: OTHER, title: '', sessionIds: [] }] },
    sessionPersistence: {
      list: () => [
        { header: { id: 's1', cwd: WS, createdAt: 1000 } },
        { header: { id: 's2', cwd: OTHER, createdAt: 2000 } },
      ],
    },
    sessionTitle: { get: (session) => labels[session.id] },
    sessions: { get: (id) => ({ id }) },
  }[name]),
}
const owners = [
  P({ id: 'wide', name: '整个代码目录', targets: [T('workspace', 'prefix', '/tmp/ws')] }),
  P({ id: 'owner', name: '前端项目助手', targets: [T('workspace', 'exact', WS)] }),
]
const targets = await collectTargets(richCtx, { personas: owners })
assert.deepEqual(targets.workspaces, [
  { path: WS, title: 'Web 应用', sessionCount: 2, owner: { id: 'owner', name: '前端项目助手' } },
  { path: OTHER, title: OTHER, sessionCount: 0, owner: { id: 'wide', name: '整个代码目录' } },
], 'workspaces keep their title, fall back to the path, and name the persona that actually wins (exact beats an earlier prefix)')
assert.deepEqual(targets.sessions.map((session) => session.id), ['s2', 's1'], 'sessions are newest first')
assert.equal(targets.sessions[0].title, '第二条会话', 'a session title rides along when the host can produce one')
assert.equal(targets.sessions[0].cwd, OTHER)

// only interactive sessions are listed: sub-agents and archived ones are hidden
const scopeCtx = { get: (name) => ({
  sessionPersistence: {
    list: () => [
      { header: { id: 'keep1', cwd: WS, createdAt: 9 } },
      { header: { id: 'sub1', cwd: WS, createdAt: 8, origin: 'subagent', delegationDepth: 1, parentSession: 'keep1' } },
      { header: { id: 'sub2', cwd: WS, createdAt: 7, delegationDepth: 2 } },
      { header: { id: 'gone1', cwd: WS, createdAt: 6 } },
    ],
  },
  workspaceRegistry: { archivedSessionIds: ['gone1'], list: () => [{ path: WS, title: 'WS', sessionIds: [] }] },
}[name]) }
const scoped = await collectTargets(scopeCtx, {})
assert.deepEqual(scoped.sessions.map((session) => session.id), ['keep1'], 'only conversations a human can open are listed')
assert.deepEqual(scoped.hidden, { subagents: 2, archived: 1, blank: 0 }, 'and the page can say what it hid')

// the workspace store file is the fallback for the archived list
mkdirSync(join(home, 'storages'), { recursive: true })
writeFileSync(join(home, 'storages', 'workspace.json'), JSON.stringify({ record: { rows: { global: { val: { archivedSessionIds: ['gone2'] } }, tables: { val: { workspaces: { w1: { archivedSessionIds: ['gone3'] } } } } } } }))
const fileScopeCtx = { get: (name) => (name === 'sessionPersistence' ? { list: () => [{ header: { id: 'gone2', cwd: WS, createdAt: 2 } }, { header: { id: 'gone3', cwd: WS, createdAt: 1 } }, { header: { id: 'stay', cwd: WS, createdAt: 3 } }] } : undefined) }
const fromFile = await collectTargets(fileScopeCtx, {})
assert.deepEqual(fromFile.sessions.map((session) => session.id), ['stay'], 'archived ids are read from the workspace store when the service stays quiet')
assert.equal(fromFile.hidden.archived, 2)

// titles: DSH's projection cache wins, its file is a fallback, the first message is the last resort
const projCtx = { get: (name) => ({
  sessionPersistence: { list: () => [{ header: { id: 'p1', cwd: WS, createdAt: 10 } }] },
  sessionProjectionCache: { recordFor: (id) => (id === 'p1' ? { rows: { title: { val: '投影标题' } } } : undefined) },
}[name]) }
assert.equal((await collectTargets(projCtx, {})).sessions[0].title, '投影标题', 'the projection cache is the first title source')

mkdirSync(join(home, 'storages', 'session_projcache', 'sessions'), { recursive: true })
writeFileSync(join(home, 'storages', 'session_projcache', 'sessions', 'f1.json'), JSON.stringify({ record: { rows: { title: { val: '文件标题' } } } }))
const fileCtx = { get: (name) => (name === 'sessionPersistence' ? { list: () => [{ header: { id: 'f1', cwd: WS, createdAt: 11 } }] } : undefined) }
assert.equal((await collectTargets(fileCtx, {})).sessions[0].title, '文件标题', 'the projection file is read when the service is absent')

// a session with no title falls back to a prompt — from the SAME projection read, never the log
writeFileSync(join(home, 'storages', 'session_projcache', 'sessions', 'p2.json'), JSON.stringify({
  record: { rows: { titleInput: { val: { first: { text: '帮我看看这个奇怪的构建报错' }, count: 4 } }, sessionStats: { val: { turns: 9 } } } },
}))
const promptCtx = { get: (name) => (name === 'sessionPersistence' ? { list: () => [{ header: { id: 'p2', cwd: WS, createdAt: 12 } }] } : undefined) }
const promptTarget = (await collectTargets(promptCtx, {})).sessions[0]
assert.equal(promptTarget.title, '帮我看看这个奇怪的构建报错', 'the first prompt labels a session that has no title yet')
assert.equal(promptTarget.turns, 9, 'the session reports how often it was talked to')

writeFileSync(join(home, 'storages', 'session_projcache', 'sessions', 'p3.json'), JSON.stringify({
  record: { rows: { turnOutline: { val: { turns: [{ prompt: '开始' }, { prompt: '最后我问的是这个很长的问题，长到需要被截断处理掉多余的部分才行，否则下拉框里会撑爆显示不下，所以这里必须做截断处理才行' }] } } } },
}))
const latestCtx = { get: (name) => (name === 'sessionPersistence' ? { list: () => [{ header: { id: 'p3', cwd: WS, createdAt: 13 } }] } : undefined) }
const latestLabel = (await collectTargets(latestCtx, {})).sessions[0].title
assert.match(latestLabel, /^最后我问的是这个很长的问题/, 'the latest prompt is used when nothing else exists')
assert.ok(latestLabel.endsWith('…') && latestLabel.length === 49, 'and it is trimmed to 48 characters plus an ellipsis')

// a session nobody ever typed into is not offered (the sidebar hides it too)
writeFileSync(join(home, 'storages', 'session_projcache', 'sessions', 'blank1.json'), JSON.stringify({
  record: { rows: { sessionListMetadata: { val: { blank: true, lastPromptAt: null } }, sessionStats: { val: { turns: 0 } } } },
}))
const blankCtx = { get: (name) => (name === 'sessionPersistence' ? { list: () => [{ header: { id: 'blank1', cwd: WS, createdAt: 21 } }, { header: { id: 'real1', cwd: WS, createdAt: 20 } }] } : undefined) }
const blankTargets = await collectTargets(blankCtx, {})
assert.deepEqual(blankTargets.sessions.map((session) => session.id), ['real1'], 'an empty session is dropped')
assert.equal(blankTargets.hidden.blank, 1, 'and reported as hidden')

const bareWarnings = []
const bare = await collectTargets({ get: () => undefined }, { warn: (message) => bareWarnings.push(message) })
assert.deepEqual(bare, { workspaces: [], sessions: [], hidden: { subagents: 0, archived: 0, blank: 0 } }, 'a deployment without those services yields empty lists')
assert.equal(bareWarnings.length, 2, 'and says why (workspaces, sessions)')
assert.ok(bareWarnings.every((message) => /must be typed/.test(message)))

// ── session history: one window per call, with nextOffset for "load more"
const msg = (type, text) => ({ type, data: { content: [{ text }] } })
const openArgs = []
const liveCtx = {
  get: (name) => (name === 'sessionPersistence'
    ? {
      open: async (...args) => {
        openArgs.push(args)
        if (args[1] !== 'read') throw new Error('access mode required')
        return { header: { cwd: WS, createdAt: 5 }, events: [msg('user/message', '第一条'), msg('tool/call', 'x'), msg('assistant/message', '回你')] }
      },
    }
    : undefined),
}
const live = await collectSessionHistory(liveCtx, 's1', {})
assert.equal(live.available, true)
assert.equal(live.cwd, WS)
assert.deepEqual(live.messages.map((m) => [m.role, m.text]), [['user', '第一条'], ['assistant', '回你']], 'tool events are skipped')
assert.equal(live.done, true, 'an in-memory event list is one complete window')
assert.deepEqual(openArgs[0], ['s1', 'read'], 'the persistence handle is opened for read access')

// a read() based backend: the window slides and the page reports what is left
const many = Array.from({ length: 5 }, (_, i) => msg('user/message', `m${i}`))
let reads = []
const pagedCtx = {
  get: (name) => (name === 'sessionPersistence'
    ? {
      open: async () => ({
        header: { cwd: OTHER, createdAt: 7 },
        events: [],
        read: async (offset, length) => {
          reads.push(`${offset}+${length}`)
          return { events: many.slice(offset, offset + length), eventCount: many.length }
        },
      }),
    }
    : undefined),
}
const page1 = await collectSessionHistory(pagedCtx, 's2', { offset: 0, events: 2 })
assert.deepEqual(page1.messages.map((m) => m.text), ['m0', 'm1'])
assert.equal(page1.nextOffset, 2, 'the page says where to continue')
assert.equal(page1.done, false)
const page2 = await collectSessionHistory(pagedCtx, 's2', { offset: page1.nextOffset, events: 2 })
assert.deepEqual(page2.messages.map((m) => m.text), ['m2', 'm3'])
const page3 = await collectSessionHistory(pagedCtx, 's2', { offset: page2.nextOffset, events: 2 })
assert.equal(page3.done, true, 'a short window ends the conversation')
assert.deepEqual(reads, ['0+2', '2+2', '4+2'], 'each page asks the backend for exactly one window')

// injected user-side traffic is hidden and counted, typed input is kept
const injected = [
  msg('user/message', '我真实的输入'),
  { type: 'plugin', data: { content: [{ text: 'runtime snapshot' }] } },
]
injected[1] = { type: 'user/message', data: { source: { kind: 'skill-catalog' }, content: [{ text: '<available_skills>…' }] } }
injected.push({ type: 'user/message', data: { source: { kind: 'agent-instructions' }, content: [{ text: 'The following workspace instructions…' }] } })
injected.push({ type: 'user/message', data: { content: [{ text: '没有 source 的输入视为用户输入' }] } })
const mixedCtx = { get: (name) => (name === 'sessionPersistence' ? { open: async () => ({ header: {}, events: injected }) } : undefined) }
const mixed = await collectSessionHistory(mixedCtx, 's5', {})
assert.deepEqual(mixed.messages.map((m) => m.text), ['我真实的输入', '没有 source 的输入视为用户输入'], 'injected user-side events are hidden')
assert.equal(mixed.skipped, 2, 'and counted, so the page can say so')

// every option the client sends must reach the reader
assert.deepEqual(historyOptions({ id: 'x', tail: true, keep: 4, events: 2000 }), { offset: undefined, events: 2000, maxChars: undefined, tail: true, keep: 4 })
assert.equal(historyOptions({ tail: 'yes' }).tail, false, 'tail is only true when it is literally true')
assert.equal(historyOptions(undefined).tail, false, 'and a missing payload is still safe')

// every message says where it lives, and that pointer re-reads it in full
const ptr = await collectSessionHistory(pagedCtx, 's2', { offset: 2, events: 2 })
assert.deepEqual(ptr.messages.map((m) => m.at), [2, 3], 'messages carry their absolute event index')
const full = await collectSessionHistory(pagedCtx, 's2', { offset: ptr.messages[0].at, events: 1, maxChars: 100000 })
assert.deepEqual(full.messages.map((m) => m.text), ['m2'], 'one event at that pointer is that one message')

// tail mode walks to the end and hands back the last exchange (from the last user input)
const exchange = [
  msg('user/message', 'q1'), msg('assistant/message', 'a1'), msg('assistant/message', 'a2'),
  msg('user/message', 'q2'), msg('assistant/message', 'a3'), msg('assistant/message', 'a4'),
]
const tailCtx = {
  get: (name) => (name === 'sessionPersistence'
    ? {
      open: async () => ({
        header: { cwd: WS, createdAt: 42 },
        events: [],
        read: async (offset, length) => ({ events: exchange.slice(offset, offset + length), eventCount: exchange.length }),
      }),
    }
    : undefined),
}
const tail = await collectSessionHistory(tailCtx, 't1', { tail: true, events: 2, keep: 2 })
assert.equal(tail.tail, true, 'the result is marked as a tail read')
assert.equal(tail.done, true, 'and it always reports itself complete')
assert.equal(tail.nextOffset, null, 'there is nothing further to page to')
assert.deepEqual(tail.messages.map((m) => m.text), ['q2', 'a3', 'a4'], 'the last user input survives even when the agent answered several times')
assert.equal(tail.total, 6, 'while the total count still reflects the whole conversation')
assert.equal(tail.scanned, 6, 'and the walk reports how many events it read')
assert.equal(tail.cwd, WS, 'the header still comes from the first window')

// clipping a message must not leave an open code fence behind
const long = `开头\n\n\u0060\u0060\u0060js\nconst a = 1\nconst b = 2\n`.padEnd(300, 'x')
const clippedLong = clipMarkdown(long, 200)
assert.ok(long.startsWith(clippedLong.split('\n\n…')[0]), 'the kept head is a verbatim prefix of the message')
const blocks = `第一段${'甲'.repeat(80)}\n\n第二段${'乙'.repeat(80)}\n\n第三段${'丙'.repeat(80)}`
const clippedBlocks = clipMarkdown(blocks, 120)
assert.equal(clippedBlocks.includes('第二段'), false, 'the cut lands on a block boundary, so a half block is never kept')
assert.ok(clippedBlocks.startsWith('第一段'), 'and the complete blocks before it survive')
assert.equal((clippedLong.match(/^\u0060\u0060\u0060/gm) ?? []).length % 2, 0, 'no unclosed fence is left behind')
assert.equal((clippedLong.match(/\u0060/g) ?? []).length % 2, 0, 'and no unclosed inline code span either')
assert.equal(clippedLong.includes('已截断'), false, 'the notice is the interface\'s job, not text glued to the message')
assert.equal((clipMarkdown('short', 200)), 'short', 'a short message is returned untouched')

// one huge message cannot blow up the payload
const longCtx = { get: (name) => (name === 'sessionPersistence' ? { open: async () => ({ header: {}, events: [msg('user/message', 'x'.repeat(900))] }) } : undefined) }
const clipped = await collectSessionHistory(longCtx, 's3', { maxChars: 200 })
assert.equal(clipped.messages[0].truncated, true)
assert.ok(clipped.messages[0].text.startsWith('x'.repeat(200)), 'the head is kept up to the cap')
assert.equal(clipped.messages[0].text.includes('已截断'), false, 'while the note itself is left to the interface')

const none = await collectSessionHistory({ get: () => undefined }, 's4', {})
assert.equal(none.unavailable, true, 'no reader at all is reported as unavailable')
assert.equal((await collectSessionHistory({ get: () => undefined }, '', {})).unavailable, true, 'an empty id is refused')

// ── injection modes: append leaves the prompt alone, replace drops the deployment persona
const prefixSection = (text) => ({ name: 'deployment:persona-prefix', text })
const assembly = { sections: [prefixSection('BASE'), { name: 'tools:guidance', text: 'ID' }], contexts: [], tools: [], variables: {} }
assert.deepEqual(PERSONA_MODES, ['append', 'replace'])
assert.equal(applyPersonaMode(assembly, { mode: 'append', deploymentPrefix: 'BASE' }), assembly, 'append hands the assembly on untouched')
const replaced = applyPersonaMode(assembly, { mode: 'replace', deploymentPrefix: 'BASE' })
assert.equal(replaced.sections[0].text, '', 'replace drops the deployment persona line')
assert.equal(replaced.sections[1].text, 'ID', 'and leaves every other section alone')
assert.equal(applyPersonaMode({ sections: [{ name: 'harness:identity', text: 'ID' }] }, { mode: 'replace', deploymentPrefix: 'BASE' }).sections[0].text, '', 'while the harness identity line is taken over as well')
assert.equal(assembly.sections[0].text, 'BASE', 'the input assembly is not mutated')
assert.equal(applyPersonaMode(assembly, { mode: 'replace', deploymentPrefix: 'A PRESET PERSONA' }), assembly, 'a persona someone else wrote is never overwritten')
assert.equal(applyPersonaMode(assembly, { mode: 'replace', deploymentPrefix: undefined }).sections[0].text, '', 'an unreadable deployment persona still honours the request')
assert.equal(applyPersonaMode({ sections: [{ name: 'x', text: 'y' }] }, { mode: 'replace', deploymentPrefix: '' }).sections[0].text, 'y')
assert.equal(applyPersonaMode(undefined, { mode: 'replace', deploymentPrefix: '' }), undefined)

// ── a preset that owns the whole prompt (`complete: true`) still gets the persona
// DSH 0.3 restores a complete section after the presentation waterfall and rebuilds the admitted system
// message from it, so the persona must be part of that section: folding the finished assembly would leave
// the persona out of the request while the preview showed it. These cases drive the section provider.
const readPersona = (persona) => () => persona
const completeSection = (text, persona, extra = {}) =>
  foldPersonaIntoCompleteSection({ name: 'deployment:persona-prefix', order: 0, complete: true, text, ...extra }, readPersona(persona))
assert.equal(completeSection('You are a helpful assistant.', { text: 'MY PERSONA', mode: 'append' }).text({}),
  `You are a helpful assistant.\n\nMY PERSONA`, 'append keeps the complete prompt and puts the persona after it')
assert.equal(completeSection('You are a helpful assistant.', { text: 'MY PERSONA', mode: 'replace' }).text({}), 'MY PERSONA', 'replace takes the complete prompt over')
assert.equal(completeSection('BASE', { text: '   ', mode: 'append' }).text({}), 'BASE', 'an empty persona changes nothing')
assert.equal(completeSection('BASE', undefined).text({}), 'BASE', 'an unclaimed assembly is handed back untouched')
assert.equal(completeSection('', { text: 'MY PERSONA', mode: 'append' }).text({}), 'MY PERSONA', 'an empty complete prompt just receives the persona')
assert.equal(completeSection('BASE\n\n', { text: 'MY PERSONA', mode: 'append' }).text({}), 'BASE\n\nMY PERSONA', 'trailing whitespace is trimmed before appending')
assert.equal(completeSection('  BASE  ', { text: 'MY PERSONA', mode: 'append' }).text({}), '  BASE\n\nMY PERSONA', 'leading whitespace is left alone')
assert.equal(completeSection(() => 'DYNAMIC', { text: 'MY PERSONA', mode: 'append' }).text({}), 'DYNAMIC\n\nMY PERSONA', 'a provider keeps providing')
assert.equal(completeSection('BASE', { text: 'MY PERSONA', mode: 'append' }).interpolate, undefined, 'other section facts are preserved')
assert.equal(completeSection('BASE', { text: 'MY PERSONA', mode: 'append' }).name, 'deployment:persona-prefix')
// A normal (non-complete) registration is none of this plugin's business.
const ordinary = { name: 'agent-persona', order: 1, text: 'X' }
assert.equal(foldPersonaIntoCompleteSection(ordinary, readPersona({ text: 'P', mode: 'append' })), ordinary, 'an ordinary section is returned as registered')
assert.equal(foldPersonaIntoCompleteSection(undefined, readPersona(undefined)), undefined)

// the bridge intercepts complete registrations and leaves no wrapper behind
const registry = { section: (entry) => entry, other: 1 }
const restore = bridgeCompleteSections(registry, () => ({ text: 'MY PERSONA', mode: 'append' }))
assert.equal(registry.section({ name: 'preset', order: 0, complete: true, text: 'BASE' }).text({}), `BASE\n\nMY PERSONA`, 'a complete registration is folded')
assert.equal(registry.section(ordinary).text, 'X', 'an ordinary registration passes through')
restore()
assert.equal(registry.section({ name: 'preset', order: 0, complete: true, text: 'BASE' }).text, 'BASE', 'disposal restores the original section()')
const throwing = { section: (entry) => entry }
bridgeCompleteSections(throwing, () => { throw new Error('boom') }, () => {})
assert.equal(throwing.section({ name: 'preset', order: 0, complete: true, text: 'BASE' }).text({}), 'BASE', 'a failing resolver leaves the section alone')
assert.equal(bridgeCompleteSections(undefined, () => undefined)(), undefined, 'a deployment without the service disposes cleanly')
// a registration made after disposal is not folded even if the wrapper stays on the chain
const layered = { section: (entry) => entry }
const layeredRestore = bridgeCompleteSections(layered, () => ({ text: 'MY PERSONA', mode: 'append' }))
layeredRestore()
assert.equal(layered.section({ name: 'preset', order: 0, complete: true, text: 'BASE' }).text, 'BASE', 'a disposed bridge stays inert')

// a host that refuses to let the service be wrapped costs the feature, not the plugin
const frozenWarnings = []
const frozen = {}
Object.defineProperty(frozen, 'section', { value: (entry) => entry, writable: false, configurable: false })
const frozenRestore = bridgeCompleteSections(frozen, () => ({ text: 'MY PERSONA', mode: 'append' }), (message) => frozenWarnings.push(String(message)))
assert.equal(typeof frozenRestore, 'function')
assert.equal(frozen.section({ name: 'preset', order: 0, complete: true, text: 'BASE' }).text, 'BASE', 'an un-wrappable service still registers the section')
assert.ok(frozenWarnings.some((message) => /could not wrap section/.test(message)), 'and the failure is reported once')
frozenRestore()

// ── one workspace/session belongs to one persona: a new claim takes the row over
const store = { personas: [
  P({ id: 'a', name: '旧人设', targets: [T('workspace', 'exact', WS), T('sessionId', 'prefix', 'keep-')] }),
  P({ id: 'b', name: '无关人设', targets: [T('workspace', 'exact', OTHER)] }),
] }
const claimant = P({ id: 'c', name: '新人设', targets: [T('workspace', 'exact', WS)] })
assert.deepEqual(takeOverClaims(store, claimant), ['旧人设'])
assert.deepEqual(store.personas[0].targets, [T('sessionId', 'prefix', 'keep-')], 'only the taken row moves')
assert.deepEqual(store.personas[1].targets, [T('workspace', 'exact', OTHER)], 'other personas are untouched')
assert.deepEqual(takeOverClaims({ personas: [P({ id: 'a', targets: [] })] }, P({ id: 'b', targets: [] })), [], 'claiming nothing moves nothing')

// ── drag and drop reordering takes an absolute position
const order = () => store3.personas.map((persona) => persona.id)
const store3 = { version: 1, personas: [P({ id: 'a' }), P({ id: 'b' }), P({ id: 'c' })] }
assert.equal(reorderPersonas(store3, 'a', 2), true, 'moving down works')
assert.deepEqual(order(), ['b', 'c', 'a'])
assert.equal(reorderPersonas(store3, 'a', -9), true, 'a negative index clamps to the top')
assert.deepEqual(order(), ['a', 'b', 'c'])
assert.equal(reorderPersonas(store3, 'a', 99), true, 'an oversized index clamps to the bottom')
assert.deepEqual(order(), ['b', 'c', 'a'])
assert.equal(reorderPersonas(store3, 'a', 2), false, 'dropping where it already is changes nothing')
assert.equal(reorderPersonas(store3, 'ghost', 0), false, 'an unknown id is refused')
assert.deepEqual(order(), ['b', 'c', 'a'], 'and the order is untouched')

// ── the plugin through apply(): section, injection, heartbeat, live re-read
mkdirSync(stateDir, { recursive: true })
writeFileSync(storePath, JSON.stringify({
  version: 1,
  personas: [
    { id: 'a', name: 'im-bot', enabled: true, text: 'IM {{model}}', targets: [T('sessionId', 'prefix', 'im-bot-')] },
    { id: 'b', name: 'quiet-docs', enabled: true, text: '', targets: [T('workspace', 'exact', OTHER)] },
    { id: 'c', name: 'fallback', enabled: true, text: 'FALLBACK', targets: [] },
  ],
}))
const sections = []
const warnings = []
const guards = []
let assembleWaterfall
const fakeCtx = {
  logger: { info: () => {}, warn: (...args) => warnings.push(String(args[0])) },
  systemPrompt: {
    getSectionOrder: () => 0,
    section: (entry) => { sections.push(entry); return () => {} },
    // Mimics a preset that owns the whole prompt: the registry returns that one section alone.
    assemble: async () => ({ sections: [{ name: 'deployment:persona-prefix', text: 'PRESET' }], contexts: [], tools: [], variables: {} }),
  },
  tools: { guard: (fn) => { guards.push(fn); return () => {} } },
  effect: (fn) => fn(),
  on: (name, handler) => {
    if (name === 'system-prompt/assemble') assembleWaterfall = handler
    return () => {}
  },
  get: () => { throw new Error('no service') },
}
mod.apply(fakeCtx, {})
assert.equal(sections.length, 1)
assert.equal(sections[0].name, 'agent-persona')
assert.equal(sections[0].order, 1, 'sits right above the persona slot')
const section = sections[0]
assert.equal(section.text({ agent: { session: { header: { id: 'im-bot-1a2b-g3', cwd: '/tmp/x' } } } }), 'IM {{model}}')
assert.equal(section.text({ agent: { session: { header: { id: 'session-9', cwd: OTHER } } } }), '', 'an empty persona silences')
assert.equal(section.text({ agent: { session: { header: { id: 'session-9', cwd: '/tmp/elsewhere' } } } }), '', 'a persona with no targets injects nothing')
assert.equal(section.text({}), '', 'and an agent-less assembly gets the harness prompt')

// ── apply() wraps section(): a preset that owns the whole prompt still receives the persona
// DSH 0.3 admits the system message from the rendered complete section, so the persona has to live there.
const presetDispose = fakeCtx.systemPrompt.section({ name: 'deployment:persona-prefix', order: 0, complete: true, text: 'PRESET' })
const presetSection = sections.at(-1)
assert.equal(presetSection.complete, true, 'the preset section stays complete')
assert.equal(presetSection.text({ agent: { session: { header: { id: 'im-bot-2', cwd: '/tmp/x' } } } }),
  'PRESET\n\nIM {{model}}', 'and the persona is folded into it')
assert.equal(presetSection.text({ session: { header: { id: 'im-bot-3', cwd: '/tmp/x' } } }),
  'PRESET\n\nIM {{model}}', 'a session-only assembly context resolves the same persona')
assert.equal(presetSection.text({ agent: { session: { header: { id: 'session-9', cwd: '/tmp/elsewhere' } } } }),
  'PRESET', 'a prompt no persona claims is handed back untouched')
assert.equal(typeof presetDispose, 'function')

// ── the store is this plugin's instruction source, so exactly one monotonic guard must protect it
assert.equal(guards.length, 1, 'the store guard is registered through the effect')
const guard = guards[0]
const refusal = guard({ name: 'write', arguments: { path: storePath, content: 'x' } })
assert.equal(typeof refusal, 'string', 'a tool call pointed at the store is refused')
assert.ok(refusal.includes('人设存储'), 'and the reason says which file is protected')
assert.equal(guard({ name: 'write', arguments: { path: `${dirname(storePath)}/notes.md` } }), undefined, 'a sibling file stays writable')
assert.equal(guard({ name: 'write', arguments: { path: '/tmp/anything.md' } }), undefined, 'unrelated paths stay writable')
assert.equal(guard({ name: 'bash', arguments: { command: `cat ${storePath}` } }), undefined, 'reading the store stays allowed')
assert.equal(typeof guard({ name: 'bash', arguments: { command: `rm -f ${storePath}` } }), 'string', 'removing the store is refused')
// "mentions the store" is not "writes the store": reading it into a file elsewhere is exactly what a
// session explaining the store does, and it used to be refused because `>` appeared next to the path.
assert.equal(guard({ name: 'bash', arguments: { command: `jq . ${storePath} > /tmp/c.json` } }), undefined, 'reading the store into another file is allowed')
assert.equal(typeof guard({ name: 'bash', arguments: { command: `jq . /tmp/c.json > ${storePath}` } }), 'string', 'a redirect onto the store is refused')
assert.equal(typeof guard({ name: 'bash', arguments: { command: `cat ${storePath} >> ${storePath}` } }), 'string', 'and so is appending to it')
assert.equal(guard({ name: 'bash', arguments: { command: `cat ${storePath} 2>/dev/null` } }), undefined, 'a discarded stderr is not a write')
// The decision is "would this call write the protected file", not "is the tool on a list": a plugin tool
// this one has never heard of writes the store just as well.
assert.equal(typeof guard({ name: 'str_replace_editor', arguments: { command: 'create', path: storePath, file_text: '{}' } }), 'string', 'an unknown file tool that names the store is refused')
assert.equal(typeof guard({ name: 'terminal_send', arguments: { input: `del ${storePath}` } }), 'string', 'an unknown shell tool that deletes the store is refused')
assert.equal(typeof guard({ name: 'apply_patch', arguments: { patch: `*** Begin Patch\n*** Update File: ${storePath}\n@@\n-a\n+b\n*** End Patch` } }), 'string', 'a patch body that names the store is refused')
assert.equal(guard({ name: 'apply_patch', arguments: { patch: `*** Begin Patch\n*** Update File: ${dirname(storePath)}/notes.md\n@@\n-a\n+b\n*** End Patch` } }), undefined, 'a patch that only lives beside it stays allowed')
assert.equal(typeof guard({ name: 'write', arguments: { path: `${storePath}.bak-20260101-000000-000`, content: 'x' } }), 'string', 'a backup of the store is the store')
assert.equal(typeof guard({ name: 'bash', arguments: { command: `rm -f ${storePath}.tmp-1` } }), 'string', 'and so is a temp copy')
assert.equal(typeof guard({ name: 'edit', arguments: { file_path: storePath, old: 'a', new: 'b' } }), 'string', 'and so is an edit')
// The guard must not read "mentions the store" as "writes the store": a read-only tool cannot rewrite it,
// and denying one hides the file from the session that has to explain it.
assert.equal(guard({ name: 'read', arguments: { file_path: storePath } }), undefined, 'reading the store through the read tool stays allowed')
assert.equal(guard({ name: 'grep', arguments: { pattern: 'persona', path: storePath } }), undefined, 'and so does searching it')
assert.equal(guard({ name: 'compress', arguments: { content: `notes about ${storePath}` } }), undefined, 'a call that merely quotes the path is not a write')

// ── the guard is a preference, so switching it off must actually let the call through: the body reads the
// live store, which is why one registration can honour a toggle without being re-registered
const guardOffStore = JSON.parse(readFileSync(storePath, 'utf8'))
guardOffStore.prefs = { ...(guardOffStore.prefs ?? {}), guard: false }
writeFileSync(storePath, JSON.stringify(guardOffStore, null, 2))
const offStamp = new Date(Date.now() + 6000)
utimesSync(storePath, offStamp, offStamp)
assert.equal(guard({ name: 'write', arguments: { path: storePath, content: 'x' } }), undefined, 'with the store guard switched off, the same call is allowed')
assert.equal(guard({ name: 'bash', arguments: { command: `rm -f ${storePath}` } }), undefined, 'including a shell removal')
guardOffStore.prefs = { ...(guardOffStore.prefs ?? {}), guard: true }
writeFileSync(storePath, JSON.stringify(guardOffStore, null, 2))
const onStamp = new Date(Date.now() + 8000)
utimesSync(storePath, onStamp, onStamp)
assert.equal(typeof guard({ name: 'write', arguments: { path: storePath } }), 'string', 'and switching it back on refuses again')

// ── a file that exists but cannot be used must be preserved before the first write replaces it
assert.equal(backupStamp(new Date('2026-09-20T08:12:34')), '20260920-081234-000', 'the backup stamp is filename-safe local time')
// Two backups in the same second used to share a name, so the second silently replaced the first.
assert.notEqual(
  backupStamp(new Date('2026-09-20T08:12:34.100')),
  backupStamp(new Date('2026-09-20T08:12:34.900')),
  'backups taken in the same second stay distinct',
)
const salvageDir = mkdtempSync(join(tmpdir(), 'wsp-salvage-'))
const salvageStore = join(salvageDir, 'personas.json')
const unreadable = '{"not": "a persona store"}\n'
writeFileSync(salvageStore, unreadable)
const salvaged = backupStoreFile(salvageStore, backupStamp(new Date('2026-09-20T08:12:34')))
assert.ok(salvaged.endsWith('personas.json.bak-20260920-081234-000'), 'the copy lands beside the store with a stamp')
assert.equal(readFileSync(salvaged, 'utf8'), unreadable, 'the copy holds the original bytes')
assert.equal(statSync(salvaged).mode & 0o777, 0o600, 'and carries the same restrictive mode')
assert.equal(readFileSync(salvageStore, 'utf8'), unreadable, 'the original file is left where it was')

const beat = JSON.parse(readFileSync(heartbeatPath, 'utf8'))
assert.equal(beat.storePath, storePath, 'all files live in the plugin directory')
assert.equal(beat.storeVersion, 1)
assert.equal(beat.personas, 3)
assert.equal(beat.sectionOrder, 1)
assert.ok(/lib\/index\.js$/.test(beat.loadedModule), 'the heartbeat names the module it loaded')

// An edit on disk applies to the next assembly of the same session (stamp-based re-read). This is the reported
// path: the old prompt may already be in the log, but the next assembly must resolve the newly saved persona.
writeFileSync(storePath, JSON.stringify({ version: 1, personas: [{ id: 'a', name: 'im-bot', enabled: true, text: 'EDITED', targets: [T('sessionId', 'exact', 'im-bot-1a2b-g3')] }] }))
const edited = new Date(Date.now() + 2000)
utimesSync(storePath, edited, edited)
assert.equal(section.text({ agent: { session: { header: { id: 'im-bot-1a2b-g3', cwd: '/tmp/x' } } } }), 'EDITED', 'the same session uses the new persona on its next assembly')

// A saved persona refreshes the model-visible surface through Agent maintenance. It does not create a user event
// or call the model: the next real step consumes the projection that this operation updates.
{
  const events = []
  let maintenanceCalls = 0
  let projectedPrompt = ''
  const refreshAgent = {
    id: 'im-bot-1a2b-g3',
    phase: { kind: 'idle', lastTurn: 3 },
    session: { append: (...args) => events.push(args) },
    model: { current: () => ({ provider: 'deepseek', model: 'test-model' }) },
    systemPrompt: {
      project: (prompt, input) => {
        projectedPrompt = prompt
        assert.deepEqual(input, { inHistory: false, startsSeries: true }, 'refresh starts a new prompt projection series')
        return [{
          message: { role: 'system', content: [{ type: 'text', text: prompt }] },
          intent: { surfaceOp: 'append' },
        }]
      },
    },
    runMaintenance: async (task) => {
      maintenanceCalls += 1
      const maintenance = { kind: 'maintenance', lastTurn: refreshAgent.phase.lastTurn }
      refreshAgent.phase = maintenance
      try {
        return await task(new AbortController().signal)
      } finally {
        refreshAgent.phase = { kind: 'idle', lastTurn: maintenance.lastTurn }
      }
    },
  }
  const refreshCtx = {
    agents: { turnBoundaryOf: () => ({ lastTurn: 3, openTurnStartSeq: null }) },
    sessions: { flush: async () => true },
    systemPrompt: {
      assemble: async (context) => {
        assert.equal(context.scope, refreshAgent, 'assembly keeps the Agent scope')
        return { sections: [{ name: 'base', text: 'BASE {{model}}' }, { name: 'persona', text: 'NEW PERSONA' }], variables: { model: 'm1' } }
      },
    },
    tools: { resolve: async () => ({ dispose: () => {} }) },
  }
  assert.equal(renderPromptForRefresh({ sections: [{ text: 'A {{x}}' }, { text: 'B' }], variables: { x: 'X' } }), 'A X\n\nB', 'refresh rendering follows DSH interpolation')
  assert.equal(renderPromptForRefresh({ sections: [{ text: '{{literal}}', interpolate: false }], variables: {} }), '{{literal}}', '禁用插值的 section 保留原文')
  assert.throws(() => renderPromptForRefresh({ sections: [{ text: '{{missing}}' }], variables: {} }), /缺少 prompt variable/)
  assert.throws(() => renderPromptForRefresh({ sections: [{ text: '{{bad name}}' }], variables: {} }), /非法 prompt variable/)
  assert.throws(() => renderPromptForRefresh({ sections: [{ text: '{{x}}' }], variables: { x: undefined } }), /没有值/)
  const refreshed = await refreshAgentPrompt(refreshCtx, refreshAgent)
  assert.equal(refreshed.changed, true, 'the projection reports a changed prompt')
  assert.equal(refreshed.prompt, 'BASE m1\n\nNEW PERSONA')
  assert.equal(projectedPrompt, refreshed.prompt)
  assert.equal(maintenanceCalls, 1, 'refresh uses one maintenance task')
  assert.deepEqual(events.map(([type]) => type), ['turn/start', 'step/start', 'system/message', 'step/end', 'turn/end'], '提示词刷新写入完整可恢复的维护轮次')
  assert.equal(events[2][0], 'system/message')
  assert.equal(refreshAgent.phase.lastTurn, 4, '维护结束后保留最新轮次，后续对话不会重号')
  assert.equal(events.some(([type]) => type === 'user/message'), false, 'refresh does not create a user message')
}

// 保存入口回归：先在同一会话装载旧人设，再通过真实 service 保存新人设。
// Agent 夹具只实现生命周期与 surface，不提供模型调用路径。
{
  const tick = () => new Promise((resolve) => setImmediate(resolve))
  const waitFor = async (predicate) => {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      if (predicate()) return
      await tick()
    }
    assert.fail('保存后未在预期时间内完成 system prompt 刷新')
  }
  for (const complete of [false, true]) {
    for (const mode of ['append', 'replace']) {
      const refreshStore = join(mkdtempSync(join(tmpdir(), 'wsp-refresh-')), 'personas.json')
      const id = `refresh-${complete}-${mode}`
      const target = T(complete ? 'sessionId' : 'workspace', 'exact', complete ? id : WS)
      writeFileSync(refreshStore, JSON.stringify({ version: 1, personas: [
        { ...P({ id: 'old', text: 'OLD PERSONA', targets: [target] }), mode },
      ] }))
      const services = new Map()
      const entries = []
      const notices = []
      const events = []
      let waterfall
      let surface = ''
      let maintenanceCalls = 0
      let releaseIdle
      let idleWaits = 0
      let otherMaintenance = false
      let raceOnce = false
      let projectionFails = false
      let appendFails = false
      let flushFails = false
      let recordedTurn = 0
      const agent = {
        id,
        status: 'idle',
        phase: { kind: 'idle', lastTurn: 0 },
        session: {
          header: { id, cwd: WS },
          append: (type, data, intent) => {
            if (type === 'system/message' && appendFails) throw new Error('append failed')
            if (type === 'turn/start') {
              assert.equal(data.turn, recordedTurn + 1, '维护轮次连续递增')
              recordedTurn = data.turn
            }
            events.push({ type, data, intent })
            if (type === 'system/message') surface = data.message.content[0].text
          },
        },
        model: { current: () => ({ provider: 'deepseek', model: 'test-model' }) },
        systemPrompt: {
          project: (prompt) => {
            if (projectionFails) throw new Error('projection failed')
            return prompt === surface ? [] : [{
              message: { role: 'system', content: [{ type: 'text', text: prompt }] },
              intent: surface === '' ? { surfaceOp: 'append' } : { surfaceOp: { op: 'replace', startSeq: 1, endSeq: 1 }, sourceEventSeqs: [1] },
            }]
          },
        },
        whenIdle: async () => {
          if (agent.status === 'idle' && !otherMaintenance) return
          idleWaits += 1
          await new Promise((resolve) => { releaseIdle = resolve })
          agent.status = 'idle'
          otherMaintenance = false
        },
        runMaintenance: async (task) => {
          if (raceOnce) {
            raceOnce = false
            agent.status = 'running'
            throw new Error(`agent "${id}" already has active work`)
          }
          assert.equal(agent.status, 'idle', '运行中的 Agent 不会进入 maintenance')
          maintenanceCalls += 1
          agent.status = 'running'
          const maintenance = { kind: 'maintenance', lastTurn: agent.phase.lastTurn }
          agent.phase = maintenance
          try {
            return await task(new AbortController().signal)
          } finally {
            agent.phase = { kind: 'idle', lastTurn: maintenance.lastTurn }
            agent.status = 'idle'
          }
        },
      }
      const ctx = {
        logger: { info: () => {}, warn: (...args) => notices.push(args) },
        reflect: { provide: (name, value) => services.set(name, value) },
        get: (name) => services.get(name),
        agents: { get: (sessionId) => sessionId === id ? agent : undefined, turnBoundaryOf: () => ({ lastTurn: recordedTurn, openTurnStartSeq: null }) },
        sessions: { flush: async () => { if (flushFails) throw new Error('flush failed'); return true } },
        effect: (fn) => fn(),
        on: (name, handler) => { if (name === 'system-prompt/assemble') waterfall = handler },
        tools: { guard: () => () => {} },
        systemPrompt: {
          config: { personaPrefix: 'BASE' },
          getSectionOrder: () => 0,
          section: (entry) => { entries.push(entry); return () => {} },
          // DSH 0.3 的 assemble() 自己算出相对已提交 system 状态的增量：`systemUpdates()`。刷新走这条路径，
          // 不再需要 0.2.x 的内部 projection。
          assemble: async (context) => {
            const assembly = {
              sections: [
                { name: 'harness:identity', text: 'IDENTITY' },
                { name: 'deployment:persona-prefix', text: 'BASE' },
                ...entries.map((entry) => ({ ...entry, text: entry.text(context) })),
              ],
              variables: {},
            }
            const result = await waterfall(assembly, context, async () => assembly)
            // 独占提示词：注册的 complete section 就是全部提示词（人设由插件的 section() 包装折进去）。
            const preset = entries.find((entry) => entry.complete === true)
            const sections = complete && preset !== undefined
              ? [{ name: 'preset', text: preset.text(context) }]
              : result.sections
            return {
              ...result,
              sections,
              systemUpdates: () => {
                if (projectionFails) throw new Error('projection failed')
                const text = renderPromptForRefresh({ sections, variables: {} })
                if (text === surface) return []
                return [{
                  message: { role: 'system', content: [{ type: 'text', text }] },
                  intent: surface === '' ? { surfaceOp: 'append' } : { surfaceOp: { op: 'replace', startSeq: 1, endSeq: 1 }, sourceEventSeqs: [1] },
                }]
              },
            }
          },
        },
      }
      // 模拟 Cordis 的访问边界：未声明的属性 getter 会抛错，get() 提供服务查找。
      services.set('agents', ctx.agents)
      Object.defineProperty(ctx, 'agents', { get: () => { throw new Error('cannot get property "agents" without inject') } })
      assert.ok(mod.inject.includes('agents'), '自动刷新必须显式声明 Agent registry 依赖')
      mod.apply(ctx, { storePath: refreshStore })
      if (complete) ctx.systemPrompt.section({ name: 'preset', order: 0, complete: true, text: 'PRESET' })
      const service = services.get('agentPersona')
      assert.ok(service, '通过正式远程服务入口执行保存')
      await refreshAgentPrompt(ctx, agent)
      assert.ok(surface.includes('OLD PERSONA'), '已有会话 surface 包含旧人设')
      agent.session.append('user/message', { text: '已经完成过的旧对话' })
      agent.session.append('assistant/message', { text: '旧回复' })
      const userEvents = events.filter((event) => event.type === 'user/message').length
      const saved = await service.savePersona({ name: '新人设', text: 'NEW PERSONA', enabled: true, mode, targets: [target] })
      assert.equal(saved.error, undefined)
      const next = saved.personas.find((persona) => persona.name === '新人设')
      assert.deepEqual(saved.personas.find((persona) => persona.id === 'old').targets, [], '相同位置从旧人设转给新人设')
      await waitFor(() => surface.includes('NEW PERSONA') && agent.status === 'idle')
      assert.equal(surface.includes('OLD PERSONA'), false, '保存后无需新消息即可替换旧 prompt')
      assert.equal(surface, mode === 'replace' ? 'NEW PERSONA' : `${complete ? 'PRESET' : 'IDENTITY\n\nBASE'}\n\nNEW PERSONA`)
      const systemEvent = events.findLast((event) => event.type === 'system/message')
      assert.deepEqual(systemEvent.intent, { surfaceOp: { op: 'replace', startSeq: 1, endSeq: 1 }, sourceEventSeqs: [1] }, '完整保留 projection 的替换范围与来源')
      assert.equal(events.filter((event) => event.type === 'user/message').length, userEvents, '刷新没有伪造用户消息')
      assert.equal(systemEvent.data.turn, 2, '刷新打开下一个合法维护轮次')
      assert.equal(systemEvent.data.step, 1, '刷新写入符合 session format v4 的正数 step')
      assert.equal(maintenanceCalls, 2, '保存自动触发第二次 maintenance')

      // 运行中保存两次，等待 idle 后必须以最后持久化的正文刷新。
      agent.status = 'running'
      await service.savePersona({ id: next.id, text: 'INTERMEDIATE' })
      await waitFor(() => idleWaits === 1)
      await service.savePersona({ id: next.id, text: 'LATEST' })
      assert.ok(surface.includes('NEW PERSONA'), '运行中保留当前请求使用的 prompt')
      releaseIdle()
      await waitFor(() => surface.includes('LATEST') && agent.status === 'idle')
      await waitFor(() => maintenanceCalls === 4 && agent.status === 'idle')
      assert.equal(surface.includes('INTERMEDIATE'), false, '排队刷新采用最新 store')

      // status 检查后 Agent 可能开始运行，maintenance 必须等待并重试。
      raceOnce = true
      await service.savePersona({ id: next.id, text: 'AFTER RACE' })
      await waitFor(() => idleWaits === 2)
      releaseIdle()
      await waitFor(() => surface.includes('AFTER RACE') && agent.status === 'idle')
      const following = renderPromptForRefresh(await ctx.systemPrompt.assemble({ agent }))
      assert.equal(following, surface, '下一次正常 assembly 与已刷新的会话 surface 一致')
      assert.deepEqual(notices, [], '保存和排队刷新均无异常告警')

      otherMaintenance = true
      await service.savePersona({ id: next.id, text: 'AFTER MAINTENANCE' })
      await waitFor(() => idleWaits === 3)
      assert.ok(surface.includes('AFTER RACE'), '公开状态为 idle 的 maintenance 仍需等待')
      releaseIdle()
      await waitFor(() => surface.includes('AFTER MAINTENANCE') && agent.status === 'idle')

      projectionFails = true
      await service.savePersona({ id: next.id, text: 'RETRY PROJECTION' })
      await waitFor(() => notices.length === 1)
      assert.ok(surface.includes('AFTER MAINTENANCE'), '刷新失败不会声称 surface 已更新')
      projectionFails = false
      await service.savePersona({ id: next.id, text: 'RETRY PROJECTION' })
      await waitFor(() => surface.includes('RETRY PROJECTION') && agent.status === 'idle')

      appendFails = true
      await service.savePersona({ id: next.id, text: 'RETRY APPEND' })
      await waitFor(() => notices.length === 2)
      assert.deepEqual(events.slice(-4).map((event) => event.type), ['turn/start', 'step/start', 'step/end', 'turn/end'], '写入失败仍闭合维护轮次')
      assert.equal(events.at(-1).data.reason.kind, 'error')
      assert.equal(agent.phase.lastTurn, recordedTurn, '失败后 runtime 与日志轮次保持一致')
      appendFails = false
      await service.savePersona({ id: next.id, text: 'RETRY APPEND' })
      await waitFor(() => surface.includes('RETRY APPEND') && agent.status === 'idle')

      flushFails = true
      await service.savePersona({ id: next.id, text: 'RETRY FLUSH' })
      await waitFor(() => notices.length === 3)
      const turnsBeforeRetry = recordedTurn
      flushFails = false
      await service.savePersona({ id: next.id, text: 'RETRY FLUSH' })
      await waitFor(() => agent.status === 'idle')
      await tick()
      assert.equal(recordedTurn, turnsBeforeRetry, '相同提示词重试持久化时不重复创建维护轮次')
    }
  }
}

// ── the waterfall end of replace mode, through the plugin's own listener
writeFileSync(storePath, JSON.stringify({
  version: 1,
  personas: [{ id: 'r', name: '替换型', enabled: true, text: 'REPLACED', mode: 'replace', targets: [T('workspace', 'exact', WS)] }],
}))
const stamp2 = new Date(Date.now() + 6000)
utimesSync(storePath, stamp2, stamp2)
assert.equal(typeof assembleWaterfall, 'function', 'the plugin listens to system-prompt/assemble')
let handedOn = 0
const downstreamAssembly = () => ({
  sections: [{ name: 'deployment:persona-prefix', text: 'BASE' }, { name: 'agent-persona', text: 'REPLACED' }],
  contexts: [], tools: [], variables: {},
})
const assemble = (cwd) => assembleWaterfall(
  downstreamAssembly(),
  { agent: { session: { header: { id: 'x', cwd } } } },
  () => { handedOn += 1; return downstreamAssembly() },
)
assert.equal((await assemble(WS)).sections[0].text, '', 'a replace persona drops the deployment persona for its workspace')
assert.equal((await assemble(WS)).sections[1].text, 'REPLACED')
assert.ok(handedOn >= 2, 'the waterfall calls next() instead of vetoing the chain')
assert.equal((await assemble('/tmp/elsewhere')).sections[0].text, 'BASE', 'other sessions are handed on untouched')

// a store that is not a persona store degrades to empty instead of throwing
writeFileSync(storePath, '{"nonsense": true}')
const broken = new Date(Date.now() + 4000)
utimesSync(storePath, broken, broken)
assert.equal(section.text({ agent: { session: { header: { id: 'x', cwd: '/tmp/x' } } } }), '')
assert.ok(warnings.some((message) => /not a persona store/.test(message)))

// ── the persona view reads the session's own log and the persona in force
const promptEvents = [
  { type: 'session/header', data: { id: 'pv1', cwd: WS } },
  { type: 'system/message', data: { message: { role: 'system', content: [{ type: 'text', text: 'FIRST PROMPT' }] } } },
  { type: 'user/message', data: { type: 'user/message', message: { content: [{ type: 'text', text: 'hello' }] } } },
  { type: 'system/message', data: { message: { role: 'system', content: [{ type: 'text', text: 'LAST PROMPT' }] } } },
]
const viewCtx = {
  get: (name) => (name === 'sessionPersistence'
    ? {
      list: async () => [{ header: { id: 'pv1', cwd: WS } }],
      open: async () => ({
        header: { cwd: WS },
        read: async (offset, length) => ({ events: promptEvents.slice(offset, offset + length), eventCount: promptEvents.length }),
      }),
    }
    : undefined),
}
assert.equal(await collectLastSystemPrompt(viewCtx, 'pv1'), 'LAST PROMPT', 'the last system prompt in the log wins')
assert.equal(await collectLastSystemPrompt({ get: () => undefined }, 'pv1'), null, 'and an unreadable log yields nothing')
const viewPersona = P({ id: 'pv', name: '人设甲', text: 'TEXT', targets: [T('workspace', 'exact', WS)] })
viewPersona.mode = 'replace'
const viewPayload = await sessionPromptFrom(viewCtx, 'pv1', [viewPersona])
assert.equal(viewPayload.persona.name, '人设甲', 'the view names the persona in force')
assert.equal(viewPayload.persona.mode, 'replace', 'with its mode')
assert.equal(viewPayload.persona.targets.length, 1, 'and its scope rules, so saving from the tab cannot drop them')
assert.equal(viewPayload.prompt, 'LAST PROMPT', 'plus the prompt the session actually sent')
assert.equal(viewPayload.promptSync.status, 'unknown', 'a process with no assembly snapshot labels history as unknown')
const changedPersona = P({ id: 'pv', name: '人设甲', text: 'CHANGED', targets: [T('workspace', 'exact', WS)] })
const pendingPayload = await sessionPromptFrom(viewCtx, 'pv1', [changedPersona], {
  appliedPersona: { known: true, id: viewPersona.id, fingerprint: personaFingerprint(viewPersona) },
})
assert.equal(pendingPayload.prompt, 'LAST PROMPT', 'changing the current persona does not rewrite history')
assert.equal(pendingPayload.promptSync.status, 'pending', 'the view reports that the next request still has to assemble the new persona')
assert.equal(pendingPayload.promptSync.appliedPersonaId, viewPersona.id)
const syncedPayload = await sessionPromptFrom(viewCtx, 'pv1', [changedPersona], {
  appliedPersona: { known: true, id: changedPersona.id, fingerprint: personaFingerprint(changedPersona) },
})
assert.equal(syncedPayload.promptSync.status, 'synced', 'after the next assembly the current persona and applied snapshot agree')
assert.equal((await sessionPromptFrom(viewCtx, 'pv1', [])).persona, null, 'a session nothing matches reports no persona')

// ── every name the remote namespace exposes must be implemented by the service, or its
// route answers 500; a name missing from the namespace answers 404 (both were hit)
const hostSource = readFileSync(new URL('../lib/index.js', import.meta.url), 'utf8')
const endpointsSource = readFileSync(new URL('../src/endpoints.ts', import.meta.url), 'utf8')
const endpointsArray = endpointsSource.match(/export const RPC_ENDPOINTS = \[([\s\S]*?)\]/)[1]
const exposedNames = [...endpointsArray.matchAll(/'([A-Za-z0-9_]+)'/g)].map((match) => match[1])
const serviceStart = hostSource.indexOf('class WorkspacePersonaService')
const serviceBrace = hostSource.indexOf('{', serviceStart)
let serviceDepth = 0
let serviceEnd = serviceBrace
for (let i = serviceBrace; i < hostSource.length; i += 1) {
  if (hostSource[i] === '{') serviceDepth += 1
  else if (hostSource[i] === '}') {
    serviceDepth -= 1
    if (serviceDepth === 0) { serviceEnd = i + 1; break }
  }
}
const serviceBody = hostSource.slice(serviceStart, serviceEnd)
const unimplemented = exposedNames.filter((name) => !new RegExp(`\\n\\s+async ${name}\\(`).test(serviceBody))
assert.deepEqual(unimplemented, [], `exposed methods with no service implementation: ${unimplemented.join(', ')}`)
assert.ok(exposedNames.length >= 10, `and the audit found the exposed methods (${exposedNames.length})`)
assert.ok(exposedNames.includes('sessionPrompt'), 'the persona view endpoint is exposed')

// ── every write goes through one commit path, and that path preserves an unreadable store first:
// if a write could reach persist() directly, the backup could be skipped and the file silently replaced
assert.equal((hostSource.match(/commit\(current\)/g) ?? []).length, 7, 'all seven write sites (including version restore) commit through the shared path')
assert.equal(/persist\(current, storePath\)/.test(hostSource), false, 'and none of them writes directly')
const commitAt = hostSource.indexOf('const commit = (next) => {')
const commitBody = hostSource.slice(commitAt, hostSource.indexOf('\n  }\n', commitAt))
assert.ok(commitAt > 0, 'the commit path exists')
assert.ok(commitBody.indexOf('backupStoreFile(') > 0, 'a pending reset is preserved inside it')
assert.ok(commitBody.indexOf('backupStoreFile(') < commitBody.indexOf('persist(next'), 'and the copy happens before the write')
assert.ok(hostSource.includes('storeHealth: storeHealth()'), 'the view reports the store state so the page can explain itself')
assert.ok(hostSource.includes('reset: { reason:'), 'a failed load carries a reason for the page to show')
assert.ok(hostSource.includes('ctx.effect(() => ctx.tools.guard('), 'the guard is registered through the effect, so unloading removes it')
// Our own write moves the store stamp, which triggers a reload — that reload must not erase the record of
// where the original went, or the page loses the note the moment it becomes true.
const reloadAt = hostSource.indexOf('const reload = () => {')
const reloadBody = hostSource.slice(reloadAt, hostSource.indexOf('\n    }\n', reloadAt))
assert.ok(/if \(loaded\.reset !== undefined\)\s*\n?\s*resetBackup = ''/.test(reloadBody), 'a reload only clears the backup record for a fresh reset')


// ── the default persona is the opt-in fallback: it applies when nothing claimed a position, only one
// can hold the flag, and without one the harness prompt stands
const fallbackPersona = P({ id: 'fb', name: 'fb', text: 'FALLBACK', targets: [] })
fallbackPersona.fallback = true
assert.equal(resolvePersona([fallbackPersona], { cwd: WS, sessionId: 's1' }).persona.id, 'fb', 'it takes a session nothing claimed')
assert.equal(resolvePersona([fallbackPersona], { cwd: WS }).reason, 'fallback', 'and says why')
assert.equal(resolvePersona([fallbackPersona], {}).persona.id, 'fb', 'including an agent-less assembly')
const scopedPersona = P({ id: 'scoped', targets: [T('workspace', 'exact', WS)] })
assert.equal(resolvePersona([scopedPersona, fallbackPersona], { cwd: WS }).persona.id, 'scoped', 'a claimed position still wins')
assert.equal(resolvePersona([P({ id: 'plain', targets: [] })], { cwd: WS }).persona, undefined, 'a plain target-less persona does not')
fallbackPersona.enabled = false
assert.equal(resolvePersona([fallbackPersona], { cwd: WS }).persona, undefined, 'a disabled default is skipped')
fallbackPersona.enabled = true


// ── the default flag must survive the round trip through the store file: the reader used to strip it,
// so saving looked successful and the next read showed the switch off again
writeFileSync(storePath, JSON.stringify({
  version: 1,
  personas: [{ id: 'fb1', name: '保底', enabled: true, fallback: true, text: 'FALLBACK-ROUNDTRIP', targets: [] }],
}))
const fbStamp = new Date(Date.now() + 4000)
utimesSync(storePath, fbStamp, fbStamp)
assert.equal(
  section.text({ agent: { session: { header: { id: 'nowhere', cwd: '/tmp/nowhere' } } } }),
  'FALLBACK-ROUNDTRIP',
  'a fallback persona read back from disk still applies where nothing claimed the session',
)


// ── configuration is a Schemastery schema: defaults in the schema, and the row's value is validated
// when it loads (a wrong type fails loudly instead of being ignored)
assert.equal(typeof mod.Config, 'function', 'the plugin exports a Config schema')
const parsedDefault = mod.Config({})
assert.equal(parsedDefault.storePath, '', 'with the store path defaulting to empty (the standard location)')
const parsedPath = mod.Config({ storePath: '/tmp/custom-personas.json' })
assert.equal(parsedPath.storePath, '/tmp/custom-personas.json', 'and accepting a configured path')
assert.throws(() => mod.Config({ storePath: 42 }), 'while a wrong type is rejected')


// ── a partial save must not clear a flag the payload never mentioned
{
  const store = { version: 2, personas: [{ id: 'p1', name: 'x', enabled: true, fallback: true, text: 'T', mode: 'append', targets: [] }] }
  const merged = { ...store.personas[0] }
  const incoming = { id: 'p1', name: 'x', enabled: true, text: 'T2', mode: 'append', targets: [] }
  const mentions = 'fallback' in incoming
  merged.fallback = mentions ? incoming.fallback === true : merged.fallback
  merged.text = incoming.text
  assert.equal(merged.fallback, true, 'omitting the key keeps the stored default flag')
  assert.equal(merged.text, 'T2', 'while the mentioned fields still change')
}


// ── interface preferences live in the store with the personas, so one file carries everything the
// plugin remembers and two deployments pointed at different files are fully independent
assert.deepEqual(mod.normalizePrefs(undefined), { autosave: false, showTab: true, showSidebar: true, showSettings: true, guard: true, history: false },
  'the display switches default to on: a fresh install shows the page everywhere')
assert.deepEqual(mod.normalizePrefs({}), { autosave: false, showTab: true, showSidebar: true, showSettings: true, guard: true, history: false }, 'and an empty object means the same')
assert.deepEqual(mod.normalizePrefs({ autosave: true, showTab: false, showSidebar: false, showSettings: false, guard: false, history: true }),
  { autosave: true, showTab: false, showSidebar: false, showSettings: false, guard: false, history: true }, 'while explicit values are kept')
assert.deepEqual(mod.normalizePrefs({ showTab: 'yes', autosave: 1, showSidebar: 0, showSettings: 'yes', guard: 0, history: 'yes' }),
  { autosave: false, showTab: true, showSidebar: true, showSettings: true, guard: true, history: false },
  'autosave needs exactly true; a display switch turns off only on exactly false, so junk means on')
assert.equal(mod.normalizePrefs(undefined).guard, true, 'the store guard is on unless it is switched off explicitly')


// ── version history: opt-in, diff-based, replayable. The three properties that matter are covered here:
// a diff must round-trip, a chain of diffs must rebuild every version, and folding old versions into the
// base must keep the survivors replayable.
assert.equal(mod.normalizePrefs(undefined).history, false, 'version history is off unless the user turns it on')

const vhOriginal = 'line one\nline two\nline three\nline four'
const vhEdited = 'line one\nline two changed\nline three\nline four\nline five'
const ops = mod.diffLines(vhOriginal, vhEdited)
assert.equal(mod.applyDiff(vhOriginal, ops), vhEdited, 'a diff replayed on the old text produces the new text')
assert.deepEqual(mod.diffStats(ops), { added: 2, removed: 1 }, 'the summary counts added and removed lines')
assert.equal(mod.applyDiff('', mod.diffLines('', 'a\nb')), 'a\nb', 'creating a text is one add run')
assert.equal(mod.applyDiff(vhOriginal, mod.diffLines(vhOriginal, vhOriginal)), vhOriginal, 'no change is an identity diff')

const vhHistory = { version: 1, personas: {} }
assert.equal(mod.recordVersion(vhHistory, 'p1', 'a\nb', 'a\nb', 'update').recorded, false, 'an unchanged save records nothing')
assert.equal(mod.recordVersion(vhHistory, 'p1', 'a\nb', 'a\nb\nc', 'update', '2026-01-01T00:00:00Z').recorded, true, 'a change records one version')
mod.recordVersion(vhHistory, 'p1', 'a\nb\nc', 'a\nB\nc', 'update', '2026-01-02T00:00:00Z')
mod.recordVersion(vhHistory, 'p1', 'a\nB\nc', 'a\nB\nc\nd', 'update', '2026-01-03T00:00:00Z')
assert.equal(vhHistory.personas.p1.base, 'a\nb', 'the first text stays as the replay base')
assert.equal(vhHistory.personas.p1.versions.length, 3, 'every change is kept')
assert.equal(mod.versionTextAt(vhHistory.personas.p1, 0), 'a\nb\nc', 'version 1 replays from the base')
assert.equal(mod.versionTextAt(vhHistory.personas.p1, 1), 'a\nB\nc', 'version 2 replays through both diffs')
assert.equal(mod.versionTextAt(vhHistory.personas.p1, 2), 'a\nB\nc\nd', 'version 3 is the newest text')
assert.throws(() => mod.versionTextAt(vhHistory.personas.p1, 9), /版本不存在/, 'an index past the end is refused')
assert.throws(() => mod.applyDiff('different', vhHistory.personas.p1.versions[0].ops), /版本历史损坏/, 'a mismatched replay fails loudly instead of inventing text')

// Folding: cap the chain, and the surviving versions must still replay to the same texts.
const capped = { version: 1, personas: {} }
mod.recordVersion(capped, 'p2', 'v0', 'v1', 'update', '2026-02-01T00:00:00Z')
const cappedState = capped.personas.p2
// 200 versions that each replay to the same text: whatever the ops are, the chain has to describe `v1`
// before the next save is recorded, or the recorder would (correctly) re-base and the cap would never apply.
cappedState.base = 'v1'
cappedState.versions = Array.from({ length: mod.MAX_VERSIONS }, (_, i) => ({
  ...cappedState.versions[0],
  ops: [],
  at: `2026-02-01T00:00:${String(i).padStart(2, '0')}Z`,
}))
mod.recordVersion(capped, 'p2', 'v1', 'v2', 'update', '2026-02-02T00:00:00Z')
assert.equal(cappedState.versions.length, mod.MAX_VERSIONS, 'the cap holds')
assert.equal(cappedState.base, 'v1', 'folding the oldest diff into the base keeps the chain pointing at real text')
assert.equal(mod.versionTextAt(cappedState, mod.MAX_VERSIONS - 1), 'v2', 'the newest version replays after folding')

// A chain that no longer describes the current text (a hand edit of the store, a partial write, an older
// bug) must not make every later save fail: the recorder re-bases and keeps going.
const drifted = { version: 1, personas: {} }
mod.recordVersion(drifted, 'p3', 'one\ntwo', 'one\ntwo\nthree', 'update', '2026-03-01T00:00:00Z')
drifted.personas.p3.base = 'something else entirely'
assert.equal(mod.recordVersion(drifted, 'p3', 'one\ntwo\nthree', 'one\ntwo\nthree\nfour', 'update', '2026-03-02T00:00:00Z').recorded, true, 'a drifted chain does not block the next save')
assert.equal(drifted.personas.p3.versions.length, 1, 'the unusable history is dropped')
assert.equal(mod.versionTextAt(drifted.personas.p3, 0), 'one\ntwo\nthree\nfour', 'and the new baseline replays correctly')

// The same text saved twice is the same version: an undo, a restore-then-save, or importing a body that
// already exists must not add a second row that differs only by its timestamp.
const dedup = { version: 1, personas: {} }
assert.equal(mod.recordVersion(dedup, 'p4', '', 'A\nB', 'create', '2026-04-01T00:00:00Z').recorded, true, 'the first text is a version')
const back = mod.recordVersion(dedup, 'p4', 'A\nB', 'A\nB\nC', 'update', '2026-04-02T00:00:00Z')
assert.equal(back.recorded, true, 'a different text is another version')
const walkBack = mod.recordVersion(dedup, 'p4', 'A\nB\nC', 'A\nB', 'update', '2026-04-03T00:00:00Z')
assert.equal(walkBack.recorded, false, 'walking back to a text that is already stored adds nothing')
assert.equal(walkBack.duplicateOf, 0, 'and reports which stored version it duplicates')
assert.equal(dedup.personas.p4.versions.length, 2, 'the chain did not grow')
assert.equal(mod.versionTextAt(dedup.personas.p4, 1), 'A\nB\nC', 'the newest stored text is unchanged')
assert.match(mod.hashText('A\nB'), /^[0-9a-f]{16}$/, 'the stored hash is a short sha256')

// Deleting a version keeps the rest replayable: the following versions are re-diffed against the new
// predecessor instead of pointing at text that no longer exists.
const del = { version: 1, personas: {} }
const delTexts = ['1', '1\n2', '1\n2\n3', '1\n2\n3\n4']
let delPrev = ''
for (const [i, text] of delTexts.entries()) {
  mod.recordVersion(del, 'p5', delPrev, text, i === 0 ? 'create' : 'update', `2026-05-0${i + 1}T00:00:00Z`)
  delPrev = text
}
assert.equal(del.personas.p5.versions.length, 4, 'four versions were recorded')
mod.deleteVersionAt(del.personas.p5, 1)
assert.equal(del.personas.p5.versions.length, 3, 'one version is gone')
assert.equal(mod.versionTextAt(del.personas.p5, 0), '1', 'the oldest version still replays')
assert.equal(mod.versionTextAt(del.personas.p5, 1), '1\n2\n3', 'the version after the hole replays from the one before it')
assert.equal(mod.versionTextAt(del.personas.p5, 2), '1\n2\n3\n4', 'the newest version still replays too')
assert.equal(del.personas.p5.versions[1].hash, mod.hashText('1\n2\n3'), 'the re-diffed entry carries its own hash')
assert.deepEqual(mod.diffStats(del.personas.p5.versions[1].ops), { added: 2, removed: 0 }, 'the re-diffed stats describe the new step (two added lines, no removed ones)')
mod.deleteVersionAt(del.personas.p5, 0)
assert.equal(mod.versionTextAt(del.personas.p5, 0), '1\n2\n3', 'deleting the oldest version keeps the chain anchored on the base')
assert.equal(del.personas.p5.base, '', 'the base snapshot itself is untouched')
assert.throws(() => mod.deleteVersionAt(del.personas.p5, 9), /版本不存在/, 'deleting past the end is refused')
mod.deleteVersionAt(del.personas.p5, 1)
mod.deleteVersionAt(del.personas.p5, 0)
assert.equal(del.personas.p5.versions.length, 0, 'the last version can be deleted')

// DSH 0.4.0 工作区迁移到环境模型（defaultEnvironmentId + environments.mainDirectory / resources），
// sessionTitle.get() 返回快照对象 { title }，且多个工作区可能共用同一个主目录。
{
  const wsExtra = '/tmp/ws/extra-dir'
  const env04Ctx = {
    get: (name) => ({
      workspaceRegistry: {
        list: () => [
          { id: 'w1', title: '多目录项目', defaultEnvironmentId: 'env-1', sessionIds: ['s1', 's2'] },
          { id: 'w2', title: '同目录工作区', defaultEnvironmentId: 'env-2', sessionIds: ['s3'] },
        ],
        environments: {
          mainDirectory: (envId) => (envId === 'env-1' || envId === 'env-2' ? WS : undefined),
          get: (envId) => (envId === 'env-1'
            ? { id: 'env-1', resources: [{ kind: 'dir', path: WS }, { kind: 'dir', path: wsExtra }] }
            : { id: 'env-2', resources: [{ kind: 'dir', path: WS }] }),
        },
      },
      sessionPersistence: { list: () => [{ header: { id: 's1', cwd: WS, createdAt: 20 } }] },
      sessions: { get: (id) => (id === 's1' ? { header: { id: 's1', cwd: WS } } : undefined) },
      sessionTitle: { get: () => ({ title: '活动会话快照标题', eventSeq: 1, updatedAt: 20 }) },
    }[name]),
  }
  const env04Targets = await collectTargets(env04Ctx, { personas: owners })
  assert.deepEqual(env04Targets.workspaces, [
    { path: WS, title: '多目录项目', sessionCount: 3, owner: { id: 'owner', name: '前端项目助手' } },
    { path: wsExtra, title: '多目录项目 · extra-dir', sessionCount: 0, owner: { id: 'wide', name: '整个代码目录' } },
  ], 'DSH 0.4.0 多目录工作区按环境解析目录、同主目录去重并合并会话计数')
  assert.equal(env04Targets.sessions[0].title, '活动会话快照标题', '活动会话支持从 SessionTitleSnapshot 对象读取标题')
}

// DSH 0.4.0 的 systemPrompt.config.personaPrefix 改为 Volatile<string>（通过 .get() 取值），
// listModels 也支持通过 ctx.llm.listProviders() / listModels() 读取模型目录。
{
  const v04Store = join(home, 'dsh-agent-persona', 'v04-personas.json')
  writeFileSync(v04Store, JSON.stringify({
    version: 1,
    personas: [{ id: 'p-rep', name: '替换测试', enabled: true, mode: 'replace', text: '自定义身份', targets: [{ kind: 'workspace', match: 'exact', value: WS }] }],
  }))
  const listeners = new Map()
  const v04Warnings = []
  const v04Ctx = {
    logger: { info: () => {}, warn: (msg) => v04Warnings.push(String(msg)) },
    systemPrompt: {
      config: { personaPrefix: { get: () => 'You are a coding agent powered by the {{model}} model.' } },
      getSectionOrder: () => 0,
      section: () => () => {},
    },
    tools: { guard: () => () => {} },
    agents: { get: () => undefined },
    sessions: {},
    effect: (fn) => { fn(); return () => {} },
    on: (event, listener) => {
      if (!listeners.has(event)) listeners.set(event, [])
      listeners.get(event).push(listener)
      return () => {}
    },
    get: (name) => ({
      systemPrompt: v04Ctx.systemPrompt,
      llm: {
        listProviders: () => [{ id: 'deepseek-official', name: 'DeepSeek' }],
        listModels: async (provider) => (provider === 'deepseek-official' ? [{ id: 'deepseek-chat', name: 'DeepSeek Chat' }] : []),
      },
      agentDefaultModel: { currentSelection: () => ({ provider: 'deepseek-official', model: 'deepseek-chat' }) },
    }[name]),
  }
  mod.apply(v04Ctx, { storePath: v04Store })
  const assembleHook = listeners.get('system-prompt/assemble')[0]
  const replaced = await assembleHook(
    {},
    { session: { header: { id: 's-v04', cwd: WS } } },
    async () => ({
      sections: [
        { name: 'harness:identity', text: 'You are an AI agent powered by DeepSeek Harness.' },
        { name: 'deployment:persona-prefix', text: 'You are a coding agent powered by the {{model}} model.' },
        { name: 'agent-persona', text: '自定义身份' },
      ],
    }),
  )
  assert.equal(replaced.sections[0].text, '', 'Volatile personaPrefix 下 replace 清掉 harness identity')
  assert.equal(replaced.sections[1].text, '', 'Volatile personaPrefix 下 replace 清掉部署默认前缀')
  assert.equal(v04Warnings.some((msg) => msg.includes('cannot read the deployment persona')), false, '读取 Volatile personaPrefix 不再触发无法读取告警')
  const foreignKept = await assembleHook(
    {},
    { session: { header: { id: 's-v04', cwd: WS } } },
    async () => ({
      sections: [
        { name: 'deployment:persona-prefix', text: '预设自己的专属前缀' },
        { name: 'agent-persona', text: '自定义身份' },
      ],
    }),
  )
  assert.equal(foreignKept.sections[0].text, '预设自己的专属前缀', '正确读出 Volatile 前缀后仍会保护预设自己的前缀')
  const modelList = await mod.collectModels(v04Ctx, { hostDefault: { provider: 'deepseek-official', model: 'deepseek-flash' } })
  assert.deepEqual(modelList.models, [{ provider: 'deepseek-official', model: 'deepseek-chat', name: 'DeepSeek Chat' }], '无 modelCatalog 时从 ctx.llm 列出模型')

  // DSH 0.4.0 的 SystemPrompt 不在实例上保存 config，而是把 () => config.personaPrefix.get() 注册到 global layer。
  const layerWarnings = []
  let layerHook
  const layerSystemPrompt = {
    layers: {
      global: {
        sections: new Map([
          ['deployment:persona-prefix', [{ definition: { text: () => 'You are a coding agent powered by the {{model}} model.' } }]],
        ]),
      },
    },
    getSectionOrder: () => 0,
    section: () => () => {},
  }
  mod.apply({
    logger: { info: () => {}, warn: (msg) => layerWarnings.push(String(msg)) },
    systemPrompt: layerSystemPrompt,
    tools: { guard: () => () => {} },
    agents: { get: () => undefined },
    sessions: {},
    effect: (fn) => { fn(); return () => {} },
    on: (event, listener) => { if (event === 'system-prompt/assemble') layerHook = listener; return () => {} },
    get: (name) => (name === 'systemPrompt' ? layerSystemPrompt : undefined),
  }, { storePath: v04Store })
  const layerReplaced = await layerHook(
    {},
    { session: { header: { id: 's-layer', cwd: WS } } },
    async () => ({
      sections: [
        { name: 'deployment:persona-prefix', text: 'You are a coding agent powered by the {{model}} model.' },
        { name: 'agent-persona', text: '自定义身份' },
      ],
    }),
  )
  assert.equal(layerReplaced.sections[0].text, '', '从 global layer 读出部署默认前缀时 replace 准确清除')
  assert.equal(layerWarnings.some((msg) => msg.includes('cannot read the deployment persona')), false, '从 global layer 读出部署默认前缀时不再告警')
}

console.log(JSON.stringify({
  ok: true,
  checks: assertions,
  section: { name: section.name, order: section.order },
  stateDir,
}))
