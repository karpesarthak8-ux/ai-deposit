import { useEffect, useRef, useState } from "react";
import {
  Mic,
  Square,
  Upload,
  ImagePlus,
  Play,
  Pause,
  Download,
  Loader2,
  ArrowRight,
  RotateCcw,
  Volume2,
  X,
  Sparkles,
  Bookmark,
  Trash2,
  LogIn,
  LogOut,
  FileText,
  RefreshCw,
} from "lucide-react";
import { onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import { FARMER_SCENARIOS } from "./data/knowledgeBase.ts";
import type {
  ChatTurn,
  DecisionTriageResult,
  SavedAdvisoryRecord,
  TtsResult,
  UnifiedAdvisoryResult,
} from "./lib/types.ts";
import { auth, googleAuthProvider } from "./lib/firebase.ts";
import {
  clearUserChatMessagesFromFirestore,
  deleteAdvisoryFromFirestore,
  ensureUserProfile,
  saveAdvisoryToFirestore,
  saveChatMessageToFirestore,
  subscribeUserAdvisories,
  subscribeUserChatMessages,
} from "./lib/firestoreStore.ts";
import { LiveMicVisualizer } from "./components/AudioWaveform.tsx";
import { MultimodalSearchPanel } from "./components/MultimodalSearchPanel.tsx";
import { KnowledgeLibrary } from "./components/KnowledgeLibrary.tsx";
import { LiveStudioPanel } from "./components/LiveStudioPanel.tsx";
import { DecisionTriageCard } from "./components/DecisionTriageCard.tsx";
import { AdvisorDocsPanel } from "./components/AdvisorDocsPanel.tsx";
import { FertilizerCalendarHeatmap } from "./components/FertilizerCalendarHeatmap.tsx";

type ActiveView = "advisory" | "live" | "search" | "advisor" | "library";

async function urlToBase64(imageUrl: string): Promise<{ base64: string; mimeType: string }> {
  const resp = await fetch(imageUrl);
  const blob = await resp.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = reader.result as string;
      const base64 = dataUrl.split(",")[1] || "";
      resolve({ base64, mimeType: blob.type || "image/jpeg" });
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function fileToBase64(file: File): Promise<{ base64: string; mimeType: string; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = reader.result as string;
      const base64 = dataUrl.split(",")[1] || "";
      resolve({
        base64,
        mimeType: file.type || "application/octet-stream",
        dataUrl,
      });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>("advisory");
  const [voiceName, setVoiceName] = useState<"Kore" | "Zephyr" | "Puck" | "Charon" | "Fenrir">("Kore");
  const [voiceDetailMode, setVoiceDetailMode] = useState<"detailed" | "concise">("detailed");
  const [autoPlayAudio, setAutoPlayAudio] = useState(true);

  // Input state
  const [textQuery, setTextQuery] = useState(FARMER_SCENARIOS[0].queryMarathi);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(FARMER_SCENARIOS[0].id);
  const [inputImage, setInputImage] = useState<{
    base64: string;
    mimeType: string;
    previewUrl: string;
    label: string;
  } | null>(null);
  const [inputAudio, setInputAudio] = useState<{
    base64: string;
    mimeType: string;
    url: string;
    label: string;
  } | null>(null);

  // Recording & sample voice synthesis state
  const [isRecording, setIsRecording] = useState(false);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const [synthesizingVoice, setSynthesizingVoice] = useState(false);
  const [inputError, setInputError] = useState<string | null>(null);

  // Consolidated Backend Advisory Result (Steps 1, 2, 3 + Voice Reply executed on server)
  const [isProcessing, setIsProcessing] = useState(false);
  const [advisory, setAdvisory] = useState<UnifiedAdvisoryResult | null>(null);
  const [advisoryError, setAdvisoryError] = useState<string | null>(null);
  const [voiceResult, setVoiceResult] = useState<TtsResult | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [regeneratingVoice, setRegeneratingVoice] = useState(false);
  const [isPlayingReply, setIsPlayingReply] = useState(false);
  const [selectedFertilizerStage, setSelectedFertilizerStage] = useState<number | null>(null);

  // Decisions API Triage state
  const [triageResult, setTriageResult] = useState<DecisionTriageResult | null>(null);
  const [triageLoading, setTriageLoading] = useState(false);
  const [triageError, setTriageError] = useState<string | null>(null);

  // Firebase Auth & Persisted Data state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [firebaseError, setFirebaseError] = useState<string | null>(null);
  const [savedAdvisories, setSavedAdvisories] = useState<SavedAdvisoryRecord[]>([]);
  const [savingAdvisory, setSavingAdvisory] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatTurn[]>([]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const imageFileInputRef = useRef<HTMLInputElement | null>(null);
  const replyAudioRef = useRef<HTMLAudioElement | null>(null);
  const resultSectionRef = useRef<HTMLDivElement | null>(null);

  // Preload initial scenario crop image
  useEffect(() => {
    const first = FARMER_SCENARIOS[0];
    if (first.sampleImagePath) {
      urlToBase64(first.sampleImagePath)
        .then((res) => {
          setInputImage({
            ...res,
            previewUrl: first.sampleImagePath!,
            label: first.labelEn,
          });
        })
        .catch(() => {});
    }
  }, []);

  // Subscribe to Firebase Auth & User Collections
  useEffect(() => {
    let unsubAdvisories: (() => void) | null = null;
    let unsubChat: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      if (unsubAdvisories) {
        unsubAdvisories();
        unsubAdvisories = null;
      }
      if (unsubChat) {
        unsubChat();
        unsubChat = null;
      }

      setUser(nextUser);
      setAuthReady(true);
      setFirebaseError(null);

      if (!nextUser) {
        setSavedAdvisories([]);
        return;
      }

      try {
        await ensureUserProfile(
          nextUser.uid,
          nextUser.displayName || nextUser.email || "Farmer"
        );
        unsubAdvisories = subscribeUserAdvisories(
          nextUser.uid,
          (records) => setSavedAdvisories(records),
          (err) => setFirebaseError(err.message)
        );
        unsubChat = subscribeUserChatMessages(
          nextUser.uid,
          (items) =>
            setChatMessages(
              items.map((item) => ({
                id: item.id,
                role: item.role,
                text: item.text,
              }))
            ),
          (err) => setFirebaseError(err.message)
        );
      } catch (err) {
        setFirebaseError(err instanceof Error ? err.message : "Could not sync user workspace.");
      }
    });

    return () => {
      unsubAuth();
      if (unsubAdvisories) unsubAdvisories();
      if (unsubChat) unsubChat();
    };
  }, []);

  const resetOutputs = () => {
    setAdvisory(null);
    setAdvisoryError(null);
    setVoiceResult(null);
    setVoiceError(null);
    setTriageResult(null);
    setTriageError(null);
    setSavedNotice(null);
    setInputError(null);
    setIsPlayingReply(false);
    setSelectedFertilizerStage(null);
  };

  const handleSelectScenario = async (scenarioId: string) => {
    const scenario = FARMER_SCENARIOS.find((s) => s.id === scenarioId);
    if (!scenario) return;
    setSelectedScenarioId(scenario.id);
    setTextQuery(scenario.queryMarathi);
    setInputAudio(null);
    resetOutputs();

    if (scenario.sampleImagePath) {
      try {
        const res = await urlToBase64(scenario.sampleImagePath);
        setInputImage({
          ...res,
          previewUrl: scenario.sampleImagePath,
          label: scenario.labelEn,
        });
      } catch {
        setInputImage(null);
      }
    } else {
      setInputImage(null);
    }
  };

  const handleUseQueryFromOtherTab = async (queryMarathi: string, imagePath?: string) => {
    setActiveView("advisory");
    setSelectedScenarioId("");
    setTextQuery(queryMarathi);
    setInputAudio(null);
    resetOutputs();
    if (imagePath) {
      try {
        const res = await urlToBase64(imagePath);
        setInputImage({
          ...res,
          previewUrl: imagePath,
          label: "Knowledge Base Sample",
        });
      } catch {
        setInputImage(null);
      }
    } else {
      setInputImage(null);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleToggleRecording = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    setInputError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setMicStream(stream);
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setMicStream(null);
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        const url = URL.createObjectURL(blob);
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = reader.result as string;
          const base64 = dataUrl.split(",")[1] || "";
          setInputAudio({
            base64,
            mimeType: blob.type || "audio/webm",
            url,
            label: "Recorded Marathi Voice",
          });
          resetOutputs();
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setInputError(
        "Microphone access was denied or unavailable. You can upload audio or generate a sample farmer voice clip."
      );
    }
  };

  const handleSynthesizeSampleVoice = async () => {
    if (!textQuery.trim()) {
      setInputError("Enter Marathi text first to synthesize a sample farmer voice clip.");
      return;
    }
    setSynthesizingVoice(true);
    setInputError(null);
    try {
      const resp = await fetch("/api/pipeline/synthesize-sample", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: textQuery.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || "Could not synthesize sample voice.");
      }
      setInputAudio({
        base64: data.audioBase64,
        mimeType: data.mimeType || "audio/wav",
        url: `data:${data.mimeType || "audio/wav"};base64,${data.audioBase64}`,
        label: "Synthesized Farmer Voice (WAV)",
      });
      resetOutputs();
    } catch (err) {
      setInputError(err instanceof Error ? err.message : "Failed to synthesize sample voice.");
    } finally {
      setSynthesizingVoice(false);
    }
  };

  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const parsed = await fileToBase64(file);
    setInputAudio({
      base64: parsed.base64,
      mimeType: parsed.mimeType,
      url: parsed.dataUrl,
      label: file.name,
    });
    resetOutputs();
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const parsed = await fileToBase64(file);
    setInputImage({
      base64: parsed.base64,
      mimeType: parsed.mimeType,
      previewUrl: parsed.dataUrl,
      label: file.name,
    });
    resetOutputs();
  };

  // Single Consolidated Backend Call: runs Steps 1, 2, 3 & Voice synthesis on the server
  const handleGetAdvisory = async () => {
    if (!inputAudio && !textQuery.trim() && !inputImage) {
      setInputError("Provide voice audio, a crop photo, or a Marathi query to start.");
      return;
    }

    resetOutputs();
    setIsProcessing(true);

    try {
      const resp = await fetch("/api/advisory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioBase64: inputAudio?.base64,
          audioMimeType: inputAudio?.mimeType,
          textQuery: inputAudio ? undefined : textQuery.trim(),
          imageBase64: inputImage?.base64,
          imageMimeType: inputImage?.mimeType,
          voiceName,
          voiceDetailMode,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || "Could not process advisory request.");
      }

      const result = data as UnifiedAdvisoryResult;
      setAdvisory(result);
      setVoiceResult(result.voice);
      setVoiceError(result.voiceError || null);
      setTriageResult(result.triage);

      setTimeout(() => {
        resultSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 60);
    } catch (err) {
      setAdvisoryError(
        err instanceof Error ? err.message : "Failed to generate farmer advisory."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  // Regenerate voice audio cleanly if user changes voice speaker after receiving result
  const handleRegenerateVoice = async (selectedVoice = voiceName) => {
    if (!advisory?.solution.marathiReply) return;
    setRegeneratingVoice(true);
    setVoiceError(null);
    try {
      const resp = await fetch("/api/pipeline/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: advisory.solution.marathiReply,
          voiceName: selectedVoice,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Could not generate voice reply.");
      setVoiceResult(data as TtsResult);
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : "Voice synthesis failed.");
    } finally {
      setRegeneratingVoice(false);
    }
  };

  // Auto-play synthesized WAV when voiceResult arrives
  useEffect(() => {
    if (voiceResult?.audioBase64 && autoPlayAudio && replyAudioRef.current) {
      replyAudioRef.current.src = `data:${voiceResult.mimeType};base64,${voiceResult.audioBase64}`;
      replyAudioRef.current
        .play()
        .then(() => setIsPlayingReply(true))
        .catch(() => setIsPlayingReply(false));
    }
  }, [voiceResult, autoPlayAudio]);

  const togglePlayReply = () => {
    const audio = replyAudioRef.current;
    if (!audio || !voiceResult) return;
    if (!audio.src) {
      audio.src = `data:${voiceResult.mimeType};base64,${voiceResult.audioBase64}`;
    }
    if (audio.paused) {
      audio.play().then(() => setIsPlayingReply(true)).catch(() => {});
    } else {
      audio.pause();
      setIsPlayingReply(false);
    }
  };

  const handleRunTriage = async (): Promise<DecisionTriageResult | null> => {
    const queryText = (advisory?.queryMarathi || textQuery).trim();
    if (!queryText && !inputImage) {
      setTriageError("Provide Marathi query text or a crop photo first.");
      return null;
    }

    setTriageLoading(true);
    setTriageError(null);
    try {
      const resp = await fetch("/api/decisions/triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          queryText,
          imageBase64: inputImage?.base64,
          imageMimeType: inputImage?.mimeType,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Decision triage failed.");
      const parsed = data as DecisionTriageResult;
      setTriageResult(parsed);
      return parsed;
    } catch (err) {
      setTriageError(err instanceof Error ? err.message : "Could not score query triage.");
      return null;
    } finally {
      setTriageLoading(false);
    }
  };

  const handleSignIn = async () => {
    setAuthBusy(true);
    setFirebaseError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code || "";
      if (code !== "auth/popup-closed-by-user" && code !== "auth/cancelled-popup-request") {
        setFirebaseError(err instanceof Error ? err.message : "Google Sign-In failed.");
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
      setChatMessages([]);
    } catch (err) {
      setFirebaseError(err instanceof Error ? err.message : "Sign-out failed.");
    } finally {
      setAuthBusy(false);
    }
  };

  const mapTriageUrgency = (
    triage: DecisionTriageResult | null
  ): SavedAdvisoryRecord["urgencyLevel"] => {
    if (!triage) return "unassessed";
    const s = triage.severity.score;
    if (s >= 2.5) return "critical";
    if (s >= 1.5) return "high";
    if (s >= 0.75) return "moderate";
    return "low";
  };

  const handleSaveAdvisory = async () => {
    if (!advisory) return;
    if (!user) {
      await handleSignIn();
      return;
    }
    setSavingAdvisory(true);
    setFirebaseError(null);
    setSavedNotice(null);
    try {
      await saveAdvisoryToFirestore(user.uid, {
        queryMarathi: advisory.queryMarathi || textQuery.trim() || "Marathi farmer query",
        matchedTitleMr: advisory.topMatch?.titleMr || "कृषी सल्ला",
        matchedTitleEn: advisory.topMatch?.titleEn || "Agronomy Advisory",
        cosineSimilarity: advisory.topMatch?.similarity ?? 0,
        diagnosisMarathi: advisory.solution.diagnosisMarathi,
        marathiReply: advisory.solution.marathiReply,
        urgencyLevel: mapTriageUrgency(triageResult),
        department: triageResult?.department.choice || "other",
      });
      setSavedNotice("Saved to your advisories.");
    } catch (err) {
      setFirebaseError(err instanceof Error ? err.message : "Could not save advisory.");
    } finally {
      setSavingAdvisory(false);
    }
  };

  const handleDeleteSavedAdvisory = async (advisoryId: string) => {
    if (!user) return;
    try {
      await deleteAdvisoryFromFirestore(user.uid, advisoryId);
    } catch (err) {
      setFirebaseError(err instanceof Error ? err.message : "Could not delete advisory.");
    }
  };

  const handleAppendChatMessages = async (
    userMsg: ChatTurn,
    modelMsg: ChatTurn,
    persona: "agronomy" | "developer"
  ) => {
    if (!user) {
      setChatMessages((prev) => [...prev, userMsg, modelMsg]);
      return;
    }
    try {
      await saveChatMessageToFirestore(user.uid, "user", persona, userMsg.text);
      await saveChatMessageToFirestore(user.uid, "assistant", persona, modelMsg.text);
    } catch (err) {
      setFirebaseError(err instanceof Error ? err.message : "Could not save chat history.");
      setChatMessages((prev) => [...prev, userMsg, modelMsg]);
    }
  };

  const handleClearChat = async () => {
    setChatMessages([]);
    if (!user) return;
    try {
      await clearUserChatMessagesFromFirestore(user.uid);
    } catch (err) {
      setFirebaseError(err instanceof Error ? err.message : "Could not clear chat history.");
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1320px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveView("advisory");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            KrishiVani
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActiveView("advisory")}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                activeView === "advisory"
                  ? "text-slate-900 border-b-2 border-emerald-700"
                  : ""
              }`}
            >
              Farmer Advisory
            </button>
            <button
              type="button"
              onClick={() => setActiveView("live")}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                activeView === "live"
                  ? "text-slate-900 border-b-2 border-emerald-700"
                  : ""
              }`}
            >
              Live Studio
            </button>
            <button
              type="button"
              onClick={() => setActiveView("search")}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                activeView === "search"
                  ? "text-slate-900 border-b-2 border-emerald-700"
                  : ""
              }`}
            >
              Smart Match
            </button>
            <button
              type="button"
              onClick={() => setActiveView("advisor")}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                activeView === "advisor"
                  ? "text-slate-900 border-b-2 border-emerald-700"
                  : ""
              }`}
            >
              Advisor & Docs
            </button>
            <button
              type="button"
              onClick={() => setActiveView("library")}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                activeView === "library"
                  ? "text-slate-900 border-b-2 border-emerald-700"
                  : ""
              }`}
            >
              Knowledge Base
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            {!authReady ? (
              <span className="text-xs text-slate-400 whitespace-nowrap">Loading...</span>
            ) : user ? (
              <button
                type="button"
                onClick={handleSignOut}
                disabled={authBusy}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5 text-slate-500" />
                <span>{user.displayName ? `${user.displayName.split(" ")[0]} · Sign Out` : "Sign Out"}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                disabled={authBusy}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{authBusy ? "Signing in..." : "Sign In"}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-[1320px] w-full mx-auto px-6 py-8 space-y-8">
        {/* Intro & Workspace Toolbar */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-slate-200 pb-6">
          <div className="max-w-2xl">
            <div className="text-xs font-medium text-slate-500">
              शेतकरी आवाज व लेखी सल्लागार · Marathi Farmer Advisory
            </div>
            <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              Marathi Crop & Fertilizer Advisory — Text & Voice Answer
            </h1>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Ask a crop or fertilizer question by voice, text, or leaf photo. Speech recognition, Farm Knowledge Base matching, and agronomy planning run automatically on the backend and deliver your final answer in both written text and spoken Marathi WAV voice.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {/* Mobile view switcher */}
            <div className="flex md:hidden flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: "advisory", label: "Advisory" },
                  { id: "live", label: "Live Studio" },
                  { id: "search", label: "Smart Match" },
                  { id: "advisor", label: "Advisor & Docs" },
                  { id: "library", label: "Knowledge Base" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveView(tab.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    activeView === tab.id ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {activeView === "advisory" && (
              <>
                <label className="flex items-center gap-2 text-xs text-slate-600 bg-white border border-slate-200 rounded-lg px-3 h-9">
                  <span>Voice</span>
                  <select
                    value={voiceName}
                    onChange={(e) => {
                      const next = e.target.value as "Kore" | "Zephyr" | "Puck" | "Charon" | "Fenrir";
                      setVoiceName(next);
                      if (advisory) {
                        handleRegenerateVoice(next);
                      }
                    }}
                    className="bg-transparent font-medium text-slate-900 focus:outline-none"
                  >
                    <option value="Kore">Kore (Advisor)</option>
                    <option value="Zephyr">Zephyr (Clear)</option>
                    <option value="Puck">Puck (Warm)</option>
                    <option value="Charon">Charon (Calm)</option>
                    <option value="Fenrir">Fenrir (Deep)</option>
                  </select>
                </label>

                <label className="flex items-center gap-2 text-xs text-slate-600 bg-white border border-slate-200 rounded-lg px-3 h-9">
                  <span>Detail</span>
                  <select
                    value={voiceDetailMode}
                    onChange={(e) =>
                      setVoiceDetailMode(e.target.value as "detailed" | "concise")
                    }
                    className="bg-transparent font-medium text-slate-900 focus:outline-none"
                  >
                    <option value="detailed">Full Fertilizer & Advisory Details</option>
                    <option value="concise">Short Summary</option>
                  </select>
                </label>
              </>
            )}
          </div>
        </section>

        {firebaseError && (
          <div className="px-4 py-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between gap-3">
            <span className="truncate">{firebaseError}</span>
            <button
              type="button"
              onClick={() => setFirebaseError(null)}
              className="text-red-700 hover:text-red-900 shrink-0"
              aria-label="Dismiss sync notice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {activeView === "live" && <LiveStudioPanel />}

        {activeView === "search" && (
          <MultimodalSearchPanel onUseMatchInPipeline={handleUseQueryFromOtherTab} />
        )}

        {activeView === "advisor" && (
          <AdvisorDocsPanel
            chatMessages={chatMessages}
            onAppendChatMessages={handleAppendChatMessages}
            onClearChat={handleClearChat}
          />
        )}

        {activeView === "library" && (
          <KnowledgeLibrary onSelectForPipeline={handleUseQueryFromOtherTab} />
        )}

        {activeView === "advisory" && (
          <div className="space-y-8">
            {/* Farmer Query Input Studio */}
            <section className="border border-slate-200 rounded-xl bg-white p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Ask Your Question (शेतकऱ्याचा प्रश्न)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Speak in Marathi, simulate a farmer voice clip, type your crop or fertilizer question, or attach a crop photo.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {FARMER_SCENARIOS.map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => handleSelectScenario(sc.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                        selectedScenarioId === sc.id
                          ? "bg-emerald-50 border-emerald-700 text-emerald-900"
                          : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {sc.labelMr}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                {/* Audio Input Column */}
                <div className="lg:col-span-5 flex flex-col justify-between bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                      <span>Voice Input (मराठी आवाज)</span>
                      <span className="text-slate-500">
                        {inputAudio ? inputAudio.label : "Optional"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleToggleRecording}
                        className={`h-10 px-4 text-xs font-semibold rounded-lg flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                          isRecording
                            ? "bg-red-600 text-white hover:bg-red-700"
                            : "bg-slate-900 text-white hover:bg-slate-800"
                        }`}
                      >
                        {isRecording ? (
                          <>
                            <Square className="w-3.5 h-3.5 fill-current" />
                            <span>Stop Recording</span>
                          </>
                        ) : (
                          <>
                            <Mic className="w-3.5 h-3.5" />
                            <span>Record Voice</span>
                          </>
                        )}
                      </button>

                      <input
                        ref={audioFileInputRef}
                        type="file"
                        accept="audio/*"
                        onChange={handleAudioUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => audioFileInputRef.current?.click()}
                        className="h-10 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Upload className="w-3.5 h-3.5 text-slate-500" />
                        <span>Upload Audio</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleSynthesizeSampleVoice}
                        disabled={synthesizingVoice || !textQuery.trim()}
                        className="h-10 px-3.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 disabled:opacity-50 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        {synthesizingVoice ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Synthesizing...</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Simulate Farmer Audio</span>
                          </>
                        )}
                      </button>
                    </div>

                    {isRecording && (
                      <div className="pt-1 flex items-center gap-3">
                        <span className="inline-block w-2 h-2 rounded-full bg-red-600 animate-pulse shrink-0" />
                        <LiveMicVisualizer stream={micStream} isRecording={isRecording} />
                        <span className="text-xs text-red-700 font-medium whitespace-nowrap">
                          Listening
                        </span>
                      </div>
                    )}
                  </div>

                  {inputAudio ? (
                    <div className="pt-2 border-t border-slate-200 space-y-2">
                      <div className="flex items-center justify-between text-xs text-slate-600">
                        <span className="font-medium text-slate-800 truncate">
                          {inputAudio.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => setInputAudio(null)}
                          className="text-slate-500 hover:text-slate-800 flex items-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Clear</span>
                        </button>
                      </div>
                      <audio controls src={inputAudio.url} className="w-full h-9" />
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 leading-relaxed pt-2 border-t border-slate-200">
                      Record your voice directly, upload an audio file, or click{" "}
                      <span className="font-medium text-slate-700">Simulate Farmer Audio</span> to convert the Marathi question into speech before submitting.
                    </p>
                  )}
                </div>

                {/* Text & Crop Photo Column */}
                <div className="lg:col-span-7 flex flex-col justify-between space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 flex-1">
                    <div className="sm:col-span-8 flex flex-col">
                      <label
                        htmlFor="marathi-query-input"
                        className="text-xs font-medium text-slate-700 mb-1.5"
                      >
                        Marathi Query Text (लिहिलेला प्रश्न)
                      </label>
                      <textarea
                        id="marathi-query-input"
                        value={textQuery}
                        onChange={(e) => {
                          setTextQuery(e.target.value);
                          setSelectedScenarioId("");
                        }}
                        rows={4}
                        placeholder="उदा. माझ्या कापसाच्या झाडावर बोंडअळी पडली आहे, कोणती फवारणी व खते वापरावीत?"
                        className="flex-1 w-full p-3.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-emerald-700 resize-none leading-relaxed"
                      />
                    </div>

                    <div className="sm:col-span-4 flex flex-col">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-medium text-slate-700">Crop Photo</span>
                        <input
                          ref={imageFileInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleImageUpload}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => imageFileInputRef.current?.click()}
                          className="text-xs font-medium text-emerald-700 hover:text-emerald-800"
                        >
                          Upload
                        </button>
                      </div>

                      {inputImage ? (
                        <div className="relative flex-1 min-h-[120px] rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                          <img
                            src={inputImage.previewUrl}
                            alt={inputImage.label}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => setInputImage(null)}
                            aria-label="Remove crop photo"
                            className="absolute top-2 right-2 p-1 rounded-md bg-white/90 text-slate-700 hover:text-slate-900 shadow-sm"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => imageFileInputRef.current?.click()}
                          className="flex-1 min-h-[120px] rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 flex flex-col items-center justify-center p-3 text-center transition-colors"
                        >
                          <ImagePlus className="w-5 h-5 text-slate-400 mb-1.5" />
                          <span className="text-xs font-medium text-slate-600">
                            Attach Leaf/Pest Photo
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {inputError && (
                    <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                      {inputError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                    <div className="flex items-center gap-4 text-xs text-slate-500">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={autoPlayAudio}
                          onChange={(e) => setAutoPlayAudio(e.target.checked)}
                          className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-700"
                        />
                        <span>Auto-play Marathi voice answer</span>
                      </label>
                      {advisory && (
                        <span className="font-mono tabular-nums text-slate-700">
                          Completed in {advisory.totalDurationMs} ms
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={resetOutputs}
                        className="h-10 px-3.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleGetAdvisory}
                        disabled={isProcessing}
                        className="h-10 px-5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                      >
                        {isProcessing ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Preparing Advisory...</span>
                          </>
                        ) : (
                          <>
                            <span>Get Advisory (Text & Voice)</span>
                            <ArrowRight className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <audio
              ref={replyAudioRef}
              onPlay={() => setIsPlayingReply(true)}
              onPause={() => setIsPlayingReply(false)}
              onEnded={() => setIsPlayingReply(false)}
              className="hidden"
            />

            {advisoryError && (
              <div className="px-4 py-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
                {advisoryError}
              </div>
            )}

            {isProcessing && (
              <section className="border border-slate-200 rounded-xl bg-white p-6 space-y-4">
                <div className="flex items-center gap-2.5 text-sm font-medium text-emerald-800">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    Processing speech, knowledge matching, fertilizer guidance, and Marathi voice synthesis on server...
                  </span>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-5 h-36 rounded-lg bg-slate-50 animate-pulse" />
                  <div className="lg:col-span-7 h-36 rounded-lg bg-slate-50 animate-pulse" />
                </div>
              </section>
            )}

            {/* Final Result Only — Displayed in Both Voice & Text Methods */}
            {advisory && !isProcessing && (
              <section
                ref={resultSectionRef}
                className="border border-emerald-700/40 rounded-xl bg-white p-6 space-y-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                  <div>
                    <div className="text-xs text-slate-500">
                      Final Farmer Advisory · Text & Voice Answer
                      {advisory.topMatch && (
                        <>
                          {" · "}Matched: <span className="font-medium text-slate-700">{advisory.topMatch.titleMr}</span>
                        </>
                      )}
                    </div>
                    <h2 className="mt-0.5 font-display text-lg font-semibold text-slate-900">
                      {advisory.solution.diagnosisMarathi}
                    </h2>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleSaveAdvisory}
                      disabled={savingAdvisory}
                      className="h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5"
                    >
                      <Bookmark className="w-3.5 h-3.5 text-emerald-700" />
                      <span>
                        {savingAdvisory
                          ? "Saving..."
                          : user
                          ? "Save Advisory"
                          : "Sign In to Save"}
                      </span>
                    </button>
                    {savedNotice && (
                      <span className="text-xs font-medium text-emerald-700">{savedNotice}</span>
                    )}
                  </div>
                </div>

                {/* Method 1: Voice Answer (आवाज उत्तर) */}
                <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-sm font-semibold text-emerald-950">
                      <Volume2 className="w-4 h-4 text-emerald-700" />
                      <span>Voice Answer (आवाज उत्तर)</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-slate-600">
                      {voiceResult && (
                        <span className="font-mono tabular-nums">
                          {voiceResult.voiceName} · 24 kHz WAV · {voiceResult.durationMs} ms
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRegenerateVoice()}
                        disabled={regeneratingVoice}
                        className="h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md inline-flex items-center gap-1.5"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${regeneratingVoice ? "animate-spin" : ""}`} />
                        <span>{regeneratingVoice ? "Generating..." : "Regenerate Voice"}</span>
                      </button>
                    </div>
                  </div>

                  {voiceError && (
                    <div className="px-3 py-2 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
                      {voiceError}
                    </div>
                  )}

                  {voiceResult ? (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
                      <div className="flex items-center gap-3.5">
                        <button
                          type="button"
                          onClick={togglePlayReply}
                          className="w-12 h-12 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white flex items-center justify-center shrink-0 transition-colors"
                          aria-label={isPlayingReply ? "Pause Marathi advisory audio" : "Play Marathi advisory audio"}
                        >
                          {isPlayingReply ? (
                            <Pause className="w-5 h-5" />
                          ) : (
                            <Play className="w-5 h-5 ml-0.5" />
                          )}
                        </button>
                        <div>
                          <div className="text-sm font-medium text-slate-900">
                            {isPlayingReply ? "Playing complete Marathi advisory..." : "Tap to listen to complete Marathi advice & fertilizer doses"}
                          </div>
                          <div className="text-xs text-slate-600 mt-0.5">
                            Includes problem diagnosis, fertilizer usage, dosages, spray steps & precautions
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <audio
                          controls
                          src={`data:${voiceResult.mimeType};base64,${voiceResult.audioBase64}`}
                          className="h-9 max-w-[260px]"
                        />
                        <a
                          href={`data:${voiceResult.mimeType};base64,${voiceResult.audioBase64}`}
                          download="krishivani-marathi-advisory.wav"
                          className="h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download WAV</span>
                        </a>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600">
                      Voice audio is currently unavailable for this reply. Read the complete written advisory below or click Regenerate Voice.
                    </p>
                  )}
                </div>

                {/* Method 2: Text Answer (लेखी सल्ला व खत वापर) */}
                <div className="space-y-5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <FileText className="w-4 h-4 text-emerald-700" />
                    <span>Written Text Answer (लेखी सल्ला व खत मार्गदर्शन)</span>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 space-y-4">
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
                        <div className="text-xs font-medium text-slate-500">
                          Complete Marathi Advisory (संपूर्ण मराठी सल्ला)
                        </div>
                        <p className="text-base font-medium text-slate-900 leading-relaxed">
                          {advisory.solution.marathiReply}
                        </p>
                      </div>

                      <div className="text-xs text-slate-600 leading-relaxed space-y-1">
                        <div>
                          <span className="font-medium text-slate-800">Query Understood: </span>
                          {advisory.queryMarathi}
                        </div>
                        {advisory.visualObservationMr && (
                          <div>
                            <span className="font-medium text-slate-800">Crop Photo Note: </span>
                            {advisory.visualObservationMr}
                          </div>
                        )}
                        <div>
                          <span className="font-medium text-slate-800">English Summary: </span>
                          {advisory.solution.englishSummary}
                        </div>
                      </div>
                    </div>

                    <div className="lg:col-span-5 space-y-3 bg-slate-50/70 border border-slate-200 rounded-lg p-4">
                      <div className="text-xs font-semibold text-slate-700">
                        Field Action Steps (प्रत्यक्ष उपाय व फवारणी)
                      </div>
                      <ol className="space-y-2.5 text-sm text-slate-800">
                        {advisory.solution.actionSteps.map((stepText, idx) => (
                          <li key={idx} className="flex items-start gap-2.5">
                            <span className="font-mono tabular-nums text-xs font-semibold text-emerald-700 mt-0.5">
                              0{idx + 1}.
                            </span>
                            <span className="leading-relaxed">{stepText}</span>
                          </li>
                        ))}
                      </ol>
                      <div className="pt-2.5 border-t border-slate-200 text-xs text-slate-700 leading-relaxed">
                        <span className="font-semibold text-slate-900">काळजी (Precaution): </span>
                        {advisory.solution.precautions}
                      </div>
                    </div>
                  </div>

                  {advisory.solution.fertilizerRecommendations &&
                    advisory.solution.fertilizerRecommendations.length > 0 && (
                      <div className="border border-slate-200 rounded-lg overflow-hidden">
                        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-800">
                            Fertilizer Usage & Nutrient Schedule (खतांचा वापर व प्रमाण)
                          </span>
                          <span className="text-xs text-slate-500 font-mono tabular-nums">
                            {advisory.solution.fertilizerRecommendations.length} stages
                          </span>
                        </div>
                        <div className="divide-y divide-slate-200">
                          {advisory.solution.fertilizerRecommendations.map((fert, idx) => {
                            const isStageSelected = selectedFertilizerStage === idx;
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() =>
                                  setSelectedFertilizerStage(isStageSelected ? null : idx)
                                }
                                className={`w-full text-left px-4 py-3 grid grid-cols-1 md:grid-cols-12 gap-2 text-xs transition-colors cursor-pointer ${
                                  isStageSelected
                                    ? "bg-emerald-50/70"
                                    : "bg-white hover:bg-slate-50/70"
                                }`}
                              >
                                <div className="md:col-span-3 font-medium text-slate-800">
                                  {fert.stageMr}
                                </div>
                                <div className="md:col-span-3 font-semibold text-emerald-800">
                                  {fert.fertilizerNameMr}
                                </div>
                                <div className="md:col-span-3 text-slate-900">
                                  {fert.dosageMr}
                                </div>
                                <div className="md:col-span-3 text-slate-600">
                                  {fert.applicationMethodMr}
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        <FertilizerCalendarHeatmap
                          recommendations={advisory.solution.fertilizerRecommendations}
                          selectedStageIndex={selectedFertilizerStage}
                          onSelectStage={setSelectedFertilizerStage}
                        />
                      </div>
                    )}
                </div>
              </section>
            )}

            {/* Calibrated Decision Triage */}
            <DecisionTriageCard
              triage={triageResult}
              loading={triageLoading}
              error={triageError}
              onRunTriage={handleRunTriage}
            />

            {/* Saved Advisories History (Firestore) */}
            <section className="border border-slate-200 rounded-xl bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Saved Farmer Advisories (जतन केलेले सल्ले)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {user
                      ? `Synced privately to your account (${savedAdvisories.length} saved records).`
                      : "Sign in with Google to persist advisory records and chat history across sessions."}
                  </p>
                </div>
                {!user && (
                  <button
                    type="button"
                    onClick={handleSignIn}
                    disabled={authBusy}
                    className="h-9 px-3.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center gap-1.5"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Sign In with Google</span>
                  </button>
                )}
              </div>

              {user && savedAdvisories.length === 0 && (
                <p className="text-sm text-slate-500">
                  No saved advisories yet. Submit a query and click Save Advisory to store a record.
                </p>
              )}

              {user && savedAdvisories.length > 0 && (
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
                  {savedAdvisories.map((item) => (
                    <div
                      key={item.id}
                      className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-medium text-slate-800">{item.matchedTitleMr}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            sim {item.cosineSimilarity.toFixed(3)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{item.department}</span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{item.urgencyLevel}</span>
                        </div>
                        <p className="text-sm font-medium text-slate-900 line-clamp-1">
                          {item.queryMarathi}
                        </p>
                        <p className="text-xs text-slate-600 line-clamp-2">{item.marathiReply}</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleUseQueryFromOtherTab(item.queryMarathi)}
                          className="h-8 px-3 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-md whitespace-nowrap"
                        >
                          Load Query
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSavedAdvisory(item.id)}
                          aria-label="Delete saved advisory"
                          className="h-8 px-2.5 text-xs text-slate-500 hover:text-red-700 border border-slate-200 rounded-md"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-[1320px] mx-auto px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>KrishiVani · Marathi Farmer Advisory</span>
          <span>Text & Spoken Marathi Voice Answers</span>
        </div>
      </footer>
    </div>
  );
}
