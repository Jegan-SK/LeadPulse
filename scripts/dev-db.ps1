param(
  [ValidateSet("init", "start", "stop", "status")]
  [string]$Action = "status"
)

$PgBin = "C:\Program Files\PostgreSQL\19\bin"
$DataDir = Join-Path $PSScriptRoot "..\.pgdata" | Resolve-Path -ErrorAction SilentlyContinue
if (-not $DataDir) {
  $DataDir = Join-Path (Split-Path $PSScriptRoot -Parent) ".pgdata"
}
$LogFile = Join-Path $DataDir "postgres.log"
$Port = 5433

if (-not (Test-Path $PgBin)) {
  Write-Error "PostgreSQL 19 binaries not found at $PgBin"
  exit 1
}

switch ($Action) {
  "init" {
    if (-not (Test-Path $DataDir)) {
      & "$PgBin\initdb.exe" -D $DataDir -U postgres -A trust -E UTF8 --locale=C
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    } else {
      Write-Host "Cluster already initialized at $DataDir"
    }
  }
  "start" {
    if (-not (Test-Path $DataDir)) {
      & "$PgBin\initdb.exe" -D $DataDir -U postgres -A trust -E UTF8 --locale=C
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
    $ready = & "$PgBin\pg_isready.exe" -h 127.0.0.1 -p $Port 2>$null
    if ($LASTEXITCODE -ne 0) {
      & "$PgBin\pg_ctl.exe" -D $DataDir -l $LogFile -o "-p $Port" start
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    } else {
      Write-Host "Local dev PostgreSQL is already running on port $Port"
    }
    $devExists = (& "$PgBin\psql.exe" -h 127.0.0.1 -p $Port -U postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'leadpulse_dev'")
    if ($devExists -ne "1") { & "$PgBin\createdb.exe" -h 127.0.0.1 -p $Port -U postgres leadpulse_dev }
    $testExists = (& "$PgBin\psql.exe" -h 127.0.0.1 -p $Port -U postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'leadpulse_test'")
    if ($testExists -ne "1") { & "$PgBin\createdb.exe" -h 127.0.0.1 -p $Port -U postgres leadpulse_test }
    Write-Host "PostgreSQL dev cluster ready on 127.0.0.1:$Port (leadpulse_dev, leadpulse_test)"
  }
  "stop" {
    if (Test-Path $DataDir) {
      & "$PgBin\pg_ctl.exe" -D $DataDir stop -m fast
    }
  }
  "status" {
    & "$PgBin\pg_isready.exe" -h 127.0.0.1 -p $Port
  }
}
