# Ключ подписи приложения для Android: создаётся один раз ВНЕ репозитория.
# Запуск:  powershell -ExecutionPolicy Bypass -File tools\android-key.ps1
# Пароль спрашивает сама программа keytool, он нигде не сохраняется. Запишите его и сделайте копию файла ключа:
# без них нельзя выпускать обновления приложения.
param([string]$Dir = (Join-Path $HOME 'toppro-android'))
$ErrorActionPreference = 'Stop'

$keytool = (Get-Command keytool -ErrorAction SilentlyContinue).Source
if (-not $keytool -and $env:JAVA_HOME) { $keytool = Join-Path $env:JAVA_HOME 'bin\keytool.exe' }
if (-not $keytool -or -not (Test-Path $keytool)) { throw 'Не найден keytool: установите Java (JDK 17 или новее).' }

$key = Join-Path $Dir 'toppro.keystore'
New-Item -ItemType Directory -Force $Dir | Out-Null
if (Test-Path $key) {
  Write-Host "Ключ уже есть: $key (не пересоздаю)."
} else {
  Write-Host 'Придумайте пароль (не короче 6 символов). На вопросы об имени и организации можно отвечать как угодно, в конце подтвердите: yes (да).'
  & $keytool -genkeypair -v -keystore $key -storetype PKCS12 -alias toppro -keyalg RSA -keysize 2048 -validity 10000
  if ($LASTEXITCODE -ne 0) { throw 'Ключ не создан.' }
}

Write-Host "`nВведите пароль ещё раз, чтобы прочитать отпечаток ключа:"
$info = & $keytool -list -v -keystore $key -alias toppro
$sha = ($info | Select-String -Pattern 'SHA256:\s*([0-9A-F:]{95})' | Select-Object -First 1).Matches.Groups[1].Value
if (-not $sha) { throw 'Не удалось прочитать отпечаток SHA-256 (проверьте пароль).' }

# assetlinks.json подтверждает сайту, что приложение ваше: без него сверху будет адресная строка
$root = Split-Path $PSScriptRoot -Parent
$well = Join-Path $root '.well-known'
New-Item -ItemType Directory -Force $well | Out-Null
$json = @"
[{
  "relation": ["delegate_permission/common.handle_all_urls"],
  "target": { "namespace": "android_app", "package_name": "uz.toppro.calculator", "sha256_cert_fingerprints": ["$sha"] }
}]
"@
[IO.File]::WriteAllText((Join-Path $well 'assetlinks.json'), $json + "`n", (New-Object Text.UTF8Encoding($false)))

[Convert]::ToBase64String([IO.File]::ReadAllBytes($key)) | Set-Clipboard
Write-Host "`nГотово."
Write-Host "1. Файл .well-known\assetlinks.json записан: сделайте коммит и опубликуйте сайт."
Write-Host "2. Ключ в виде текста скопирован в буфер обмена. На GitHub (Settings → Secrets and variables → Actions) создайте секреты:"
Write-Host "     ANDROID_KEYSTORE_BASE64   — вставьте из буфера"
Write-Host "     ANDROID_KEYSTORE_PASSWORD — ваш пароль"
Write-Host "3. Сохраните копию файла $key и пароль в надёжном месте. Не присылайте их никому, в том числе в чат."
