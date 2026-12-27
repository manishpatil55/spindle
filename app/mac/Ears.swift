// Listens to what the Mac is playing and tells the app how loud sixteen bands are, thirty times a
// second. The sound is measured here and forgotten: only the sixteen numbers leave this file.
import Accelerate
import CoreAudio
import Foundation

/// Sixteen levels, bass to treble, from the last moment of sound.
struct Bands {
    static let count = 16, size = 4096
    /// Evenly spaced in pitch from 40 Hz to 16 kHz.
    static let edges = (0...count).map { 40 * pow(400, Double($0) / Double(count)) }
    private let fft = vDSP.FFT(log2n: 12, radix: .radix2, ofType: DSPSplitComplex.self)!
    private let window = vDSP.window(ofType: Float.self, usingSequence: .hanningDenormalized, count: size, isHalfWindow: false)

    /// 0 is −70 dB or less and 1 is −10 dB or more, where 0 dB is a sine as loud as it can be.
    func levels(_ sound: [Float], rate: Double) -> [Double] {
        let half = Self.size / 2, faded = vDSP.multiply(sound, window)
        var real = [Float](repeating: 0, count: half), imaginary = real, power = real
        real.withUnsafeMutableBufferPointer { r in
            imaginary.withUnsafeMutableBufferPointer { i in
                var split = DSPSplitComplex(realp: r.baseAddress!, imagp: i.baseAddress!)
                faded.withUnsafeBytes { vDSP_ctoz($0.bindMemory(to: DSPComplex.self).baseAddress!, 2, &split, 1, vDSP_Length(half)) }
                fft.forward(input: split, output: &split)
                split.imagp[0] = 0 // the highest frequency is packed in here
                vDSP.squareMagnitudes(split, result: &power)
            }
        }
        let full = Double(Self.size) * Double(vDSP.sumOfSquares(window)), bin = rate / Double(Self.size)
        return (0..<Self.count).map { band in
            // Bass bands are only a few bins wide, so a bin on the edge is shared between two.
            let low = Self.edges[band] / bin + 0.5, high = min(Self.edges[band + 1] / bin + 0.5, Double(half))
            guard low < high else { return 0 }
            var sum = 0.0
            for k in Int(low)...min(Int(high), half - 1) {
                sum += Double(power[k]) * max(min(high, Double(k + 1)) - max(low, Double(k)), 0)
            }
            return min(max((10 * log10(sum / full + 1e-12) + 70) / 60, 0), 1)
        }
    }
}

/// All but `init` and the sound itself run on `control`, because macOS can take its time to answer.
final class Ears {
    enum Trouble { case refused, silent, failed(OSStatus) }

    private let control = DispatchQueue(label: "ears.control"), queue = DispatchQueue(label: "ears", qos: .userInteractive)
    private let address: URL, session: URLSession, bands = Bands()
    private var wanted = false, playing = false, rest: DispatchWorkItem?, change: DispatchWorkItem?

    private var tap = AudioObjectID(kAudioObjectUnknown), device = AudioObjectID(kAudioObjectUnknown), reader: AudioDeviceIOProcID?
    private var watching = false, awake: NSObjectProtocol?
    private var failure: OSStatus = 0, allowedAtStart = false

    // These belong to `queue`.
    private var sound = [Float](repeating: 0, count: Bands.size), at = 0, rate = 48_000.0
    private var timer: DispatchSourceTimer?, posting = false, came = 0.0, heard = 0.0, started = 0.0, calls = 0

    init(_ address: URL) {
        self.address = address
        let settings = URLSessionConfiguration.ephemeral, line = OperationQueue()
        settings.httpMaximumConnectionsPerHost = 1
        settings.timeoutIntervalForRequest = 2
        line.underlyingQueue = queue
        session = URLSession(configuration: settings, delegate: nil, delegateQueue: line)
    }

    /// Listens while it is wanted and something plays, and for a little longer.
    func listen(_ wanted: Bool, playing: Bool) {
        control.async { [self] in
            (self.wanted, self.playing) = (wanted, playing)
            if wanted && playing {
                rest?.cancel()
                rest = nil
                start()
            } else if !wanted {
                rest?.cancel()
                rest = nil
                stop()
            } else if rest == nil {
                rest = DispatchWorkItem { [self] in stop() }
                control.asyncAfter(deadline: .now() + 30, execute: rest!)
            }
        }
    }

    /// What keeps the ears from hearing, if anything. Answers on the main queue.
    func trouble(_ answer: @escaping (Trouble?) -> Void) {
        control.async { [self] in
            var trouble: Trouble?
            if Self.permission == .refused { trouble = .refused }
            else if failure != 0 { trouble = .failed(failure) }
            else if tap != kAudioObjectUnknown && playing && queue.sync(execute: { heard < started && Self.now - started > 5 }) { trouble = .silent }
            DispatchQueue.main.async { answer(trouble) }
        }
    }

    static var possible: Bool {
        #if TAP
        if #available(macOS 14.2, *) { return true }
        #endif
        return false
    }

    private static var now: Double { ProcessInfo.processInfo.systemUptime }

    enum Permission { case given, refused, unknown }
    /// macOS gives silence instead of an error when it was refused, so ask it. This never prompts.
    static var permission: Permission {
        typealias Preflight = @convention(c) (CFString, CFDictionary?) -> Int32
        guard let library = dlopen("/System/Library/PrivateFrameworks/TCC.framework/TCC", RTLD_LAZY), let ask = dlsym(library, "TCCAccessPreflight") else { return .unknown }
        switch unsafeBitCast(ask, to: Preflight.self)("kTCCServiceAudioCapture" as CFString, nil) {
        case 0: return .given
        case 1: return .refused
        default: return .unknown
        }
    }

    // MARK: The tap

    private func start(alongside output: String? = nil) {
        guard tap == kAudioObjectUnknown, Self.permission != .refused else { return }
        #if TAP
        guard #available(macOS 14.2, *) else { return }
        let what = CATapDescription(monoGlobalTapButExcludeProcesses: [])
        what.name = "Spindle"
        what.isPrivate = true
        what.muteBehavior = .unmuted
        allowedAtStart = Self.permission == .given
        failure = AudioHardwareCreateProcessTap(what, &tap)
        guard failure == 0 else { tap = AudioObjectID(kAudioObjectUnknown); return }

        // A tap can only be read through a device made for it. The speakers are left out of that
        // device if possible: with a headset they would bring its microphone along.
        var parts: [String: Any] = [
            kAudioAggregateDeviceNameKey: "Spindle", kAudioAggregateDeviceUIDKey: UUID().uuidString,
            kAudioAggregateDeviceIsPrivateKey: true, kAudioAggregateDeviceIsStackedKey: false,
            kAudioAggregateDeviceTapListKey: [[kAudioSubTapUIDKey: what.uuid.uuidString, kAudioSubTapDriftCompensationKey: output != nil]],
        ]
        if let output {
            parts[kAudioAggregateDeviceMainSubDeviceKey] = output
            parts[kAudioAggregateDeviceSubDeviceListKey] = [[kAudioSubDeviceUIDKey: output]]
        }
        failure = AudioHardwareCreateAggregateDevice(parts as CFDictionary, &device)
        guard failure == 0 else { stop(); return }

        let rate = read(device, kAudioDevicePropertyNominalSampleRate, 0.0) ?? 0
        queue.sync {
            self.rate = rate > 0 ? rate : read(tap, kAudioTapPropertyFormat, AudioStreamBasicDescription())?.mSampleRate ?? 48_000
            (sound, started, calls) = (Array(repeating: 0, count: Bands.size), Self.now, 0)
        }
        failure = AudioDeviceCreateIOProcIDWithBlock(&reader, device, queue) { [unowned self] _, input, _, _, _ in take(input) }
        if failure == 0 { failure = AudioDeviceStart(device, reader) }
        guard failure == 0 else { stop(); return }

        let timer = DispatchSource.makeTimerSource(flags: .strict, queue: queue)
        timer.schedule(deadline: .now(), repeating: 1.0 / 30, leeway: .milliseconds(3))
        timer.setEventHandler { [unowned self] in tell() }
        timer.resume()
        self.timer = timer
        awake = ProcessInfo.processInfo.beginActivity(options: .userInitiatedAllowingIdleSystemSleep, reason: "Moving with the music")
        watch()
        look(at: tap, alongside: output)
        #endif
    }

    /// Checks on a new tap until it hears something.
    private func look(at one: AudioObjectID, alongside output: String?) {
        control.asyncAfter(deadline: .now() + 3) { [self] in
            guard tap == one else { return }
            let (calls, deaf) = queue.sync { (self.calls, heard < started) }
            if calls == 0 && output == nil, let speakers = speakers {
                stop()
                start(alongside: speakers) // this Mac wants a real device to keep time
            } else if deaf && !allowedAtStart && Self.permission == .given {
                restart() // a tap made before the permission was given stays silent
            } else if deaf {
                look(at: one, alongside: output)
            }
        }
    }

    private func stop() {
        timer?.cancel()
        timer = nil
        if device != kAudioObjectUnknown {
            if let reader {
                AudioDeviceStop(device, reader)
                AudioDeviceDestroyIOProcID(device, reader)
            }
            AudioHardwareDestroyAggregateDevice(device)
        }
        #if TAP
        if #available(macOS 14.2, *), tap != kAudioObjectUnknown { AudioHardwareDestroyProcessTap(tap) }
        #endif
        (tap, device, reader) = (AudioObjectID(kAudioObjectUnknown), AudioObjectID(kAudioObjectUnknown), nil)
        if let awake { ProcessInfo.processInfo.endActivity(awake) }
        awake = nil
    }

    private func restart() {
        guard tap != kAudioObjectUnknown else { return }
        stop()
        if wanted && playing { start() }
    }

    /// Headphones going in or out change the sound's format, so begin again.
    private func watch() {
        guard !watching else { return }
        watching = true
        var output = Self.place(kAudioHardwarePropertyDefaultOutputDevice)
        AudioObjectAddPropertyListenerBlock(AudioObjectID(kAudioObjectSystemObject), &output, control) { [unowned self] _, _ in
            change?.cancel()
            change = DispatchWorkItem { [self] in restart() }
            control.asyncAfter(deadline: .now() + 0.5, execute: change!)
        }
    }

    private var speakers: String? {
        guard let output = read(AudioObjectID(kAudioObjectSystemObject), kAudioHardwarePropertyDefaultOutputDevice, AudioObjectID(0)) else { return nil }
        return read(output, kAudioDevicePropertyDeviceUID, "" as CFString) as String?
    }

    private static func place(_ name: AudioObjectPropertySelector) -> AudioObjectPropertyAddress {
        AudioObjectPropertyAddress(mSelector: name, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
    }

    private func read<T>(_ object: AudioObjectID, _ name: AudioObjectPropertySelector, _ blank: T) -> T? {
        var place = Self.place(name), size = UInt32(MemoryLayout<T>.size), value = blank
        return withUnsafeMutablePointer(to: &value) { AudioObjectGetPropertyData(object, &place, 0, nil, &size, $0) } == 0 ? value : nil
    }

    // MARK: The sound

    private func take(_ input: UnsafePointer<AudioBufferList>) {
        calls += 1
        came = Self.now
        guard let buffer = UnsafeMutableAudioBufferListPointer(UnsafeMutablePointer(mutating: input)).last(where: { $0.mData != nil }) else { return }
        let channels = max(Int(buffer.mNumberChannels), 1), data = buffer.mData!.assumingMemoryBound(to: Float.self)
        take(stride(from: 0, to: Int(buffer.mDataByteSize) / MemoryLayout<Float>.size - channels + 1, by: channels).lazy.map { frame in
            (0..<channels).reduce(Float(0)) { $0 + data[frame + $1] } / Float(channels)
        })
    }

    private func take<S: Sequence>(_ samples: S) where S.Element == Float {
        for sample in samples {
            sound[at] = sample
            at = (at + 1) % Bands.size
        }
    }

    private func tell() {
        let now = Self.now
        var levels = [Double](repeating: 0, count: Bands.count)
        if now - came < 0.3 && vDSP.maximumMagnitude(sound) > 1e-5 {
            levels = bands.levels(Array(sound[at...] + sound[..<at]), rate: rate)
            heard = now
        }
        // After three quiet seconds there is nothing to tell. A slow answer skips a beat.
        guard now - heard < 3, !posting else { return }
        posting = true
        var request = URLRequest(url: address)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = Data("{\"bands\":[\(levels.map { String(format: "%.3f", $0) }.joined(separator: ","))]}".utf8)
        session.dataTask(with: request) { [weak self] _, _, _ in self?.posting = false }.resume()
    }

    #if CHECK
    /// Hears a made-up tone, to check everything but the tap without asking for permission.
    private var pretence: DispatchSourceTimer?
    func pretend(_ hertz: Double) {
        let timer = DispatchSource.makeTimerSource(flags: .strict, queue: queue)
        var time = 0
        timer.schedule(deadline: .now(), repeating: 1.0 / 30, leeway: .milliseconds(3))
        timer.setEventHandler { [unowned self] in
            came = Self.now
            take((time..<time + 1600).map { Float(0.3 * sin(2 * .pi * hertz * Double($0) / 48_000)) })
            time += 1600
            tell()
        }
        timer.resume()
        pretence = timer
    }
    #endif
}
