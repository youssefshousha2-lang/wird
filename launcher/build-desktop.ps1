# Builds 100% Self-Contained Single-File WIRD.exe (no external server required!)
# AND produces clean Mobile PWA static deploy bundle (dist-web/ and WIRD-Web-Deploy.zip)
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$LauncherDir = $PSScriptRoot
$ProjectDir  = Split-Path -Parent $LauncherDir
$IconPath    = Join-Path $LauncherDir "wird.ico"
$SourcePath  = Join-Path $LauncherDir "WirdStandalone.cs"
$AssetsZip   = Join-Path $LauncherDir "wird-assets.zip"
$DistDir     = Join-Path $ProjectDir  "dist"
$DistWebDir  = Join-Path $ProjectDir  "dist-web"
$WebZip      = Join-Path $ProjectDir  "WIRD-Web-Deploy.zip"
$ProjectExe  = Join-Path $ProjectDir  "WIRD.exe"
$CscPath     = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"

if (-not (Test-Path $CscPath)) {
    throw "Windows C# compiler not found at $CscPath"
}

# Stop any running WIRD.exe cleanly before rebuilding
Get-Process -Name "WIRD" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 400

# 1. Generate Windows .ico + PWA PNG icons (180, 192, 512)
& (Join-Path $LauncherDir "make-icon.ps1") -OutIcoPath $IconPath

# 2. Build Vite production bundle
$nodeDir = Join-Path $env:LOCALAPPDATA "Programs\nodejs"
if (Test-Path $nodeDir) { $env:PATH = "$nodeDir;$env:PATH" }

Push-Location $ProjectDir
try {
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw "Vite production build failed with exit code $LASTEXITCODE" }
} finally {
    Pop-Location
}

# 3. Assemble clean static Mobile PWA bundle in dist-web/ (with .nojekyll for GitHub Pages)
if (Test-Path $DistWebDir) { Remove-Item $DistWebDir -Recurse -Force }
Copy-Item $DistDir $DistWebDir -Recurse -Force
Set-Content -Path (Join-Path $DistWebDir ".nojekyll") -Value "" -NoNewline -Encoding ASCII

# 4. Pack dist-web into POSIX-compliant ZIP (forward slashes '/' for GitHub/Netlify/embedded resource)
if (Test-Path $AssetsZip) { Remove-Item $AssetsZip -Force }
$zipArchive = [System.IO.Compression.ZipFile]::Open($AssetsZip, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    $rootFull = (Resolve-Path $DistWebDir).Path.TrimEnd('\') + '\'
    Get-ChildItem -Path $DistWebDir -Recurse -File | ForEach-Object {
        $rel = $_.FullName.Substring($rootFull.Length).Replace('\', '/')
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
            $zipArchive,
            $_.FullName,
            $rel,
            [System.IO.Compression.CompressionLevel]::Optimal
        ) | Out-Null
    }
} finally {
    $zipArchive.Dispose()
}
Copy-Item $AssetsZip $WebZip -Force

# 5. Compile 100% self-contained single-file WIRD.exe
Push-Location $LauncherDir
try {
    & $CscPath /nologo /target:winexe /optimize+ "/win32icon:wird.ico" `
        "/resource:wird-assets.zip,wird-assets.zip" `
        /reference:System.Windows.Forms.dll `
        /reference:System.Drawing.dll `
        /reference:System.IO.Compression.dll `
        "/out:$ProjectExe" "WirdStandalone.cs"
} finally {
    Pop-Location
}

if ($LASTEXITCODE -ne 0 -or -not (Test-Path $ProjectExe)) {
    throw "WIRD.exe compilation failed with exit code $LASTEXITCODE"
}

$DesktopExe = Join-Path ([Environment]::GetFolderPath('Desktop')) "WIRD.exe"
Copy-Item -Path $ProjectExe -Destination $DesktopExe -Force

Write-Host "✓ Built standalone WIRD.exe (project + Desktop) & Mobile PWA bundle successfully:" -ForegroundColor Green
Get-Item $ProjectExe, $DesktopExe, $WebZip | Select-Object Name, @{N='SizeMB';E={[math]::Round($_.Length/1MB, 2)}}, FullName
