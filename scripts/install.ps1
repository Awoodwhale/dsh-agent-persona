# Install dsh-agent-persona into a DSH profile (Windows).
#
#   pwsh -File scripts/install.ps1                    # latest stable package
#   pwsh -File scripts/install.ps1 -Profile my-profile
#   pwsh -File scripts/install.ps1 -Profile web -Target .
#   pwsh -File scripts/install.ps1 -Profile web -Target 'dsh-agent-persona@<version>'
param(
  [string]$Profile = "web",
  [string]$Target  = "dsh-agent-persona@latest"
)

$ErrorActionPreference = "Stop"

$PluginDir = Split-Path -Parent (Split-Path -Parent $PSCommandPath)

if (-not (Get-Command dsh -ErrorAction SilentlyContinue)) {
  Write-Error "dsh not found on PATH — install DeepSeek Harness first."
}

# Resolve the moving npm tag before DSH hands the spec to pnpm. Some DSH versions reuse
# profile metadata for a tag, so passing the resolved version keeps `latest` genuinely current.
if ($Target -eq "dsh-agent-persona@latest") {
  if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    Write-Error "npm not found on PATH — npm is required to resolve dsh-agent-persona@latest."
  }
  $Registry = (& npm config get registry 2>$null | Out-String).Trim()
  if ([string]::IsNullOrWhiteSpace($Registry) -or $Registry -eq "undefined") {
    $Registry = "https://registry.npmjs.org/"
  }
  $LatestVersion = (& npm view dsh-agent-persona@latest version --registry $Registry --prefer-online 2>$null | Out-String).Trim()
  if ($LatestVersion -notmatch '^[0-9]+\.[0-9]+\.[0-9]+([-.+][0-9A-Za-z.-]+)?$') {
    Write-Error "could not resolve dsh-agent-persona@latest from $Registry."
  }
  $Target = "dsh-agent-persona@$LatestVersion"
}

if ($Target -eq "." -or $Target -eq $PluginDir) {
  $Target = $PluginDir
}

# A path target is checked before it reaches the CLI: `dsh plugin add <path>` writes a link: dependency for
# whatever it is given, including a path that does not exist, so a typo becomes a broken profile entry.
if ($Target -match '^([A-Za-z]:[\\/]|\.{1,2}[\\/]|/)') {
  if (-not (Test-Path $Target -PathType Container)) {
    Write-Error "no such directory: $Target"
  }
  if (-not (Test-Path (Join-Path $Target "package.json"))) {
    Write-Error "$Target is not a plugin package (no package.json)."
  }
}

# Installing a checkout means installing its built half, which npm builds on install.
# A checkout that has never run `npm install` has no lib/, and the host would fail to load it.
if ($Target -eq $PluginDir) {
  $manifest = Join-Path $PluginDir "lib/index.js"
  $client   = Join-Path $PluginDir "lib/client.js"
  if (-not (Test-Path $manifest) -or -not (Test-Path $client)) {
    Write-Error "lib/ is missing — run 'npm install' in $PluginDir first (its prepare step builds both halves)."
  }
}

Write-Host "==> dsh plugin --profile $Profile add $Target"
& dsh plugin --profile $Profile add $Target
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$Home2 = if ($env:DSH_HOME) { $env:DSH_HOME } else { Join-Path $env:USERPROFILE ".dsh" }
$State = Join-Path $Home2 "dsh-agent-persona/state.json"

Write-Host @"

Installed "$Target" into profile "$Profile".

dsh.profile.bundles is read at STARTUP, so restart the host now:

    dsh web                                  # if you started the host by hand
    # if a service runs it, restart that service instead; on Linux hosts that
    # use systemd the unit is often named like dsh-web-<user>

Then check it loaded:

    Get-Content "$State"
    # 设置 -> Agent 人设        完整管理页（可在插件页的「界面与功能」里隐藏这个入口）
    # 对话页顶部「人设」        当前会话的人设 / 实际发送的提示词
    # 插件 -> dsh-agent-persona 图标、README 和「界面与功能」开关；设置入口被隐藏后从这里回去
    # dsh-better-sidebar 右侧  「Agent 人设」卡片（装了那个插件才有）

The switches on the plugin page and in Settings write the same prefs, so either place works.

Personas live in one file, shared by every profile unless you override config.storePath:

    $(Join-Path $Home2 "dsh-agent-persona/personas.json")

Later, from the same profile:

    & (Join-Path $PluginDir "scripts/install.ps1") -Profile $Profile    # upgrade (resolves latest, then pins it)
    dsh plugin --profile $Profile remove dsh-agent-persona    # uninstall (the persona file stays)
"@
