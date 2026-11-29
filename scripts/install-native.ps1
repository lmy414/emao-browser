param(
  [string]$Python = '',
  [string]$Firefox = ''
)
$ErrorActionPreference = 'Stop'
$browserRoot = Split-Path -Parent $PSScriptRoot
$browserNode = (Get-Command node.exe -ErrorAction Stop).Source
$utf8 = [System.Text.UTF8Encoding]::new($false)
$nativeDirectory = Join-Path $browserRoot '.state\native'
New-Item -ItemType Directory -Path $nativeDirectory -Force | Out-Null

$runtimePath = Join-Path $browserRoot '.state\runtime.json'
$existingRuntime = @{}
if (Test-Path -LiteralPath $runtimePath) {
  try {
    $parsed = Get-Content -LiteralPath $runtimePath -Raw | ConvertFrom-Json
    if ($parsed.python) { $existingRuntime.python = [string]$parsed.python }
    if ($parsed.firefox) { $existingRuntime.firefox = [string]$parsed.firefox }
  } catch { }
}

function Resolve-Candidate([string[]]$Candidates) {
  foreach ($candidate in $Candidates) {
    if ($candidate -and (Test-Path -LiteralPath $candidate -PathType Leaf)) {
      return (Resolve-Path -LiteralPath $candidate).Path
    }
  }
  return ''
}

$resolvedPython = Resolve-Candidate @(
  $Python,
  $env:EMAO_BROWSER_PYTHON,
  $existingRuntime.python,
  (Get-Command python.exe -ErrorAction SilentlyContinue).Source
)

$firefoxCandidates = @(
  $Firefox,
  $env:EMAO_BROWSER_FIREFOX,
  $existingRuntime.firefox
)
if ($env:ProgramFiles) {
  $firefoxCandidates += (Join-Path $env:ProgramFiles 'Firefox Developer Edition\firefox.exe')
  $firefoxCandidates += (Join-Path $env:ProgramFiles 'Mozilla Firefox\firefox.exe')
}
if (${env:ProgramFiles(x86)}) {
  $firefoxCandidates += (Join-Path ${env:ProgramFiles(x86)} 'Mozilla Firefox\firefox.exe')
}
if ($env:LOCALAPPDATA) {
  $firefoxCandidates += (Join-Path $env:LOCALAPPDATA 'Firefox Developer Edition\firefox.exe')
  $firefoxCandidates += (Join-Path $env:LOCALAPPDATA 'Mozilla Firefox\firefox.exe')
}
$firefoxCmd = Get-Command firefox.exe -ErrorAction SilentlyContinue
if ($firefoxCmd) { $firefoxCandidates += $firefoxCmd.Source }
$resolvedFirefox = Resolve-Candidate $firefoxCandidates

$extensionManifest = Get-Content -LiteralPath (Join-Path $browserRoot 'adapters\chromium\extension\manifest.json') -Raw | ConvertFrom-Json
$publicBytes = [Convert]::FromBase64String($extensionManifest.key)
$digest = [System.Security.Cryptography.SHA256]::Create().ComputeHash($publicBytes)
$extensionId = -join ($digest[0..15] | ForEach-Object { [char](97 + ($_ -shr 4)); [char](97 + ($_ -band 15)) })
$hostName = 'com.emaostudio.browser'
$launcherPath = Join-Path $nativeDirectory 'emao-browser-host.cmd'
[IO.File]::WriteAllText($launcherPath, ('@echo off' + "`r`n" + '"' + $browserNode + '" "' + (Join-Path $browserRoot 'bin\native-host.mjs') + '"' + "`r`n"), $utf8)
$manifestPath = Join-Path $nativeDirectory "$hostName.json"
$nativeManifest = @{name=$hostName;description='Emao Browser native connection';path=$launcherPath;type='stdio';allowed_origins=@("chrome-extension://$extensionId/")}
[IO.File]::WriteAllText($manifestPath, ($nativeManifest | ConvertTo-Json -Depth 4), $utf8)
$firefoxManifestPath = Join-Path $nativeDirectory "$hostName.firefox.json"
$firefoxManifest = @{name=$hostName;description='Emao Browser native connection';path=$launcherPath;type='stdio';allowed_extensions=@('browser@emaostudio.dev')}
[IO.File]::WriteAllText($firefoxManifestPath, ($firefoxManifest | ConvertTo-Json -Depth 4), $utf8)
$browserUserSid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$vendors = @('Google\Chrome','Microsoft\Edge','Chromium','Mozilla')
foreach ($vendor in $vendors) {
  $vendorManifest = if ($vendor -eq 'Mozilla') { $firefoxManifestPath } else { $manifestPath }
  $arguments = @{hDefKey=[uint32]2147483651;sSubKeyName="$browserUserSid\Software\$vendor\NativeMessagingHosts\$hostName"}
  $created = Invoke-CimMethod -Namespace root/default -ClassName StdRegProv -MethodName CreateKey -Arguments $arguments
  $written = Invoke-CimMethod -Namespace root/default -ClassName StdRegProv -MethodName SetStringValue -Arguments (@{sValueName='';sValue=$vendorManifest} + $arguments)
  $verified = Invoke-CimMethod -Namespace root/default -ClassName StdRegProv -MethodName GetStringValue -Arguments $arguments
  if ($created.ReturnValue -ne 0 -or $written.ReturnValue -ne 0 -or $verified.sValue -ne $vendorManifest) { throw "Native registration failed for $vendor" }
}

$runtimeConfig = [ordered]@{ node = $browserNode }
if ($resolvedPython) { $runtimeConfig.python = $resolvedPython }
if ($resolvedFirefox) { $runtimeConfig.firefox = $resolvedFirefox }
[IO.File]::WriteAllText($runtimePath, ($runtimeConfig | ConvertTo-Json), $utf8)

Write-Host "Emao Browser native connections registered. Chromium extension ID: $extensionId"
if ($resolvedFirefox) { Write-Host "Firefox runtime: $resolvedFirefox" }
if ($resolvedPython) { Write-Host "Python runtime: $resolvedPython" }
