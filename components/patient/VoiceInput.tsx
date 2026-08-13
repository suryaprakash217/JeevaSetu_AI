"use client";

import { useState, useRef, useCallback } from "react";
import { Mic, MicOff, Loader2, Volume2 } from "lucide-react";
import { cn } from "@/lib/utils/helpers";
import { useAppStore } from "@/lib/store/app-store";

interface VoiceInputProps {
  onTranscript: (text: string) => void;
  onError?: (error: string) => void;
  disabled?: boolean;
  className?: string;
}

type RecordingState = "idle" | "listening" | "processing" | "done" | "error";

export function VoiceInput({ onTranscript, onError, disabled, className }: VoiceInputProps) {
  const [state, setState] = useState<RecordingState>("idle");
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const { locale } = useAppStore();

  const langCodeMap: Record<string, string> = {
    gu: "gu-IN",
    hi: "hi-IN",
    en: "en-IN",
  };

  const startRecording = useCallback(async () => {
    if (disabled || state !== "idle") return;

    chunksRef.current = [];

    // Try Web Speech API first (faster, works on modern browsers)
    if ("webkitSpeechRecognition" in window || "SpeechRecognition" in window) {
      startWebSpeechAPI();
      return;
    }

    // Fallback: record audio and send to server
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream, { mimeType: "audio/webm;codecs=opus" });
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setState("processing");
        await sendAudioToServer();
      };

      mediaRecorder.start();
      setState("listening");

      // Auto-stop after 10 seconds
      setTimeout(() => {
        if (mediaRecorder.state === "recording") mediaRecorder.stop();
      }, 10000);
    } catch {
      setState("error");
      onError?.("Microphone access denied. Please allow microphone access.");
    }
  }, [disabled, state, locale]);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop();
    }
  }, []);

  function startWebSpeechAPI() {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const recognition = new SpeechRecognition();

    recognition.lang = langCodeMap[locale] ?? "gu-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.continuous = false;

    recognition.onstart = () => setState("listening");
    recognition.onresult = (event: any) => {
      const transcript = event.results[0]?.[0]?.transcript ?? "";
      setState("done");
      onTranscript(transcript);
      setTimeout(() => setState("idle"), 1500);
    };
    recognition.onerror = (event: any) => {
      setState("error");
      onError?.(event.error === "no-speech" ? "No speech detected. Please try again." : event.error);
      setTimeout(() => setState("idle"), 2000);
    };
    recognition.onend = () => {
      if (state === "listening") setState("idle");
    };

    recognition.start();
  }

  async function sendAudioToServer() {
    const blob = new Blob(chunksRef.current, { type: "audio/webm" });
    const formData = new FormData();
    formData.append("audio", blob, "recording.webm");
    formData.append("language", langCodeMap[locale] ?? "gu-IN");

    try {
      const res = await fetch("/api/v1/voice/transcribe", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (data.transcript) {
        setState("done");
        onTranscript(data.transcript);
        setTimeout(() => setState("idle"), 1500);
      } else {
        setState("error");
        onError?.("Could not transcribe audio. Please type your symptoms.");
        setTimeout(() => setState("idle"), 2000);
      }
    } catch {
      setState("error");
      onError?.("Transcription failed. Please type your symptoms.");
      setTimeout(() => setState("idle"), 2000);
    }
  }

  const stateConfig = {
    idle: { icon: Mic, label: "Tap to speak", color: "bg-blue-600 hover:bg-blue-700 text-white" },
    listening: { icon: MicOff, label: "Tap to stop", color: "bg-red-500 hover:bg-red-600 text-white animate-pulse-ring" },
    processing: { icon: Loader2, label: "Processing…", color: "bg-gray-400 text-white cursor-wait" },
    done: { icon: Volume2, label: "Got it!", color: "bg-green-600 text-white" },
    error: { icon: MicOff, label: "Try again", color: "bg-orange-500 text-white" },
  };

  const cfg = stateConfig[state];
  const IconComponent = cfg.icon;

  return (
    <button
      onClick={state === "listening" ? stopRecording : startRecording}
      disabled={disabled || state === "processing"}
      className={cn(
        "flex flex-col items-center justify-center gap-2 w-28 h-28 rounded-full",
        "text-sm font-medium transition-all duration-200 shadow-lg tap-target",
        cfg.color,
        className
      )}
      aria-label={cfg.label}
      aria-pressed={state === "listening"}
    >
      <IconComponent className={cn("w-10 h-10", state === "processing" && "animate-spin")} />
      <span className="text-xs font-medium">{cfg.label}</span>
    </button>
  );
}
