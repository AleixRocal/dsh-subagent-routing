$target = 'C:\Users\Aleix\Documents\pluguins_dsh\dsh-subagent-routing'
$path = 'C:\Users\Aleix\.dsh\profiles\verify3\node_modules\dsh-subagent-routing'
if (-not (Test-Path $path)) { New-Item -ItemType Junction -Path $path -Target $target | Out-Null }
Test-Path (Join-Path $path 'lib\client.js')
