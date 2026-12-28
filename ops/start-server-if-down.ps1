# 로그인하면 홈 서버를 지켜본다: 꺼져 있으면 숨김 창으로 켜고, 1분마다 확인해 죽으면 다시 켠다
# (사용자 요청 2026-12-13 "컴퓨터 켜지면 서버 자동 시작", 2026-12-28 "자동 시작이 잘 안된다")
# - 작업 스케줄러 'TripPocket Server'는 Windows 빠른 시작으로 켜진 날에는 실행되지 않는다
# - 관리자 권한 없이 HKCU\...\Run 에 등록한다 (ops\README.md)
# - 이 파일은 UTF-8 BOM으로 저장해야 한다: BOM이 없으면 Windows PowerShell이 한글 주석을 잘못 읽어 다음 줄이 사라진다
param(
  # 한 번만 켜고 끝낸다 (restart-server.ps1이 부를 때)
  [switch]$Once
)
$ErrorActionPreference = 'SilentlyContinue'
$port = 8787
$server = (Resolve-Path (Join-Path $PSScriptRoot '..\apps\server')).Path
$logDir = Join-Path $env:LOCALAPPDATA 'TripPocket'
New-Item -ItemType Directory -Force $logDir | Out-Null

function Write-Log($text) {
  $file = Join-Path $logDir 'watch.log'
  if ((Get-Item $file).Length -gt 200KB) { Move-Item $file "$file.old" -Force }
  Add-Content $file "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $text" -Encoding UTF8
}

# 실제로 접속해 본다 (Get-NetTCPConnection은 이 PC에서 빈 값을 줄 때가 있었다)
function Test-Server {
  $c = New-Object Net.Sockets.TcpClient
  try { return $c.ConnectAsync('127.0.0.1', $port).Wait(3000) -and $c.Connected }
  catch { return $false }
  finally { $c.Dispose() }
}

function Start-Server {
  # 포트를 못 연 채 남은 "이 앱" 서버만 정리한다. 다른 프로젝트도 dist\index.js를 쓰므로 실행 줄 모양을 정확히 본다
  Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
    Where-Object { $_.CommandLine -match '--env-file=\.env"?\s+"?dist\\index\.js' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
  # 지난번에 죽은 이유가 남도록 오류 기록을 한 벌 보관
  $err = Join-Path $logDir 'server-err.log'
  if ((Get-Item $err).Length -gt 0) { Copy-Item $err "$err.old" -Force }
  Start-Process -FilePath 'C:\Program Files\nodejs\node.exe' `
    -ArgumentList '--env-file=.env', 'dist\index.js' `
    -WorkingDirectory $server -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logDir 'server-out.log') `
    -RedirectStandardError $err
  for ($i = 0; $i -lt 20 -and -not (Test-Server); $i++) { Start-Sleep -Seconds 1 }
  Write-Log $(if (Test-Server) { 'started' } else { "start failed: $((Get-Content $err -Tail 3) -join ' | ')" })
}

if ($Once) {
  if (-not (Test-Server)) { Start-Server }
  exit 0
}

# 지켜보는 창은 하나만
$first = $false
$mutex = New-Object Threading.Mutex($true, 'Local\TripPocketServerWatch', [ref]$first)
if (-not $first) { exit 0 }

# 작업 스케줄러가 먼저 켤 시간을 준다
for ($i = 0; $i -lt 15 -and -not (Test-Server); $i++) { Start-Sleep -Seconds 2 }
Write-Log "watch begin, server up: $(Test-Server)"
while ($true) {
  if (-not (Test-Server)) {
    # 일부러 다시 켜는 중(배포)일 수 있어 20초 뒤에도 꺼져 있을 때만 켠다
    Start-Sleep -Seconds 20
    if (-not (Test-Server)) {
      Write-Log 'server down'
      Start-Server
    }
  }
  Start-Sleep -Seconds 60
}
