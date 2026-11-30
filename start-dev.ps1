# Starts the normal local environment against sistema007.
# The API is made available before Vite so the login form never targets a
# backend that is still compiling on its first request.
function Get-ListeningPort([int]$Port) {
  $portPattern = [regex]::Escape(":$Port")
  return netstat -ano |
    Where-Object { $_ -match "^\s*TCP\s+\S+$portPattern\s+\S+\s+LISTENING\s+\d+\s*$" } |
    Select-Object -First 1
}

$backendPort = 3000
$frontendPort = 5173
$root = $PSScriptRoot

$backendEnv = Join-Path $root 'backend\.env'
$databaseLine = Get-Content $backendEnv | Where-Object { $_ -match '^DATABASE_URL=' } | Select-Object -First 1
$databaseUrl = if ($databaseLine) {
  $databaseLine.Substring('DATABASE_URL='.Length).Trim().Trim('"').Trim("'")
} else {
  ''
}
if (-not $databaseUrl -or $databaseUrl -notmatch '/sistema007(?:\?|$)' -or $databaseUrl -match 'sistema007_funcional_pruebas') {
  throw 'La configuración normal debe apuntar exclusivamente a sistema007.'
}

foreach ($port in @($backendPort, $frontendPort)) {
  $listener = Get-ListeningPort $port
  if ($listener) {
    Write-Error "No se inició Sistema 007: el puerto $port está en uso. Cierra la instancia actual y vuelve a ejecutar npm run dev."
    exit 1
  }
}

# Do not inherit a test connection from a parent shell. Nest loads backend/.env.
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
Remove-Item Env:DATABASE_NAME -ErrorAction SilentlyContinue
$env:INVENTORY_DOCUMENTS_ENABLED = 'true'
$env:INVENTORY_DOCUMENT_ROOT = Join-Path $root 'backend\private-inventory-documents'
$env:VITE_INVENTORY_DOCUMENTS_ENABLED = 'true'

Write-Host 'Sistema 007: iniciando ENTORNO NORMAL.'
Write-Host 'Base: sistema007 | Backend: http://localhost:3000 | Frontend: http://localhost:5173'
Write-Host 'Documentos de inventario: habilitados con almacenamiento privado local.'

$backend = Start-Process -FilePath 'npm.cmd' -ArgumentList @('run', 'start:dev') -WorkingDirectory (Join-Path $root 'backend') -PassThru -NoNewWindow

try {
  $deadline = (Get-Date).AddSeconds(75)
  do {
    Start-Sleep -Milliseconds 500
    $backend.Refresh()
    $backendListening = Get-ListeningPort $backendPort
  } while (!$backend.HasExited -and !$backendListening -and (Get-Date) -lt $deadline)

  if ($backend.HasExited -or !$backendListening) {
    throw 'El backend no quedó disponible en el puerto 3000. Revisa el mensaje anterior antes de continuar.'
  }

  Write-Host 'Backend disponible. Iniciando frontend...'
  Push-Location (Join-Path $root 'fronted')
  try {
    & npm.cmd run dev -- --host localhost --port 5173 --strictPort
    $frontendExitCode = $LASTEXITCODE
  } finally {
    Pop-Location
  }

  if ($frontendExitCode -ne 0) {
    Write-Error "El frontend finalizó con código $frontendExitCode."
  }
} finally {
  if ($backend -and !$backend.HasExited) {
    # This PID belongs to this launcher. Do not affect unrelated processes.
    & taskkill.exe /PID $backend.Id /T /F *> $null
  }
}
