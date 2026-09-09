# =============================================================
# TaiJi website static check (dependency-free, PowerShell 5.1+)
# Usage:  powershell -ExecutionPolicy Bypass -File tests\check-site.ps1
# Rules:  FAIL = blocking (broken links / missing page essentials / data mismatch)
#         WARN = placeholder items (APK, ICP number, etc.), non-blocking
# NOTE:   This file is ASCII-only on purpose. Chinese words used by the
#         placeholder scan are built from Unicode code points below, so the
#         script parses correctly regardless of file encoding (no BOM needed).
# =============================================================

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot   # website directory

$script:Pass = 0
$script:Warn = 0
$script:Fail = 0

function Write-Pass($msg) { $script:Pass++; Write-Host "  [PASS] $msg" -ForegroundColor Green }
function Write-WarnItem($msg) { $script:Warn++; Write-Host "  [WARN] $msg" -ForegroundColor Yellow }
function Write-Fail($msg) { $script:Fail++; Write-Host "  [FAIL] $msg" -ForegroundColor Red }

Write-Host "TaiJi website static check"
Write-Host "Root: $Root"
Write-Host ""

# Chinese placeholder words (zhan-wei / dai-bu-chong / dai-ti-huan / dai-tian-xie / ni-de-bao-ming / ni-de-AppID)
$c = {
  param($codes)
  ($codes | ForEach-Object { [char]$_ }) -join ''
}
$wZhanWei    = & $c @(0x5360, 0x4F4D)
$wDaiBuChong = & $c @(0x5F85, 0x8865, 0x5145)
$wDaiTiHuan  = & $c @(0x5F85, 0x66FF, 0x6362)
$wDaiTianXie = & $c @(0x5F85, 0x586B, 0x5199)
$wNiDeBaoMing= & $c @(0x4F60, 0x7684, 0x5305, 0x540D)
$wNiDeAppID  = (& $c @(0x4F60, 0x7684)) + 'AppID'
$placeholderPattern = "$wZhanWei|TODO|$wDaiBuChong|$wDaiTiHuan|$wDaiTianXie|$wNiDeBaoMing|$wNiDeAppID"

# ---------- 1. Required files ----------
Write-Host "== 1. Required files =="
$expected = @(
  'index.html', 'download.html',
  'css\style.css', 'assets\favicon.svg', 'release\version.json'
)
foreach ($f in $expected) {
  $p = Join-Path $Root $f
  if (Test-Path $p) { Write-Pass $f } else { Write-Fail "Missing file: $f" }
}
Write-Host ""

# ---------- 2. Page essentials ----------
Write-Host "== 2. Page essentials =="
$htmlFiles = Get-ChildItem -Path $Root -Filter *.html | Select-Object -ExpandProperty FullName
$contents = @{}
foreach ($file in $htmlFiles) {
  $name = [System.IO.Path]::GetFileName($file)
  $html = Get-Content -Path $file -Raw -Encoding UTF8
  $contents[$name] = $html

  if ($html -match 'lang="zh-CN"') { Write-Pass "$name lang=zh-CN" } else { Write-Fail "$name missing lang=zh-CN" }
  if ($html -match '<title>[^<]+</title>') { Write-Pass "$name title" } else { Write-Fail "$name missing <title>" }
  if ($html -match 'name="viewport"') { Write-Pass "$name viewport" } else { Write-Fail "$name missing viewport meta" }
  if ($html -match 'name="description"') { Write-Pass "$name description" } else { Write-Fail "$name missing description meta" }
}
Write-Host ""

# ---------- 3. Internal links and assets ----------
Write-Host "== 3. Internal links and assets =="
foreach ($name in $contents.Keys) {
  $html = $contents[$name]
  $ms = [regex]::Matches($html, '(?:href|src)="([^"]+)"')
  foreach ($m in $ms) {
    $url = $m.Groups[1].Value
    if ($url -match '^(https?:|mailto:|tel:|data:|javascript:)') { continue }

    if ($url.StartsWith('#')) {
      $anchor = $url.Substring(1)
      if ($anchor -and $html -match ('id\s*=\s*"' + [regex]::Escape($anchor) + '"')) {
        Write-Pass "$name same-page anchor #$anchor"
      } else {
        Write-Fail "$name same-page anchor not found: #$anchor"
      }
      continue
    }

    $parts = $url -split '#'
    $clean = $parts[0]
    $anchorPart = $null
    if ($parts.Count -gt 1 -and $parts[1] -ne '') { $anchorPart = $parts[1] }
    if ($clean -eq '') { continue }

    $decoded = [System.Uri]::UnescapeDataString($clean)
    $target = Join-Path $Root $decoded
    $ext = [System.IO.Path]::GetExtension($decoded).ToLower()

    if (Test-Path $target) {
      Write-Pass "$name -> $url"
      if ($anchorPart) {
        $targetHtml = Get-Content -Path $target -Raw -Encoding UTF8
        if ($targetHtml -match ('id\s*=\s*"' + [regex]::Escape($anchorPart) + '"')) {
          Write-Pass "$name -> $url anchor #$anchorPart"
        } else {
          Write-Fail "$name cross-page anchor not found: $url (id=$anchorPart)"
        }
      }
    } elseif ($ext -eq '.apk') {
      Write-WarnItem "$name -> $url (APK not placed in release/ yet, replace before release)"
    } else {
      Write-Fail "$name link target not found: $url"
    }
  }
}
Write-Host ""

# ---------- 4. version.json consistency ----------
Write-Host "== 4. version.json consistency =="
$vjPath = Join-Path $Root 'release\version.json'
if (Test-Path $vjPath) {
  try {
    $vj = Get-Content -Path $vjPath -Raw -Encoding UTF8 | ConvertFrom-Json
    Write-Pass "version.json parses OK"

    if ($vj.versionCode) { Write-Pass "versionCode = $($vj.versionCode)" } else { Write-Fail "missing versionCode" }
    if ($vj.version) { Write-Pass "version = $($vj.version)" } else { Write-Fail "missing version" }
    if ($vj.features -and @($vj.features).Count -gt 0) {
      Write-Pass "features x$(@($vj.features).Count)"
    } else { Write-WarnItem "features is empty" }

    # changelog consistency: version number and versionCode must appear in the index.html changelog section
    $cl = $contents['index.html']
    if ($vj.version) {
      $verNum = ($vj.version -replace '^.*?([0-9]+\.[0-9]+\.[0-9]+).*$', '$1')
      if ($cl -and $verNum -and $cl -match [regex]::Escape($verNum)) {
        Write-Pass "index.html changelog contains version $verNum"
      } else {
        Write-Fail "index.html changelog does not contain version $verNum (sync the changelog)"
      }
    }
    if ($vj.versionCode) {
      if ($cl -and $cl -match ('versionCode\s*' + [regex]::Escape([string]$vj.versionCode))) {
        Write-Pass "index.html changelog contains versionCode $($vj.versionCode)"
      } else {
        Write-Fail "index.html changelog does not contain versionCode $($vj.versionCode) (sync the changelog)"
      }
    }

    # apkUrl target file
    if ($vj.apkUrl) {
      $apkPath = Join-Path $Root ([System.Uri]::UnescapeDataString($vj.apkUrl))
      if (Test-Path $apkPath) {
        Write-Pass "apkUrl exists: $($vj.apkUrl)"
      } else {
        Write-WarnItem "apkUrl target APK not placed yet: $($vj.apkUrl) (replace before release)"
      }
    } else {
      Write-Fail "version.json missing apkUrl (download page depends on it)"
    }
  } catch {
    Write-Fail "version.json parse error: $($_.Exception.Message)"
  }
} else {
  Write-Fail "Missing release\version.json"
}
Write-Host ""

# ---------- 5. Placeholder scan (non-blocking, clean before release) ----------
Write-Host "== 5. Placeholder scan =="
$scanFiles = Get-ChildItem -Path $Root -Recurse -Include *.html, *.css, *.json |
  Where-Object { $_.FullName -notmatch [regex]::Escape((Join-Path $Root 'tests')) }
$foundAny = $false
foreach ($f in $scanFiles) {
  $lines = Get-Content -Path $f.FullName -Encoding UTF8
  $ln = 0
  foreach ($line in $lines) {
    $ln++
    if ($line -match $placeholderPattern) {
      $foundAny = $true
      Write-WarnItem ("{0} line {1}: {2}" -f $f.Name, $ln, $line.Trim())
    }
  }
}
if (-not $foundAny) { Write-Pass "no placeholders found" }
Write-Host ""

# ---------- Summary ----------
Write-Host "========== Summary =========="
Write-Host ("Pass: {0}   Warn: {1}   Fail: {2}" -f $script:Pass, $script:Warn, $script:Fail)
if ($script:Fail -gt 0) {
  Write-Host "Blocking problems found. Fix and re-run." -ForegroundColor Red
  exit 1
} elseif ($script:Warn -gt 0) {
  Write-Host "Check passed; placeholder items remain, replace before release." -ForegroundColor Yellow
} else {
  Write-Host "All checks passed." -ForegroundColor Green
}
