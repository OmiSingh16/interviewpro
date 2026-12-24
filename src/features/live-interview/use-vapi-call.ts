"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Vapi from "@vapi-ai/web";

export type CallStatus =
  | "idle"
  | "connecting"
  | "listening"
  | "speaking"
  | "muted"
  | "pausing"
  | "reconnect"
  | "failed"
  | "ending";

export type TranscriptTurn = {
  role: "assistant" | "user";
  text: string;
  timestamp: number;
};

type UseVapiCallParams = {
  onSessionEnd?: (reason: string) => void;
};

export function useVapiCall({ onSessionEnd }: UseVapiCallParams = {}) {
  const vapiRef = useRef<Vapi | null>(null);
  const [status, setStatus] = useState<CallStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<TranscriptTurn[]>([]);
  const [muted, setMuted] = useState(false);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      vapiRef.current?.stop();
      vapiRef.current = null;
    };
  }, []);

  const start = useCallback(
    async (params: { token: string; assistantId: string; variables: Record<string, unknown> }) => {
      setStatus("connecting");
      setError(null);
      setTranscript([]);

      const vapi = new Vapi(params.token);
      vapiRef.current = vapi;

      vapi.on("call-start", () => {
        setStatus("listening");
      });

      vapi.on("call-end", () => {
        setStatus("idle");
        vapiRef.current = null;
        onSessionEnd?.("call-end");
      });

      vapi.on("error", (event: unknown) => {
        console.error("Vapi error:", event);
        setError(event instanceof Error ? event.message : "Voice call failed");
        setStatus("failed");
      });

      vapi.on("message", (msg: unknown) => {
        const m = msg as {
          type?: string;
          transcriptType?: string;
          role?: string;
          transcript?: string;
          status?: string;
        };

        if (m.type === "transcript" && m.transcriptType === "final" && m.transcript && m.role) {
          setTranscript((prev) => [
            ...prev,
            {
              role: m.role === "assistant" ? "assistant" : "user",
              text: m.transcript!,
              timestamp: Date.now(),
            },
          ]);
        }

        if (m.type === "speech-update" && m.status) {
          if (!muted) {
            setStatus(m.status === "started" ? "speaking" : "listening");
          }
        }
      });

      try {
        await vapi.start(params.assistantId, {
          variableValues: params.variables,
        });
      } catch (err) {
        console.error("Start failed:", err);
        setError(err instanceof Error ? err.message : "Could not start call");
        setStatus("failed");
      }
    },
    [muted, onSessionEnd],
  );

  const end = useCallback(() => {
    setStatus("ending");
    vapiRef.current?.stop();
  }, []);

  const toggleMute = useCallback(() => {
    const vapi = vapiRef.current;
    if (!vapi) return;
    const next = !muted;
    vapi.setMuted(next);
    setMuted(next);
    setStatus(next ? "muted" : "listening");
  }, [muted]);

  const sendUserMessage = useCallback((text: string) => {
    const vapi = vapiRef.current;
    if (!vapi) return;
    vapi.send({
      type: "add-message",
      message: { role: "user", content: text },
    });
  }, []);

  return {
    status,
    error,
    transcript,
    muted,
    start,
    end,
    toggleMute,
    sendUserMessage,
  };
}