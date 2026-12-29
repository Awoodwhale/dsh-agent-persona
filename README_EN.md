<p align="center">
  <img src="docs/images/showcase/banner.png" alt="dsh-agent-persona: workspace and session scoped system prompt personas" width="100%" />
</p>

<div align="center">

# dsh-agent-persona

**Scoped system prompt personas per workspace and session for DeepSeek Harness (DSH)**

[简体中文](./README.md) · [Changelog](./CHANGELOG.md) · [Architecture](./docs/architecture.md) · [Development](./docs/development.md) · [Companion Plugin](#companion-plugin)

[![npm version](https://img.shields.io/npm/v/dsh-agent-persona?color=2563eb&label=npm)](https://www.npmjs.com/package/dsh-agent-persona)
[![CI](https://github.com/Awoodwhale/dsh-agent-persona/actions/workflows/ci.yml/badge.svg)](https://github.com/Awoodwhale/dsh-agent-persona/actions/workflows/ci.yml)
[![DSH](https://img.shields.io/badge/DSH-0.2%20~%200.4-0ea5e9)](./package.json)
[![Node.js](https://img.shields.io/badge/Node.js-22.19%2B%20%7C%2024%2B-43853d)](./package.json)
[![License](https://img.shields.io/badge/License-Apache--2.0-blue)](./LICENSE)

<p align="center">
  <a href="#key-features">Key Features</a> ·
  <a href="#how-it-works">How It Works</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#ui-walkthrough">UI Walkthrough</a> ·
  <a href="#configuration--safety">Configuration & Safety</a> ·
  <a href="#companion-plugin">Companion Plugin</a>
</p>

</div>

> [!TIP]
> Focused on **AI identity and system prompt persona management**. If you also want to control local Skill directories and MCP servers across global, project, and session scopes, pair it with [dsh-skill-mcp-manager](https://github.com/Awoodwhale/dsh-skill-mcp-manager).

## Why dsh-agent-persona

A single DeepSeek Harness installation often juggles several distinct roles: concise code edits in one repository, structured review in documentation projects, and confirmation-first operation in incident sessions. Placing those instructions in `AGENTS.md` delivers them as user-role messages with lower authority than system instructions.

`dsh-agent-persona` injects each matched persona as a dedicated **system prompt section** (`agent-persona`, immediately after the harness identity line) dispatched by workspace path or session ID:

1. Higher instruction authority: participates directly in system prompt assembly with both `append` and `replace` modes.
2. Ready for DSH 0.4.0: supports multi-directory workspace environments, `Volatile` configuration values, and `complete: true` whole-prompt presets (such as Chat mode).
3. Live refresh on save: active sessions whose prompts have already been assembled in the current process automatically refresh their real system prompt when idle via a maintenance turn, without sending a message or invoking the model.

## Key Features

<p align="center">
  <img src="docs/images/showcase/features.png" alt="dsh-agent-persona core capabilities" width="100%" />
</p>

| Capability | Summary |
|---|---|
| **Flexible Scope Rules** | Target workspace directories (including DSH 0.4.0 main and attached directories) or individual sessions with exact, prefix, contains, and regex matching plus an explicit fallback persona |
| **Append / Replace & Complete Presets** | Append after the host identity line or replace the host identity and deployment default prefix; bridges `complete: true` presets seamlessly |
| **Four Synchronized Surfaces** | Manage personas from Settings, the conversation **人设** tab, the `dsh-better-sidebar` card, and the Plugins detail page with 6 synced switches |
| **AI Rewriting & Markdown Preview** | Polish, expand, compress, or draft with DSH's configured model (supporting `ctx.llm` model enumeration); proposals enter the editor only when explicitly accepted |
| **Opt-in Chained Version History** | Records line-by-line diffs per persona in `personas.history.json` with sha256 deduplication, arbitrary restore, chain recalculation on delete, and self-healing backup |
| **Import / Export & Store Guard** | Export portable JSON and preview imports live (imported personas always start disabled); registers a monotonic `tools.guard` to prevent model tool writes to persona storage |

## How It Works

<p align="center">
  <img src="docs/images/showcase/workflow.png" alt="Persona matching and system prompt injection workflow" width="100%" />
</p>

### Matching Precedence

During each system prompt assembly, one persona is selected in order:

1. Disabled personas and personas with zero scope targets are skipped (empty targets represent drafts unless marked as the default fallback).
2. Matching rules are scored by `targetSpecificity`: `kind` (`sessionId = 3`, `workspace = 1`) and `match` (`exact = 2`, `prefix = 1`, `contains` / `regex = 0`) yield `kind * 2 + match` (8 down to 2). Each persona competes using its highest-scoring match.
3. Higher specificity wins; ties go to the persona higher in the list.
4. When no rule matches, the enabled fallback persona (`fallback: true`) is selected if present; otherwise nothing is injected.
5. A winning persona with an empty body explicitly suppresses persona injection for that location.

> [!NOTE]
> For workspace targets, both `exact` and `prefix` expand `~/` and normalize paths via `path.resolve()`, with `prefix` bounded on directory separators (preventing `/work/app` from matching `/work/app-v2`) and case-insensitive matching on Windows. `contains`, `regex` (max 500 chars), and all `sessionId` match modes compare raw strings. Only `{{model}}` and `{{cwd}}` are interpolated; unknown `{{...}}` placeholders are sanitized before assembly.

### Injection Modes and `complete: true` Presets

| Mode | Effect |
|---|---|
| **Append (`append`, default)** | Keeps DSH's built-in identity line and appends the persona body right after it |
| **Replace (`replace`)** | Removes DSH's built-in identity line and deployment default prefix while preserving preset-specific identity sections |

When an Agent preset declares `complete: true` on its own section, the plugin wraps `systemPrompt.section()` via `bridgeCompleteSections()` so the matched persona is folded directly into that section's text provider (appended for `append`, replacing the whole text for `replace`), keeping UI preview, recorded `system/message`, and model requests consistent. See [docs/architecture.md](./docs/architecture.md) for full details.

## Quick Start

### Requirements

- Node.js `^22.19.0 || >=24.0.0`
- DeepSeek Harness (DSH) `>=0.2.0-rc.2 <0.5.0-0` (verified on DSH `0.4.0-rc.1`)

### Install, Upgrade, and Remove

```bash
# Install into the web profile (always pin an exact version)
dsh plugin --profile web add dsh-agent-persona@0.4.0

# Upgrade to a specific version
dsh plugin --profile web add dsh-agent-persona@<version>

# Uninstall (your persona store and version history remain untouched)
dsh plugin --profile web remove dsh-agent-persona
```

> [!IMPORTANT]
> Pin the exact version rather than `@latest`. When pnpm enforces `minimumReleaseAge`, `@latest` can skip a newly published release and install the previous version. Check the current version with `npm view dsh-agent-persona@latest version`, or run the bundled install scripts which resolve `latest` first:
> - macOS / Linux: `bash scripts/install.sh` (or `bash scripts/install.sh <profile>`, local checkout: `bash scripts/install.sh web .`)
> - Windows: `pwsh -File scripts/install.ps1`

Fresh installs mount automatically; after upgrading, toggle the plugin switch under **Plugins → dsh-agent-persona** or restart `dsh web` (use `sudo systemctl restart <unit>` when managed by systemd). Verify load status via:

```bash
cat ~/.dsh/dsh-agent-persona/state.json
```

## UI Walkthrough

### Entry Points

| Surface | Location | Purpose |
|---|---|---|
| **Settings Page** | Settings → Agent 人设 | Full management: create, edit, drag-reorder, duplicate, delete, Markdown preview, AI rewrite, import/export, and version history |
| **Conversation Tab** | Top **人设** tab in any session | Inspect matched persona, rules, and actual recorded system prompt, manage inline, and view read-only session logs |
| **Sidebar Card** | `dsh-better-sidebar` right panel | Dock the same persona & prompt view in the right sidebar (switch appears automatically when installed) |
| **Plugin Detail** | Plugins → `dsh-agent-persona` | Icon, version, and all 6 preference switches (also the recovery path if the Settings sidebar entry is hidden) |

![Creating a persona and adding targets](docs/images/settings-list.gif)

![Expanding and editing a persona](docs/images/settings-editor.gif)

![Version history diff and restore](docs/images/versions.gif)

![Conversation tab: persona, prompt, and manage](docs/images/view-persona.gif)

<details>
<summary>More screenshots: plugin detail configuration, icon header, and sidebar card</summary>

![Plugin detail configuration switches](docs/images/plugin-detail-config.gif)

![Plugin detail header with icon and version](docs/images/plugin-detail-icon.png)

![Agent Persona card inside dsh-better-sidebar](docs/images/sidebar-card.png)

</details>

## Configuration & Safety

### Six Preference Switches

Preferences are stored in the `prefs` object inside `personas.json` and stay synchronized across Settings and Plugins detail pages:

| Switch | Default | Behavior | Takes Effect |
|---|---|---|---|
| Show in Settings sidebar | On | Controls Settings navigation entry; recoverable from Plugins detail page | Immediately |
| Show session **人设** tab | On | Registers or unregisters the conversation top tab | Immediately |
| Register in `dsh-better-sidebar` | On | Controls right sidebar card; hidden when that plugin is absent | Immediately |
| Autosave edits | Off | Saves editor changes ~1 second after typing pauses (skipped while editing scope rows) | Immediately |
| Keep version history | Off | Records chained diffs on body saves; existing history remains readable when turned off | Immediately |
| Protect persona files from model edits | On | Enables `tools.guard` to block model write/delete calls targeting persona files | Next tool call |

### Storage and Options

By default all profiles share `$DSH_HOME/dsh-agent-persona/` (`personas.json`, `personas.history.json`, and `state.json`). Override per profile in `cordis.patch.yml`:

```yaml
- id: agent-persona
  config:
    storePath: /Users/you/.dsh/profiles/<profile>/personas.json
    tuneProvider: ""
    tuneModel: ""
```

### Guardrails and Compatibility

- Unreadable existing store files are preserved and backed up to `personas.json.bak-<timestamp>` before the first save; if backup fails, the write aborts.
- `tools.guard` inspects argument paths, shell write commands/redirection targets, and `apply_patch` targets covering `personas.json`, `personas.history.json`, and backup/temp copies while allowing read-only tools. It is an application-level behavioral guard; use OS-level immutability (such as `chflags uchg`) or sandboxing for hard security boundaries, and never store secrets in persona bodies.

| DSH Version | Status |
|---|---|
| `0.2.0-rc.2` | Earliest supported release |
| `0.2.1-rc.2` / `0.2.2-rc.1` | Verified on 0.2.x |
| `0.3.0-rc.2` | Verified (React 19 client, session-scoped assembly, complete-prompt bridge) |
| `0.4.0-rc.1` | Current release target verified (multi-directory workspaces, `Volatile` config, `ctx.llm` models, `remote:` service keys) |

## Companion Plugin

<p align="center">
  <img src="docs/images/showcase/ecosystem.png" alt="DeepSeek Harness plugin pairing: dsh-agent-persona and dsh-skill-mcp-manager" width="100%" />
</p>

Both plugins are built to complement each other cleanly inside DeepSeek Harness:

| What You Need | Recommended Plugin | What It Manages |
|---|---|---|
| Control AI identity, tone, and per-workspace rules | **[dsh-agent-persona](https://github.com/Awoodwhale/dsh-agent-persona)** (this project) | Scoped system prompt personas with version history and AI tuning |
| Control local Skill directories and MCP servers | **[dsh-skill-mcp-manager](https://github.com/Awoodwhale/dsh-skill-mcp-manager)** | 15 local agent skill directories and MCP servers across global, project, and session scopes plus per-turn composer switches |

Install both into the same profile for a complete workspace setup:

```bash
dsh plugin --profile web add dsh-agent-persona@0.4.0
dsh plugin --profile web add @awoodwhale/dsh-skill-mcp-manager@0.3.0
```

## Development

```bash
npm install
npm run build        # generate:remote -> tsc -> esbuild (writes lib/)
npm run typecheck    # runs both TypeScript configs
npm test             # host tests + client source audits + generated artifact check
```

See [docs/architecture.md](./docs/architecture.md) and [docs/development.md](./docs/development.md) for contributor details.

## License

Licensed under [Apache License 2.0](./LICENSE).
