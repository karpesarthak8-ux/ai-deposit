import { useEffect, useRef, useState } from "react";
import { Mic, Square, Volume2, Languages, FileAudio, Loader2, Send } from "lucide-react";

type LiveMode = "voice" | "translate" | "transcribe";

const TARGET_LANGUAGES = [
  { code: "mr", label: "Marathi (मराठी)" },
  { code: "hi", label: "Hindi (हिन्दी)" },
  { code: "en", label: "English" },
  { code: "gu", label: "Gujarati (ગુજરાતી)" },
  { code: "kn", label: "Kannada (ಕನ್ನಡ)" },
  { code: "te", label: "Telugu (తెలుగు)" },
  { code: "ta", label: "Tamil (தமிழ்)" },
];

function float32ToBase64Pcm16(float32: Float32Array): string {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

export function LiveStudioPanel() {
  const [mode, setMode] = useState<LiveMode>("voice");
  const [targetLang, setTargetLang] = useState("mr");
  const [voiceName, setVoiceName] = useState("Kore");
  const [status, setStatus] = useState<"disconnected" | "connecting" | "connected">("disconnected");
  const [error, setError] = useState<string | null>(null);

  const [inputTranscripts, setInputTranscripts] = useState<string[]>([]);
  const [outputTranscripts, setOutputTranscripts] = useState<string[]>([]);
  const [interimText, setInterimText] = useState("");
  const [liveTranscripts, setLiveTranscripts] = useState<string[]>([]);
  const [textPrompt, setTextPrompt] = useState("");

  const wsRef = useRef<WebSocket | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const isConnectedRef = useRef(false);

  const stopSession = () => {
    isConnectedRef.current = false;
    setStatus("disconnected");

    try {
      processorRef.current?.disconnect();
    } catch {
      // ignore
    }
    processorRef.current = null;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    if (inputAudioCtxRef.current) {
      inputAudioCtxRef.current.close().catch(() => {});
      inputAudioCtxRef.current = null;
    }

    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
    activeSourcesRef.current = [];
    nextStartTimeRef.current = 0;

    if (outputAudioCtxRef.current) {
      outputAudioCtxRef.current.close().catch(() => {});
      outputAudioCtxRef.current = null;
    }

    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopSession();
    };
  }, []);

  const schedulePcmPlayback = (base64Pcm: string) => {
    const ctx = outputAudioCtxRef.current;
    if (!ctx) return;

    const samples = base64Pcm16ToFloat32(base64Pcm);
    if (samples.length === 0) return;

    const audioBuffer = ctx.createBuffer(1, samples.length, 24000);
    audioBuffer.copyToChannel(new Float32Array(samples), 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + audioBuffer.duration;

    activeSourcesRef.current.push(source);
    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
    };
  };

  const clearPlaybackQueue = () => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
    activeSourcesRef.current = [];
    if (outputAudioCtxRef.current) {
      nextStartTimeRef.current = outputAudioCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  };

  const startSession = async () => {
    stopSession();
    setError(null);
    setStatus("connecting");
    setInputTranscripts([]);
    setOutputTranscripts([]);
    setLiveTranscripts([]);
    setInterimText("");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputAudioCtxRef.current = inputCtx;
      outputAudioCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const params = new URLSearchParams({
        mode,
        target: targetLang,
        voice: voiceName,
      });
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live?${params.toString()}`);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            connected?: boolean;
            audio?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            interimTranscript?: string;
            transcript?: string;
            interrupted?: boolean;
            error?: string;
          };

          if (msg.error) {
            setError(msg.error);
            stopSession();
            return;
          }
          if (msg.connected) {
            isConnectedRef.current = true;
            setStatus("connected");
          }
          if (msg.audio) {
            schedulePcmPlayback(msg.audio);
          }
          if (msg.interrupted) {
            clearPlaybackQueue();
          }
          if (msg.inputTranscript) {
            setInputTranscripts((prev) => [...prev, msg.inputTranscript!]);
          }
          if (msg.outputTranscript) {
            setOutputTranscripts((prev) => [...prev, msg.outputTranscript!]);
          }
          if (msg.interimTranscript !== undefined) {
            setInterimText(msg.interimTranscript);
          }
          if (msg.transcript) {
            setInterimText("");
            setLiveTranscripts((prev) => [...prev, msg.transcript!]);
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        setError("Live WebSocket connection encountered an error.");
        stopSession();
      };

      ws.onclose = () => {
        if (isConnectedRef.current) {
          stopSession();
        }
      };

      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (e) => {
        if (!isConnectedRef.current || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
          return;
        }
        const float32 = e.inputBuffer.getChannelData(0);
        const base64 = float32ToBase64Pcm16(float32);
        wsRef.current.send(JSON.stringify({ audio: base64 }));
      };

      source.connect(processor);
      processor.connect(inputCtx.destination);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Microphone access or Live WebSocket initialization failed."
      );
      stopSession();
    }
  };

  const handleSendTextToLiveVoice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textPrompt.trim() || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ text: textPrompt.trim() }));
    setInputTranscripts((prev) => [...prev, textPrompt.trim()]);
    setTextPrompt("");
  };

  return (
    <div className="space-y-6">
      <section className="border border-slate-200 rounded-xl bg-white p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Real-Time Live Audio Studio
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Low-latency WebSocket audio bridge (16 kHz PCM capture · 24 kHz PCM playback) for live voice conversation, speech-to-speech translation, and streaming transcription.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => {
                stopSession();
                setMode("voice");
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                mode === "voice" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Voice Conversation</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopSession();
                setMode("translate");
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                mode === "translate" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Languages className="w-3.5 h-3.5" />
              <span>Live Translation</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopSession();
                setMode("transcribe");
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                mode === "transcribe" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FileAudio className="w-3.5 h-3.5" />
              <span>Live Transcription</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span className="font-mono text-slate-800">
              {mode === "voice"
                ? "gemini-3.8-live"
                : mode === "translate"
                ? "gemini-3.5-live-translate-preview"
                : "gemini-3.5-transcribe-live"}
            </span>
            <span aria-hidden="true">·</span>

            {mode === "voice" && (
              <label className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 h-9">
                <span>Voice</span>
                <select
                  value={voiceName}
                  onChange={(e) => setVoiceName(e.target.value)}
                  disabled={status !== "disconnected"}
                  className="bg-transparent font-medium text-slate-900 focus:outline-none"
                >
                  <option value="Kore">Kore</option>
                  <option value="Zephyr">Zephyr</option>
                  <option value="Puck">Puck</option>
                  <option value="Charon">Charon</option>
                  <option value="Fenrir">Fenrir</option>
                </select>
              </label>
            )}

            {mode === "translate" && (
              <label className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 h-9">
                <span>Translate Spoken Audio To</span>
                <select
                  value={targetLang}
                  onChange={(e) => setTargetLang(e.target.value)}
                  disabled={status !== "disconnected"}
                  className="bg-transparent font-medium text-slate-900 focus:outline-none"
                >
                  {TARGET_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {mode === "transcribe" && (
              <span className="text-slate-500">
                Automatic multi-language detection · Streaming interim & final text
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {status === "connected" && (
              <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                <span>Live Audio Active</span>
              </span>
            )}
            {status === "connecting" && (
              <span className="flex items-center gap-1.5 text-xs font-medium text-amber-700">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Connecting...</span>
              </span>
            )}

            {status === "disconnected" ? (
              <button
                type="button"
                onClick={startSession}
                className="h-10 px-5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>
                  {mode === "voice"
                    ? "Start Live Conversation"
                    : mode === "translate"
                    ? "Start Live Translation"
                    : "Start Live Transcription"}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopSession}
                className="h-10 px-5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>End Session</span>
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="px-4 py-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
            {error}
          </div>
        )}

        {mode === "voice" && status === "connected" && (
          <form onSubmit={handleSendTextToLiveVoice} className="flex gap-2 pt-1">
            <input
              type="text"
              value={textPrompt}
              onChange={(e) => setTextPrompt(e.target.value)}
              placeholder="Optionally send a text message into the live voice session..."
              className="flex-1 h-10 px-3.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-emerald-700"
            />
            <button
              type="submit"
              className="h-10 px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          </form>
        )}
      </section>

      {mode === "transcribe" ? (
        <section className="border border-slate-200 rounded-xl bg-white p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h3 className="font-display font-semibold text-sm text-slate-900">
              Real-Time Transcript Stream
            </h3>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {liveTranscripts.length} segments
            </span>
          </div>

          <div className="min-h-[180px] space-y-2 text-sm text-slate-800 leading-relaxed">
            {liveTranscripts.length === 0 && !interimText && (
              <p className="text-slate-400">
                Start live transcription and speak into your microphone to see Marathi, Hindi, or English speech transcribed in real time.
              </p>
            )}
            {liveTranscripts.map((line, i) => (
              <p key={i} className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2">
                {line}
              </p>
            ))}
            {interimText && (
              <p className="text-slate-500 italic px-3.5 py-2">{interimText}</p>
            )}
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="border border-slate-200 rounded-xl bg-white p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <h3 className="font-display font-semibold text-sm text-slate-900">
                {mode === "translate" ? "Source Speech Transcript" : "Your Spoken Input"}
              </h3>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {inputTranscripts.length} turns
              </span>
            </div>
            <div className="min-h-[160px] space-y-2 text-sm text-slate-800">
              {inputTranscripts.length === 0 ? (
                <p className="text-slate-400">Waiting for spoken input...</p>
              ) : (
                inputTranscripts.map((t, i) => (
                  <p key={i} className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                    {t}
                  </p>
                ))
              )}
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl bg-white p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <h3 className="font-display font-semibold text-sm text-slate-900">
                {mode === "translate" ? "Translated Voice Output" : "Advisor Spoken Reply"}
              </h3>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                24 kHz PCM
              </span>
            </div>
            <div className="min-h-[160px] space-y-2 text-sm text-slate-800">
              {outputTranscripts.length === 0 ? (
                <p className="text-slate-400">
                  Audio output plays automatically and its transcript appears here.
                </p>
              ) : (
                outputTranscripts.map((t, i) => (
                  <p key={i} className="bg-emerald-50/50 border border-emerald-200 rounded-lg px-3 py-2">
                    {t}
                  </p>
                ))
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
