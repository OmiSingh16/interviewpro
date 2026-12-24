"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useVapiCall } from "./use-vapi-call";

type Interview = {
  id: string;
  role: string;
  difficulty: string;
  durationMinutes: number;
  questionCount: number;
};

type Props = {
  interview: Interview;
  session: {
    token: string;
    assistantId: string;
    variables: Record<string, unknown>;
  } | null;
  existingSessionId: string | null;
};

export function LiveClient({ interview, session, existingSessionId }: Props) {
  const router = useRouter();
  const [elapsed, setElapsed] = useState(0);
  const [currentQuestion, setCurrentQuestion] = useState<string>("");
  const [questionNumber, setQuestionNumber] = useState(1);
  const [showEndDialog, setShowEndDialog] = useState(false);
  const [createdSessionId, setCreatedSessionId] = useState<string | null>(existingSessionId);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const initRef = useRef(false);

  const { status, error, transcript, muted, start, end, toggleMute, sendUserMessage } =
    useVapiCall({
      onSessionEnd: () => {
        router.push(`/interviews/${interview.id}/processing`);
      },
    });

  // Start Vapi call once — create session, get token + variables
  useEffect(() => {
    if (session || initRef.current) return;
    initRef.current = true;

    async function init() {
      try {
        const res = await fetch(`/api/interviews/${interview.id}/sessions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ consent: true }),
        });
        const data = await res.json();
        if (!res.ok) {
          if (data.error?.code === "SESSION_ACTIVE") {
            setSessionError("A session is already active. Please wait or reload the page.");
            return;
          }
          throw new Error(data.error?.message || "Could not start session");
        }
        setCreatedSessionId(data.sessionId);
        await start({
          token: data.token,
          assistantId: data.assistantId,
          variables: data.variables,
        });
      } catch (err) {
        console.error(err);
        setSessionError(err instanceof Error ? err.message : "Could not start session");
      }
    }
    init();
  }, [session, interview.id, start]);

  // Timer
  useEffect(() => {
    if (status !== "listening" && status !== "speaking" && status !== "muted") return;
    const id = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(id);
  }, [status]);

  // Poll status every 3s for current question
  useEffect(() => {
    async function poll() {
      try {
        const res = await fetch(`/api/interviews/${interview.id}/status`);
        if (!res.ok) return;
        const data = await res.json();
        if (data.currentQuestion) setCurrentQuestion(data.currentQuestion);
      } catch {
        // ignore
      }
    }
    poll();
    const id = setInterval(poll, 3000);
    return () => clearInterval(id);
  }, [interview.id]);

  const minutes = Math.floor(elapsed / 60);
  const seconds = elapsed % 60;
  const timerText = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;

  const isActive = ["listening", "speaking", "muted"].includes(status);

  async function handlePause() {
    if (createdSessionId) {
      await fetch(`/api/sessions/${createdSessionId}/end`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intent: "pause" }),
      });
    }
    end();
  }

  async function handleEnd() {
    if (createdSessionId) {
      await fetch(`/api/sessions/${createdSessionId}/end`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intent: "finish" }),
      });
    }
    setShowEndDialog(false);
    end();
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="text-sm text-muted-foreground">
          {interview.role} · {interview.difficulty}
        </div>
        <div className="text-sm text-muted-foreground">
          Q {questionNumber} of {interview.questionCount}
        </div>
        <div className="font-mono text-sm tabular-nums text-foreground">{timerText}</div>
      </header>

      {/* Main */}
      <main className="flex flex-1 flex-col items-center justify-center gap-6 p-6">
        <div className="flex h-24 w-24 items-center justify-center rounded-full bg-primary/10">
          <div
            className={`h-16 w-16 rounded-full bg-primary ${
              status === "speaking" ? "animate-pulse" : ""
            }`}
          />
        </div>

        <p className="text-sm text-muted-foreground">
          {status === "idle" && "Starting..."}
          {status === "connecting" && "Connecting..."}
          {status === "listening" && "Listening"}
          {status === "speaking" && "Speaking"}
          {status === "muted" && "Muted"}
          {status === "pausing" && "Pausing..."}
          {status === "ending" && "Ending..."}
          {status === "failed" && "Connection failed"}
        </p>

        {currentQuestion && (
          <p className="max-w-2xl text-center text-lg font-medium text-foreground">
            {currentQuestion}
          </p>
        )}

        {/* Captions */}
        <div className="w-full max-w-2xl max-h-48 overflow-y-auto rounded-lg border border-border bg-surface p-3">
          {transcript.length === 0 ? (
            <p className="text-sm text-muted-foreground">Captions will appear here...</p>
          ) : (
            <div className="space-y-2">
              {transcript.slice(-6).map((t, i) => (
                <p key={i} className="text-sm">
                  <span className="font-medium text-foreground">
                    {t.role === "assistant" ? "Interviewer:" : "You:"}
                  </span>{" "}
                  <span className="text-muted-foreground">{t.text}</span>
                </p>
              ))}
            </div>
          )}
        </div>

        {(error || sessionError) && (
          <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error || sessionError}
          </p>
        )}
      </main>

      {/* Controls */}
      {isActive && (
        <footer className="flex flex-wrap items-center justify-center gap-2 border-t border-border p-4">
          <button onClick={toggleMute} className="rounded-lg border border-border px-4 py-2 text-sm text-foreground">
            {muted ? "Unmute" : "Mute"}
          </button>
          <button onClick={() => sendUserMessage("Can you repeat the question?")} className="rounded-lg border border-border px-4 py-2 text-sm text-foreground">
            Repeat
          </button>
          <button onClick={() => sendUserMessage("I want to skip this question.")} className="rounded-lg border border-border px-4 py-2 text-sm text-foreground">
            Skip
          </button>
          <button onClick={handlePause} className="rounded-lg border border-border px-4 py-2 text-sm text-foreground">
            Pause
          </button>
          <button onClick={() => setShowEndDialog(true)} className="rounded-lg bg-destructive px-4 py-2 text-sm text-destructive-foreground">
            End
          </button>
        </footer>
      )}

      {/* End dialog */}
      {showEndDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-surface p-6">
            <h2 className="text-lg font-semibold text-foreground">End interview?</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Unanswered questions won&apos;t be scored.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setShowEndDialog(false)} className="rounded-lg border border-border px-4 py-2 text-sm text-foreground">
                Cancel
              </button>
              <button onClick={handlePause} className="rounded-lg border border-border px-4 py-2 text-sm text-foreground">
                Pause instead
              </button>
              <button onClick={handleEnd} className="rounded-lg bg-destructive px-4 py-2 text-sm text-destructive-foreground">
                End
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}