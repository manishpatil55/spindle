# Tells the app what this computer is playing, whichever player it comes from, and with -Ears how
# loud its sound is in sixteen bands. See docs/how-it-works.md.
#
# Windows keeps one list of players for its volume pop-up and media keys. Only Windows PowerShell
# (powershell.exe, part of every Windows) can read it without anything to install.
#
# Writes one line of JSON whenever something changes. It only reads: nothing here can
# change what plays. It stops when its input closes. Keep this file ASCII: 5.1 misreads anything else.
param([switch]$Ears)

$env:PSModulePath = "$PSHOME\Modules" # started from PowerShell 7, it would load that one's modules and fail
$ErrorActionPreference = 'Stop'
$out = New-Object IO.StreamWriter ([Console]::OpenStandardOutput()), (New-Object Text.UTF8Encoding $false)
$out.AutoFlush = $true
$out = [IO.TextWriter]::Synchronized($out) # the ears write from a thread of their own

function Say($moment) { $out.WriteLine((ConvertTo-Json $moment -Compress)) }

try {
    Add-Type -AssemblyName System.Runtime.WindowsRuntime, System.Drawing
    $null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
    $null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType = WindowsRuntime]
    $null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
    $null = [Windows.Storage.Streams.IInputStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
    $asTask = [WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
        $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
    } | Select-Object -First 1
    $asStream = [IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [type[]]@([Windows.Storage.Streams.IInputStream]))
} catch {
    Say @{ state = 'off'; error = 'This version of Windows does not share what is playing. It needs Windows 10 version 1809 or later.' }
    exit 0
}

function Await($operation, [type]$type) {
    $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation))
    if (-not $task.Wait(4000)) { throw 'Windows did not answer.' }
    $task.Result
}

# The cover as a JPEG no larger than 300 pixels, whatever format the player gave.
function SmallCover($thumbnail, $app) {
    if (-not $thumbnail) { return $null }
    $stream = $asStream.Invoke($null, @(Await ($thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])))
    $data = New-Object IO.MemoryStream
    try {
        if (-not $stream.CopyToAsync($data).Wait(4000) -or -not $data.Length) { return $null }
        $data.Position = 0
        $image = New-Object Drawing.Bitmap $data
        $x, $y, $wide, $high = 0, 0, $image.Width, $image.Height
        # Spotify puts the cover in a transparent frame with its logo underneath.
        if ($app -like '*Spotify*' -and $wide -eq 300 -and $high -eq 300 -and $image.GetPixel(5, 120).A -eq 0 -and $image.GetPixel(294, 120).A -eq 0) {
            $x, $wide, $high = 33, 234, 234
        }
        $scale = [Math]::Min(1.0, 300.0 / [Math]::Max($wide, $high))
        $to = New-Object Drawing.Rectangle 0, 0, ([Math]::Max(1, [int]($wide * $scale))), ([Math]::Max(1, [int]($high * $scale)))
        $small = New-Object Drawing.Bitmap $to.Width, $to.Height, ([Drawing.Imaging.PixelFormat]::Format24bppRgb)
        $canvas = [Drawing.Graphics]::FromImage($small)
        $canvas.InterpolationMode = 'HighQualityBicubic'
        $canvas.PixelOffsetMode = 'HighQuality'
        $edges = New-Object Drawing.Imaging.ImageAttributes
        $edges.SetWrapMode('TileFlipXY') # or the outermost pixels fade to black
        $canvas.DrawImage($image, $to, $x, $y, $wide, $high, [Drawing.GraphicsUnit]::Pixel, $edges)
        $quality = New-Object Drawing.Imaging.EncoderParameters 1
        $quality.Param[0] = New-Object Drawing.Imaging.EncoderParameter ([Drawing.Imaging.Encoder]::Quality), ([long]85)
        $jpeg = [Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
        $file = New-Object IO.MemoryStream
        $small.Save($file, $jpeg, $quality)
        [Convert]::ToBase64String($file.ToArray())
    } finally {
        foreach ($thing in $canvas, $edges, $small, $image, $data, $stream) { if ($thing) { $thing.Dispose() } }
    }
}

$names = [ordered]@{
    '*Spotify*' = 'Spotify'; '*AppleMusic*' = 'Apple Music'; '*iTunes*' = 'iTunes'; '*ZuneMusic*' = 'Media Player'; '*TIDAL*' = 'TIDAL'; '*Deezer*' = 'Deezer'
    '*YouTube*Music*' = 'YouTube Music'; '*Amazon*Music*' = 'Amazon Music'; '*MSEdge*' = 'Microsoft Edge'; '*Chrome*' = 'Google Chrome'; '*Brave*' = 'Brave'
    '*Opera*' = 'Opera'; '*Vivaldi*' = 'Vivaldi'; '*Firefox*' = 'Firefox'; '308046B0AF4A39CB' = 'Firefox'; '*foobar2000*' = 'foobar2000'; '*VideoLAN*' = 'VLC'; '*vlc*' = 'VLC'
}
function PlayerName($app) {
    foreach ($like in $names.Keys) { if ($app -like $like) { return $names[$like] } }
    # C:\Players\Some.exe, or Maker.Some_8wekyb3d8bbwe!App
    (($app -split '\\')[-1] -replace '\.exe$' -replace '(_[a-z0-9]{13})?!.*$' -split '\.')[-1]
}

$manager = $null
$said = @{ key = '' }
$song = @{ key = '' }
$lastCover = $null
$trouble = ''

# A song names its album and a video does not. The app decides what is music (app/music.js); this only
# picks who to tell it about: a song that plays, Spotify's if several do, then one that is paused, then anything else. Of
# equals, the one Windows would send the media keys to.
function Rank($session, $current) {
    $about = try { Await ($session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]) } catch { $null }
    if (-not $about -or -not $about.Title) { return 0 }
    $app, $rank = [string]$session.SourceAppUserModelId, 1
    if ($about.AlbumTitle -or $app -like '*Spotify*' -or $app -like '*AppleMusic*') { $rank += 8 }
    if ("$($session.GetPlaybackInfo().PlaybackStatus)" -eq 'Playing') {
        $rank += 4
        if ($app -like '*Spotify*') { $rank += 2 } # when several play
    }
    if ($current -and $app -eq $current.SourceAppUserModelId) { $rank += 1 }
    $rank
}
function Session {
    if (-not $script:manager) {
        $type = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]
        $script:manager = Await ($type::RequestAsync()) $type
    }
    $current, $best, $most = $script:manager.GetCurrentSession(), $null, 0
    foreach ($session in $script:manager.GetSessions()) {
        $rank = Rank $session $current
        if ($rank -gt $most) { $best, $most = $session, $rank }
    }
    $best
}

function Look {
    $session = Session
    if ($session) {
        $playback = $session.GetPlaybackInfo()
        $status = "$($playback.PlaybackStatus)"
        $about = Await ($session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
    }
    if (-not $session -or -not $about -or -not $about.Title -or $status -in 'Closed', 'Stopped') {
        if ($said.key -ne 'nothing') { Say @{ state = 'off' } }
        $script:said = @{ key = 'nothing' }
        return
    }
    $app, $title, $artist, $album = [string]$session.SourceAppUserModelId, [string]$about.Title, [string]$about.Artist, [string]$about.AlbumTitle
    if ($app -like '*AppleMusic*' -and -not $album) { # it sends "artist <long dash> album" as the artist
        $artist, $album = $artist -split " $([char]0x2014) ", 2
        $album = [string]$album
    }
    $playing = $status -in 'Playing', 'Changing'

    $time = $session.GetTimelineProperties()
    $duration = [Math]::Max(($time.EndTime - $time.StartTime).TotalMilliseconds, 0.0)
    $elapsed = ($time.Position - $time.StartTime).TotalMilliseconds
    # The record says where the song was at some past instant; bring that up to now. Players that
    # never said leave that instant in the year 1601.
    $since = ([DateTimeOffset]::Now - $time.LastUpdatedTime).TotalMilliseconds
    $known = $since -lt 86400000
    if ($playing -and $known) {
        $rate = if ($playback.PlaybackRate) { $playback.PlaybackRate } else { 1 }
        $elapsed += [Math]::Max($since, 0.0) * $rate
    }
    $elapsed = [Math]::Max($elapsed, 0.0)
    if ($duration) { $elapsed = [Math]::Min($elapsed, $duration) }

    $key = $app, $title, $artist, $album -join "`n"
    if ($song.key -cne $key) { $script:song = @{ key = $key; album = "$app`n$album"; before = $song.album; cover = $null; tries = 0 } }
    if (-not $song.cover -and $song.tries -lt 8) {
        $song.tries++
        $cover = try { SmallCover $about.Thumbnail $app } catch { $null } # often not there yet
        # For a moment the new song can still have the cover of the one before.
        $stale = $cover -and $cover -ceq $lastCover -and $song.album -cne $song.before -and $song.tries -lt 4
        if ($cover -and -not $stale) { $song.cover = $script:lastCover = $cover }
    }

    # Two seconds of slack, so that rounding does not look like a jump in the song.
    $started = if (-not $playing) { $elapsed } elseif ($known) { [DateTime]::UtcNow.Ticks / 10000 - $elapsed } else { 0 }
    $now = @{ key = $key, $playing, [bool]$song.cover, [long]$duration -join "`n"; started = $started }
    $stuck = $duration -and $elapsed -ge $duration # at the end, where only the clock moves on
    if ($now.key -ceq $said.key -and ($stuck -or [Math]::Abs($now.started - $said.started) -lt 2000)) { return }
    $script:said = $now
    $moment = [ordered]@{
        state = $(if ($playing) { 'playing' } else { 'paused' }); title = $title; artist = $artist; album = $album; app = $app; player = [string](PlayerName $app)
        progress_ms = [long]$elapsed; duration_ms = [long]$duration
    }
    if ($song.cover) { $moment.cover = $song.cover }
    Say $moment
}

# Listens to what the computer plays. Every measure matches app/mac/Ears.swift.
$listener = @'
using System;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

namespace Spindle {
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    class DeviceEnumerator { }

    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceEnumerator {
        void EnumAudioEndpoints(int flow, int states, out IntPtr devices);
        void GetDefaultAudioEndpoint(int flow, int role, out IMMDevice device);
    }

    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDevice {
        void Activate(ref Guid what, int context, IntPtr options, [MarshalAs(UnmanagedType.IUnknown)] out object made);
        void OpenPropertyStore(int access, out IntPtr store);
        void GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
    }

    [ComImport, Guid("1CB9AD4C-DBFA-4C32-B178-C2F568A703B2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioClient {
        void Initialize(int shared, uint flags, long length, long period, IntPtr format, IntPtr session);
        void GetBufferSize(out uint frames);
        void GetStreamLatency(out long latency);
        void GetCurrentPadding(out uint frames);
        void IsFormatSupported(int shared, IntPtr format, IntPtr closest);
        void GetMixFormat(out IntPtr format);
        void GetDevicePeriod(out long usual, out long least);
        void Start();
        void Stop();
        void Reset();
        void SetEventHandle(IntPtr handle);
        void GetService(ref Guid what, [MarshalAs(UnmanagedType.IUnknown)] out object made);
    }

    [ComImport, Guid("C8ADBD64-E71E-48A0-A4DE-185C395CD317"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioCaptureClient {
        void GetBuffer(out IntPtr data, out uint frames, out uint flags, out ulong position, out ulong time);
        void ReleaseBuffer(uint frames);
        void GetNextPacketSize(out uint frames);
    }

    public class Bands {
        const int Count = 16;
        readonly int size;
        readonly double bin, full;
        readonly double[] window, real, imaginary;

        public Bands(double rate) {
            size = 4096;
            while (rate / size > 12) size *= 2;
            bin = rate / size;
            window = new double[size];
            real = new double[size];
            imaginary = new double[size];
            double sum = 0;
            for (int i = 0; i < size; i++) {
                window[i] = 0.5 - 0.5 * Math.Cos(2 * Math.PI * i / size);
                sum += window[i] * window[i];
            }
            full = size * sum / 4; // what a sine as loud as it can be adds up to
        }

        public int Size { get { return size; } }

        /// 0 is -70 dB or less and 1 is -10 dB or more. `sound` is a ring and `at` its oldest sample.
        public double[] Levels(float[] sound, int at) {
            for (int i = 0; i < size; i++) {
                real[i] = sound[(at + i) % size] * window[i];
                imaginary[i] = 0;
            }
            Transform();
            double[] levels = new double[Count];
            for (int band = 0; band < Count; band++) {
                // Bass bands are only a few bins wide, so a bin on the edge is shared between two.
                double low = 40 * Math.Pow(400, band / (double)Count) / bin + 0.5;
                double high = Math.Min(40 * Math.Pow(400, (band + 1) / (double)Count) / bin + 0.5, size / 2);
                double sum = 0;
                for (int k = (int)low; k < high; k++) {
                    double share = Math.Min(high, k + 1) - Math.Max(low, k);
                    sum += (real[k] * real[k] + imaginary[k] * imaginary[k]) * Math.Max(share, 0);
                }
                levels[band] = Math.Min(Math.Max((10 * Math.Log10(sum / full + 1e-12) + 70) / 60, 0), 1);
            }
            return levels;
        }

        void Transform() {
            for (int i = 1, j = 0; i < size; i++) {
                int bit = size >> 1;
                for (; (j & bit) != 0; bit >>= 1) j ^= bit;
                j ^= bit;
                if (i < j) {
                    double r = real[i]; real[i] = real[j]; real[j] = r; // the imaginary parts are all still 0
                }
            }
            for (int length = 2; length <= size; length *= 2) {
                double angle = -2 * Math.PI / length;
                int half = length / 2;
                for (int k = 0; k < half; k++) {
                    double c = Math.Cos(angle * k), s = Math.Sin(angle * k);
                    for (int i = k; i < size; i += length) {
                        int j = i + half;
                        double r = real[j] * c - imaginary[j] * s, m = real[j] * s + imaginary[j] * c;
                        real[j] = real[i] - r; imaginary[j] = imaginary[i] - m;
                        real[i] += r; imaginary[i] += m;
                    }
                }
            }
        }
    }

    public static class Ears {
        static TextWriter output;

        public static void Start(TextWriter to) {
            output = to;
            Thread thread = new Thread(Run);
            thread.IsBackground = true;
            thread.SetApartmentState(ApartmentState.MTA);
            thread.Start();
        }

        // Headphones come and go, so begin again whenever the speakers change or fail.
        static void Run() {
            while (true) {
                try { Listen(); } catch (Exception) { }
                Thread.Sleep(2000);
            }
        }

        static IMMDevice Speakers(IMMDeviceEnumerator devices, out string id) {
            IMMDevice device;
            devices.GetDefaultAudioEndpoint(0, 1, out device); // what plays, for music
            device.GetId(out id);
            return device;
        }

        static void Listen() {
            IMMDeviceEnumerator devices = (IMMDeviceEnumerator)new DeviceEnumerator();
            string id, other;
            object made;
            IMMDevice device = Speakers(devices, out id);
            Guid clientType = typeof(IAudioClient).GUID, captureType = typeof(IAudioCaptureClient).GUID;
            device.Activate(ref clientType, 23, IntPtr.Zero, out made);
            IAudioClient client = (IAudioClient)made;
            IntPtr format;
            client.GetMixFormat(out format);
            int kind = (ushort)Marshal.ReadInt16(format, 0), channels = Marshal.ReadInt16(format, 2), rate = Marshal.ReadInt32(format, 4), bits = Marshal.ReadInt16(format, 14);
            if (kind == 0xFFFE) kind = Marshal.ReadInt32(format, 24); // the real kind is further on
            if (kind != 3 || bits != 32) throw new NotSupportedException("The sound is not in floating point.");
            client.Initialize(0, 0x00020000, 2000000, 0, format, IntPtr.Zero); // shared, loopback, 0.2 seconds
            Marshal.FreeCoTaskMem(format);
            client.GetService(ref captureType, out made);
            IAudioCaptureClient capture = (IAudioCaptureClient)made;

            Bands bands = new Bands(rate);
            float[] sound = new float[bands.Size], packet = new float[0];
            int at = 0;
            long heard = 0, next = 0, check = 0;
            bool playing = false;
            System.Diagnostics.Stopwatch clock = System.Diagnostics.Stopwatch.StartNew();
            client.Start();
            try {
                while (true) {
                    uint frames, flags;
                    ulong position, time;
                    IntPtr data;
                    capture.GetNextPacketSize(out frames);
                    while (frames > 0) {
                        capture.GetBuffer(out data, out frames, out flags, out position, out time);
                        int count = (int)frames * channels;
                        bool silent = (flags & 2) != 0;
                        if (packet.Length < count) packet = new float[count];
                        if (!silent) Marshal.Copy(data, packet, 0, count);
                        capture.ReleaseBuffer(frames);
                        for (int i = 0; i < count; i += channels) {
                            float sum = 0;
                            if (!silent) for (int c = 0; c < channels; c++) sum += packet[i + c];
                            if (Math.Abs(sum) > 0.0001) heard = clock.ElapsedMilliseconds;
                            sound[at] = sum / channels;
                            at = (at + 1) % sound.Length;
                        }
                        capture.GetNextPacketSize(out frames);
                    }
                    long now = clock.ElapsedMilliseconds;
                    if (heard > 0 && now - heard < 300) {
                        Say(bands.Levels(sound, at));
                        playing = true;
                    } else if (playing) { // nothing more arrives when nothing plays
                        Array.Clear(sound, 0, sound.Length);
                        Say(new double[16]);
                        playing = false;
                    }
                    if (now > check) {
                        check = now + 2000;
                        Marshal.ReleaseComObject(Speakers(devices, out other));
                        if (other != id) return;
                    }
                    next = Math.Max(next + 33, now);
                    Thread.Sleep((int)Math.Max(next - clock.ElapsedMilliseconds, 1));
                }
            } finally {
                if (playing) Say(new double[16]);
                foreach (object thing in new object[] { capture, client, device, devices }) Marshal.ReleaseComObject(thing);
            }
        }

        static void Say(double[] levels) {
            string[] numbers = Array.ConvertAll(levels, delegate (double v) { return v.ToString("0.###", CultureInfo.InvariantCulture); });
            output.WriteLine("{\"bands\":[" + string.Join(",", numbers) + "]}");
        }
    }
}
'@

function TryLook {
    try { Look } catch {
        if ("$_" -ne $trouble) { [Console]::Error.WriteLine("reader: $_") } # once, not every second
        $script:trouble = "$_"
        $script:manager = $null # ask for a new one: Windows may have restarted its media service
        if (-not $said.key) {
            Say @{ state = 'off' }
            $said.key = 'nothing'
        }
    }
}

TryLook
# This runs the C# compiler, which can hang if it starts while we are waiting for input. So first this.
if ($Ears) {
    try {
        Add-Type -TypeDefinition $listener -Language CSharp
        [Spindle.Ears]::Start($out)
    } catch { [Console]::Error.WriteLine("ears: $_") }
}

$in = New-Object IO.StreamReader ([Console]::OpenStandardInput()) # [Console]::In would block
$line = $in.ReadLineAsync()
while ($true) {
    if (-not $line.Wait(1000)) { TryLook; continue }
    if ($null -eq $line.Result) { break }
    $line = $in.ReadLineAsync() # nothing is expected here: only its end matters
}
exit 0
