Get-CimInstance Win32_Process | Where-Object { $_.Name -like '*DeepSeek*' } | ForEach-Object { "{0} :: {1}" -f $_.ProcessId, $_.CommandLine }
