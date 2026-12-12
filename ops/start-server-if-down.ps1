# 로그인할 때 홈 서버가 꺼져 있으면 숨김 창으로 켠다 (사용자 요청 2026-12-13 "컴퓨터 켜지면 서버 자동 시작")
# 작업 스케줄러 'TripPocket Server'(S4U)가 2026-12-12부터 node는 띄우지만 8787을 열지 못해서 둔 대비책.
# 관리자 권한 없이 HKCU\...\Run 에 등록한다 (ops\README.md). 이미 돌고 있으면 아무것도 안 한다
$ErrorActionPreference = 'SilentlyContinue'
$port = 8787
$server = Join-Path $PSScriptRoot '..\apps\server' | Resolve-Path
$logDir = Join-Path $env:LOCALAPPDATA 'TripPocket'
New-Item -ItemType Directory -Force $logDir | Out-Null

function Listening {
  [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

# 작업 스케줄러가 먼저 켤 시간을 준다
for ($i = 0; $i -lt 30 -and -not (Listening); $i++) { Start-Sleep -Seconds 2 }
if (Listening) { exit 0 }

# 포트를 못 연 채 남아 있는 서버 프로세스는 정리한다
Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  Where-Object { $_.CommandLine -like '*dist*index.js*' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force }

Start-Process -FilePath 'C:\Program Files\nodejs\node.exe' `
  -ArgumentList '--env-file=.env', 'dist\index.js' `
  -WorkingDirectory $server -WindowStyle Hidden `
  -RedirectStandardOutput (Join-Path $logDir 'server-out.log') `
  -RedirectStandardError (Join-Path $logDir 'server-err.log')
