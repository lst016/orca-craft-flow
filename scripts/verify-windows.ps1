# Optional local diagnostics, standard user. Never requests a login, opens
# a page, presses a control, or prints UI text, identifiers, file paths or URLs.
[CmdletBinding()]
param([switch]$Flow)
$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT' -or -not [Environment]::Is64BitOperatingSystem) {
    throw 'The Windows x64 preview needs a 64-bit Windows system.'
}
$dir = Join-Path $PSScriptRoot 'dist'
$win = Join-Path $dir 'windows'
$ui = Join-Path $win 'flow-ui.exe'
$media = Join-Path $win 'flow-media.exe'
foreach ($file in @($ui, $media, (Join-Path $dir 'server.cjs'), (Join-Path $dir 'app.html'))) {
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw 'Incomplete package. Extract the entire ZIP.' }
}
function Test-CraftFlowComponent([string]$File, [string]$Label) {
    $output = & $File '--self-test'
    if ($LASTEXITCODE -ne 0 -or ($output | ConvertFrom-Json).ok -ne $true) {
        throw "$Label check failed. Check system components and app permissions."
    }
    Write-Output "$Label OK"
}
function Test-CraftFlowProjectControls([object[]]$Controls, [string]$DocumentTitle) {
    # Date groups add H2s. Match the driver's unique project H1 or a
    # single heading from an older provider with no heading levels.
    $headings = @($controls | Where-Object { $_.heading -or $_.aria -eq 'heading' })
    $titles = @($headings | Where-Object { $_.headingLevel -eq 1 })
    if ($titles.Count -eq 0 -and $headings.Count -eq 1 -and $null -eq $headings[0].headingLevel) {
        $titles = $headings
    }
    $edits = @($Controls | Where-Object { $_.role -eq 'Edit' -or $_.aria -eq 'textbox' })
    $chat = @($edits | Where-Object { $_.name -ceq 'Describe your goal, @ to add media, / for direct prompting' })
    $direct = @($edits | Where-Object { $_.name -cmatch '^Describe the (image|video)$' })
    $links = @($Controls | Where-Object { $_.role -eq 'Hyperlink' -or $_.aria -eq 'link' })
    $chats = @($links | Where-Object { $_.name -ceq 'Chats' })
    $modern = $chats.Count + $chat.Count + $direct.Count -gt 0
    $checks = [ordered]@{
        Heading = $titles.Count
        DateOrOtherHeadings = $headings.Count - $titles.Count
        Prompt = @($edits | Where-Object { $null -ne $_.value }).Count
        Buttons = @($controls | Where-Object { $_.role -eq 'Button' }).Count
    }
    if ($modern) {
        $buttons = @($Controls | Where-Object { $_.role -in 'Button','ComboBox' -or $_.aria -in 'button','combobox' })
        $checks.DocumentTitle = [int]($DocumentTitle -cmatch '^Google Flow - (?=.{1,160}$).*\S.*$')
        $checks.MediaHeading = @($headings | Where-Object { $_.headingLevel -eq 2 -and $_.name -ceq 'All media' }).Count
        $checks.MediaLink = @($links | Where-Object { $_.name -ceq 'All media' }).Count
        $checks.ChatsLink = $chats.Count
        $checks.ChatBox = $chat.Count
        $checks.DirectBox = $direct.Count
        $checks.AgentSettings = @($buttons | Where-Object { $_.name -cmatch '^Agent settings, (Standard|Deep thinking)$' }).Count
        $checks.RemoveCommand = @($buttons | Where-Object { $_.name -ceq 'Remove command' }).Count
        $checks.DirectSettings = @($buttons | Where-Object { $_.name -ceq 'Settings trigger' }).Count
        $checks.Start = @($buttons | Where-Object { $_.name -ceq 'Start generation' }).Count
    }
    foreach ($item in $checks.GetEnumerator()) { Write-Output ("{0} {1}" -f $item.Key,$item.Value) }
    if ($modern) {
        if ($checks.Heading -eq 0 -and $checks.DocumentTitle -eq 1 -and $checks.MediaHeading -eq 1 -and
            $checks.MediaLink -eq 1 -and $checks.ChatsLink -eq 1 -and $checks.Start -eq 1 -and
            $edits.Count -eq 1 -and $chat.Count + $direct.Count -eq 1 -and $checks.AgentSettings -eq $chat.Count -and
            $checks.RemoveCommand -eq $direct.Count -and $checks.DirectSettings -eq $direct.Count -and
            $checks.Prompt -eq $direct.Count) {
            Write-Output 'Chats layout detected. Project visibility does not confirm a direct generation mode or price.'
            return
        }
        throw 'Project controls incomplete. No action was taken.'
    }
    if ($checks.Heading -ne 1 -or ([string]$titles[0].name).Trim() -notmatch '^.{1,160}$' -or $checks.Prompt -ne 1 -or $checks.Buttons -lt 2) {
        throw 'Project controls incomplete. No action was taken.'
    }
}
Test-CraftFlowComponent $ui 'UI Automation'
Test-CraftFlowComponent $media 'Media Foundation'
if (-not $Flow) { return }

$process = New-Object System.Diagnostics.Process
$process.StartInfo.FileName = $ui
$process.StartInfo.Arguments = '--stdio'
$process.StartInfo.UseShellExecute = $false
$process.StartInfo.RedirectStandardInput = $true
$process.StartInfo.RedirectStandardOutput = $true
$process.StartInfo.StandardOutputEncoding = [Text.Encoding]::UTF8
$process.StartInfo.CreateNoWindow = $true
function Read-CraftFlowControls([string]$Command, [string[]]$Fields) {
    $line = $Command
    foreach ($value in $Fields) {
        $line += "`t" + [BitConverter]::ToString([Text.Encoding]::UTF8.GetBytes($value)).Replace('-','')
    }
    $process.StandardInput.WriteLine($line)
    $process.StandardInput.Flush()
    $task = $process.StandardOutput.ReadLineAsync()
    if (-not $task.Wait(15000)) { throw 'UI Automation read timed out.' }
    try { $reply = $task.Result | ConvertFrom-Json } catch { throw 'Invalid component reply.' }
    if (-not $reply -or $reply.error) { throw 'Could not read the selected project. Check Chrome and retry.' }
    return $reply
}
if (-not $process.Start()) { throw 'Cannot start UI Automation.' }
try {
    $result = Read-CraftFlowControls 'windows' @()
    $selected = @($result.windows | Where-Object { $_.front -and -not $_.minimized -and $_.url -match '^https://flow\.google\.com/(u/[0-9]+/)?project/[0-9a-f-]{36}/?$' })
    if ($selected.Count -ne 1) {
        if ($result.incomplete) { throw 'Could not identify a unique Flow document. Keep one unminimized Flow project in front of Chrome and retry the check.' }
        throw 'Select a Flow project in the front Chrome window and try again.'
    }
    $w = $selected[0]
    $page = Read-CraftFlowControls 'snapshot' @($w.pid, $w.window, $w.doc, $w.url)
    Test-CraftFlowProjectControls -Controls @($page.nodes) -DocumentTitle $page.documentTitle
    Write-Output 'Selected project controls visible. Check account and cost separately inside Craft Flow.'
} finally {
    if (-not $process.HasExited) {
        $process.StandardInput.Close()
        if (-not $process.WaitForExit(1500)) { $process.Kill() }
    }
    $process.Dispose()
}
