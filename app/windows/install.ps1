# Installs Spindle for you alone, or updates it. No administrator rights are needed:
#
#   irm https://raw.githubusercontent.com/manishpatil55/spindle/main/app/windows/install.ps1 | iex
#
# To remove it:
#
#   & ([scriptblock]::Create((irm https://raw.githubusercontent.com/manishpatil55/spindle/main/app/windows/install.ps1))) -Uninstall
#
# Keep this file ASCII, without a byte order mark, so that every PowerShell reads it alike.
param([switch]$Uninstall)

# Everything is in one function so that nothing here changes the window it is pasted into.
function Install-Spindle([switch]$Remove) {
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue' # the progress bar makes downloads many times slower
    $from = 'https://github.com/manishpatil55/spindle/releases/latest/download'
    $folder = Join-Path $env:LOCALAPPDATA 'Programs\Spindle'
    $exe = Join-Path $folder 'spindle.exe'
    $shortcut = Join-Path ([Environment]::GetFolderPath('Programs')) 'Spindle.lnk'

    function Stop-Running {
        if (-not (Test-Path $exe)) { return }
        $asked = Start-Process $exe 'stop' -WindowStyle Hidden -PassThru
        $null = $asked.WaitForExit(10000)
        Start-Sleep -Milliseconds 800 # it finishes what it was writing
        Get-Process spindle -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe } | Stop-Process -Force -ErrorAction SilentlyContinue
    }

    # Adds the folder to this user's PATH, or takes it out. The registry is used directly because
    # the simpler way replaces parts such as %USERPROFILE% with what they are today.
    function Set-InPath([bool]$wanted) {
        $key = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Environment')
        try {
            $before = [string]$key.GetValue('Path', '', 'DoNotExpandEnvironmentNames')
            $others = @($before -split ';' | Where-Object { $_ -and $_.TrimEnd('\') -ne $folder })
            $there = @($before -split ';' | Where-Object { $_.TrimEnd('\') -eq $folder }).Count -gt 0
            if ($there -eq $wanted) { return }
            if ($wanted) { $others += $folder }
            $key.SetValue('Path', ($others -join ';'), 'ExpandString')
        } finally { $key.Dispose() }
        # Changing any variable this way tells the open windows to read them all again.
        [Environment]::SetEnvironmentVariable('SPINDLE_PATH_CHANGED', '1', 'User')
        [Environment]::SetEnvironmentVariable('SPINDLE_PATH_CHANGED', $null, 'User')
    }

    if ($Remove) {
        Stop-Running
        Set-InPath $false
        foreach ($path in $shortcut, $folder) { if (Test-Path $path) { Remove-Item $path -Recurse -Force } }
        Write-Host 'Spindle is removed.'
        $kept = Join-Path $env:LOCALAPPDATA 'Spindle'
        if (Test-Path $kept) { Write-Host "Your widgets and history are still in $kept. Delete that folder if you do not want them." }
        return
    }

    if (-not [Environment]::Is64BitOperatingSystem -or [Environment]::OSVersion.Version.Build -lt 17763) {
        throw 'Spindle needs 64-bit Windows 10, version 1809 or later.'
    }
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

    $work = Join-Path ([IO.Path]::GetTempPath()) "spindle-$([Guid]::NewGuid().ToString('N'))"
    $null = New-Item $work -ItemType Directory
    try {
        Write-Host 'Downloading Spindle...'
        $fresh = Join-Path $work 'spindle.exe'
        try {
            Invoke-WebRequest "$from/spindle.exe" -OutFile $fresh -UseBasicParsing
            Invoke-WebRequest "$from/spindle.exe.sha256" -OutFile "$fresh.sha256" -UseBasicParsing
        } catch { throw "Could not download Spindle. Check the internet connection and try again. ($($_.Exception.Message))" }
        $right = ([string](Get-Content "$fresh.sha256" -TotalCount 1) -split '\s+')[0]
        if ($right -notmatch '^[0-9a-fA-F]{64}$' -or (Get-FileHash $fresh -Algorithm SHA256).Hash -ne $right) {
            throw 'The download is damaged or was changed on the way, so nothing was installed. Try again.'
        }

        Stop-Running
        $null = New-Item $folder -ItemType Directory -Force
        for ($try = 1; ; $try++) {
            try { Move-Item $fresh $exe -Force; break } catch {
                if ($try -ge 10) { throw "Could not replace $exe. Close Spindle and try again. ($($_.Exception.Message))" }
                Start-Sleep -Milliseconds 500 # Windows holds on to a program for a moment after it stops
            }
        }
        Remove-Item "$exe.old-*" -Force -ErrorAction SilentlyContinue
    } finally { Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue }

    Set-InPath $true
    if (($env:Path -split ';') -notcontains $folder) { $env:Path = "$env:Path;$folder" }

    $link = (New-Object -ComObject WScript.Shell).CreateShortcut($shortcut)
    $link.TargetPath = $exe
    $link.WorkingDirectory = $folder
    $link.WindowStyle = 7 # minimized: it only starts the app and opens the page
    $link.Description = "Shows what you're playing"
    $link.Save()

    $version = & $exe version
    Write-Host "Spindle $version is installed. Starting it now."
    Start-Process $exe -WindowStyle Hidden
    Write-Host 'Next time, start it from the Start menu or type: spindle'
}

try { Install-Spindle -Remove:$Uninstall } catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    if ($PSCommandPath) { exit 1 } # but not when pasted, which would close the window
}
