import { useRef, useState } from "react";
import { Sprout, ArrowUpRight, Volume2, Loader2, Square } from "lucide-react";
import { FARM_KNOWLEDGE_BASE } from "../data/knowledgeBase.ts";
import type { KnowledgeEntry } from "../lib/types.ts";

interface KnowledgeLibraryProps {
  onSelectForPipeline: (queryMarathi: string, imagePath?: string) => void;
}

const CATEGORIES: Array<"All" | KnowledgeEntry["category"]> = [
  "All",
  "Nutrition",
  "Irrigation",
  "Pest",
  "Disease",
  "Advisory",
];

function buildFullEntrySpeechScript(entry: KnowledgeEntry): string {
  return [
    `${entry.cropMr} पिकासाठी सल्ला: ${entry.titleMr}.`,
    `लक्षणे: ${entry.symptomsMr}`,
    `संपूर्ण उपाय: ${entry.solutionMr}`,
    `अचूक प्रमाण व मात्रा: ${entry.dosageMr}`,
    entry.fertilizerGuideMr ? `खत व्यवस्थापन सल्ला: ${entry.fertilizerGuideMr}` : "",
    `महत्त्वाची काळजी: ${entry.precautionMr}`,
  ]
    .filter(Boolean)
    .join(" ");
}

export function KnowledgeLibrary({ onSelectForPipeline }: KnowledgeLibraryProps) {
  const [filter, setFilter] = useState<"All" | KnowledgeEntry["category"]>("All");
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const visibleEntries =
    filter === "All"
      ? FARM_KNOWLEDGE_BASE
      : FARM_KNOWLEDGE_BASE.filter((item) => item.category === filter);

  const stopCardAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setSpeakingId(null);
  };

  const handleSpeakAdvisory = async (entry: KnowledgeEntry) => {
    if (speakingId === entry.id) {
      stopCardAudio();
      return;
    }
    stopCardAudio();
    setAudioError(null);
    setLoadingAudioId(entry.id);

    try {
      const script = buildFullEntrySpeechScript(entry);
      const resp = await fetch("/api/pipeline/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: script, voiceName: "Kore" }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || "Could not synthesize voice advisory.");
      }

      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      audioRef.current.src = `data:${data.mimeType || "audio/wav"};base64,${data.audioBase64}`;
      audioRef.current.onended = () => setSpeakingId(null);
      audioRef.current.onpause = () => setSpeakingId(null);
      await audioRef.current.play();
      setSpeakingId(entry.id);
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : "Voice playback failed.");
      setSpeakingId(null);
    } finally {
      setLoadingAudioId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Maharashtra Farm & Fertilizer Knowledge Base
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Curated Marathi crop protection, balanced NPK fertilizer schedules, and bio-nutrition advisories indexed with{" "}
            <span className="font-mono text-xs text-slate-800">gemini-embedding-2</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filter === cat
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {cat === "Nutrition" ? "Fertilizers & Nutrition" : cat}
            </button>
          ))}
        </div>
      </div>

      {audioError && (
        <div className="px-4 py-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
          {audioError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {visibleEntries.map((entry) => {
          const isSpeaking = speakingId === entry.id;
          const isLoading = loadingAudioId === entry.id;
          return (
            <article
              key={entry.id}
              className="border border-slate-200 rounded-xl bg-white overflow-hidden flex flex-col justify-between"
            >
              <div>
                {entry.imagePath ? (
                  <img
                    src={entry.imagePath}
                    alt={entry.titleEn}
                    referrerPolicy="no-referrer"
                    className="w-full aspect-[4/3] object-cover border-b border-slate-200"
                  />
                ) : (
                  <div className="w-full aspect-[4/3] bg-slate-50 border-b border-slate-200 flex flex-col items-center justify-center p-5 text-center">
                    <Sprout className="w-7 h-7 text-emerald-700 mb-2" />
                    <div className="font-display font-semibold text-base text-slate-800">
                      {entry.cropMr}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {entry.cropEn} · {entry.category}
                    </div>
                  </div>
                )}

                <div className="p-5 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>{entry.cropMr} ({entry.cropEn})</span>
                    <span aria-hidden="true">·</span>
                    <span>{entry.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{entry.season}</span>
                  </div>

                  <h3 className="font-display font-semibold text-base text-slate-900 leading-snug">
                    {entry.titleMr}
                  </h3>
                  <p className="text-xs text-slate-500">{entry.titleEn}</p>

                  <p className="text-sm text-slate-700 leading-relaxed">
                    {entry.solutionMr}
                  </p>

                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5 text-xs text-slate-700">
                    <div>
                      <span className="font-semibold text-slate-900">प्रमाण: </span>
                      {entry.dosageMr}
                    </div>
                    {entry.fertilizerGuideMr && (
                      <div>
                        <span className="font-semibold text-slate-900">खत सल्ला: </span>
                        {entry.fertilizerGuideMr}
                      </div>
                    )}
                    <div>
                      <span className="font-semibold text-slate-900">काळजी: </span>
                      {entry.precautionMr}
                    </div>
                  </div>
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/50 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleSpeakAdvisory(entry)}
                  disabled={isLoading}
                  className={`h-8 px-3 text-xs font-medium rounded-md border inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                    isSpeaking
                      ? "bg-red-50 border-red-200 text-red-700"
                      : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Preparing...</span>
                    </>
                  ) : isSpeaking ? (
                    <>
                      <Square className="w-3 h-3 fill-current" />
                      <span>Stop Voice</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Speak Full Details</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onSelectForPipeline(
                      `${entry.titleMr}: ${entry.symptomsMr}`,
                      entry.imagePath
                    )
                  }
                  className="text-xs font-medium text-emerald-700 hover:text-emerald-800 flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <span>Run in Pipeline</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
