"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Interview = {
  id: string;
  role: string;
  experienceLevel: string;
  interviewType: string;
  difficulty: string;
  durationMinutes: number;
  questionCount: number;
};

type Props = {
  interview: Interview;
  hasConsent: boolean;
};

export function PrepareClient({ interview, hasConsent }: Props) {
  const router = useRouter();
  const [micReady, setMicReady] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [consent, setConsent] = useState(hasConsent);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDevice, setSelectedDevice] = useState<string>("");
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const levelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioRef.current = stream;
        const audioContext = new AudioContext();
        const source = audioContext.createMediaStreamSource(stream);
        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        analyserRef.current = analyser;

        const list = await navigator.mediaDevices.enumerateDevices();
        if (!cancelled) {
          setDevices(list.filter((d) => d.kind === "audioinput"));
          setMicReady(true);
        }

        // Live level meter
        const data = new Uint8Array(analyser.frequencyBinCount);
        function tick() {
          if (cancelled) return;
          analyser.getByteFrequencyData(data);
          const avg = data.reduce((a, b) => a + b, 0) / data.length;
          if (levelRef.current) {
            levelRef.current.style.width = `${Math.min(100, avg)}%`;
          }
          requestAnimationFrame(tick);
        }
        tick();
      } catch (err) {
        if (!cancelled) {
          setMicError(err instanceof Error ? err.message : "Microphone permission denied");
        }
      }
    }

    init();
    return () => {
      cancelled = true;
      audioRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function start() {
    setStarting(true);
    setError(null);
    try {
      // Phase 3 mein yahan Vapi call start hoga
      // Abhi placeholder — Phase 2 mein sirf navigation
      router.push(`/interviews/${interview.id}/live`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start interview");
      setStarting(false);
    }
  }

  const canStart = micReady && consent && !starting;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Get ready</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Check your microphone before starting
        </p>
      </div>

      {/* Summary card */}
      <div className="rounded-xl border border-border bg-surface p-6">
        <h2 className="text-sm font-semibold text-foreground">Interview summary</h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-muted-foreground">Role</dt>
            <dd className="text-foreground">{interview.role}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Level</dt>
            <dd className="text-foreground capitalize">{interview.experienceLevel}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Type</dt>
            <dd className="text-foreground capitalize">{interview.interviewType}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Difficulty</dt>
            <dd className="text-foreground capitalize">{interview.difficulty}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Duration</dt>
            <dd className="text-foreground">{interview.durationMinutes} min</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Questions</dt>
            <dd className="text-foreground">{interview.questionCount}</dd>
          </div>
        </dl>
        <p className="mt-4 text-xs text-muted-foreground">
          Questions are not shown in advance — they will be asked during the interview.
        </p>
      </div>

      {/* Mic check */}
      <div className="rounded-xl border border-border bg-surface p-6">
        <h2 className="text-sm font-semibold text-foreground">Microphone check</h2>
        {micError ? (
          <div className="mt-3 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
            <p className="font-medium">Microphone access denied</p>
            <p className="mt-1">{micError}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-2 rounded-lg border border-border px-3 py-1.5 text-xs text-foreground"
            >
              Recheck
            </button>
          </div>
        ) : (
          <>
            <p className="mt-2 text-sm text-muted-foreground">
              Say something to test your microphone
            </p>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-border">
              <div ref={levelRef} className="h-full bg-primary transition-all" style={{ width: "0%" }} />
            </div>
            {devices.length > 0 && (
              <div className="mt-3">
                <label className="block text-sm font-medium text-foreground">Input device</label>
                <select
                  value={selectedDevice}
                  onChange={(e) => setSelectedDevice(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-foreground"
                >
                  {devices.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label || `Microphone ${d.deviceId.slice(0, 6)}`}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </>
        )}
      </div>

      {/* Consent */}
      <div className="rounded-xl border border-border bg-surface p-6">
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-1"
          />
          <span className="text-sm text-muted-foreground">
            My speech is processed by Vapi and its speech providers, and my transcript by OpenAI.
            Audio is not stored by InterviewPro.
          </span>
        </label>
      </div>

      {error && (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
      )}

      <button
        onClick={start}
        disabled={!canStart}
        className="w-full rounded-lg bg-primary px-4 py-3 font-medium text-primary-foreground disabled:opacity-50"
      >
        {starting ? "Starting..." : "Start interview"}
      </button>
    </div>
  );
}