import { useRef, useState } from "react";
import {
  Search,
  ImagePlus,
  Mic,
  Square,
  X,
  Loader2,
  Sprout,
  ArrowUpRight,
} from "lucide-react";
import type { RankedKnowledgeMatch, SearchResult } from "../lib/types.ts";
import { FARMER_SCENARIOS } from "../data/knowledgeBase.ts";

interface MultimodalSearchPanelProps {
  onUseMatchInPipeline: (queryMarathi: string, imagePath?: string) => void;
}

async function urlToBase64Jpeg(imageUrl: string): Promise<{ base64: string; mimeType: string }> {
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

function fileToBase64(file: File): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = reader.result as string;
      const base64 = dataUrl.split(",")[1] || "";
      resolve({
        base64,
        mimeType: file.type || "application/octet-stream",
        previewUrl: dataUrl,
      });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function MultimodalSearchPanel({ onUseMatchInPipeline }: MultimodalSearchPanelProps) {
  const [queryText, setQueryText] = useState("कांद्याच्या पातीवर जांभळे डाग पडले आहेत");
  const [imageData, setImageData] = useState<{
    base64: string;
    mimeType: string;
    previewUrl: string;
    label: string;
  } | null>(null);
  const [audioData, setAudioData] = useState<{
    base64: string;
    mimeType: string;
    label: string;
  } | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [selectedMatch, setSelectedMatch] = useState<RankedKnowledgeMatch | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const handleAttachSampleImage = async (path: string, label: string) => {
    setError(null);
    try {
      const converted = await urlToBase64Jpeg(path);
      setImageData({
        ...converted,
        previewUrl: path,
        label,
      });
    } catch {
      setError("Could not load sample crop photo.");
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    const parsed = await fileToBase64(file);
    setImageData({
      base64: parsed.base64,
      mimeType: parsed.mimeType,
      previewUrl: parsed.previewUrl,
      label: file.name,
    });
  };

  const toggleRecording = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = reader.result as string;
          const base64 = dataUrl.split(",")[1] || "";
          setAudioData({
            base64,
            mimeType: blob.type || "audio/webm",
            label: "Recorded voice query",
          });
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setError("Microphone access was denied or unavailable.");
    }
  };

  const runMultimodalSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!queryText.trim() && !imageData && !audioData) {
      setError("Enter Marathi or English symptoms, attach a crop photo, or record audio.");
      return;
    }
    setSearching(true);
    setError(null);
    try {
      const resp = await fetch("/api/pipeline/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          queryText: queryText.trim() || undefined,
          imageBase64: imageData?.base64,
          imageMimeType: imageData?.mimeType,
          audioBase64: audioData?.base64,
          audioMimeType: audioData?.mimeType,
          topK: 12,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || "Embedding search failed.");
      }
      setResult(data as SearchResult);
      setSelectedMatch((data as SearchResult).matches[0] || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run embedding search.");
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border border-slate-200 rounded-xl bg-white p-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Multimodal Farm Knowledge Search
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Rank all 12 Maharashtra agronomy entries by cosine similarity using server-side{" "}
              <span className="font-mono text-xs text-slate-800">gemini-embedding-2</span> across text, crop photos, and voice audio.
            </p>
          </div>
          {result && (
            <div className="flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums shrink-0">
              <span>{result.queryDimensions}-d vector</span>
              <span aria-hidden="true">·</span>
              <span>{result.indexedCount} indexed</span>
              <span aria-hidden="true">·</span>
              <span>{result.durationMs} ms</span>
            </div>
          )}
        </div>

        <form onSubmit={runMultimodalSearch} className="mt-4 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Search symptoms in Marathi or English (e.g., कापसाची बोंडे पोखरली, yellow mosaic, drip fertigation)..."
                className="w-full h-11 pl-10 pr-4 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-700 focus:bg-white transition-colors"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="h-11 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <ImagePlus className="w-4 h-4 text-slate-500" />
                <span>Add Crop Photo</span>
              </button>

              <button
                type="button"
                onClick={toggleRecording}
                className={`h-11 px-4 text-sm font-medium rounded-lg border flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                  isRecording
                    ? "bg-red-50 text-red-700 border-red-200"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                {isRecording ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Stop Audio</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4 text-slate-500" />
                    <span>Voice Query</span>
                  </>
                )}
              </button>

              <button
                type="submit"
                disabled={searching}
                className="h-11 px-5 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
              >
                {searching ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Matching</span>
                  </>
                ) : (
                  <span>Rank Matches</span>
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="text-slate-500">Test with sample crop photos:</span>
              {FARMER_SCENARIOS.filter((s) => s.sampleImagePath).map((scenario) => (
                <button
                  key={scenario.id}
                  type="button"
                  onClick={() =>
                    handleAttachSampleImage(scenario.sampleImagePath!, scenario.labelEn)
                  }
                  className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                >
                  {scenario.labelEn}
                </button>
              ))}
            </div>

            {(imageData || audioData) && (
              <div className="flex items-center gap-3 text-xs text-slate-700">
                {imageData && (
                  <span className="flex items-center gap-1.5 bg-slate-100 px-2.5 py-1 rounded-md">
                    <img
                      src={imageData.previewUrl}
                      alt={imageData.label}
                      referrerPolicy="no-referrer"
                      className="w-4 h-4 rounded object-cover"
                    />
                    <span className="max-w-[140px] truncate">{imageData.label}</span>
                    <button
                      type="button"
                      onClick={() => setImageData(null)}
                      aria-label="Remove attached photo"
                      className="text-slate-400 hover:text-slate-700"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                )}
                {audioData && (
                  <span className="flex items-center gap-1.5 bg-slate-100 px-2.5 py-1 rounded-md">
                    <Mic className="w-3.5 h-3.5 text-emerald-700" />
                    <span>{audioData.label}</span>
                    <button
                      type="button"
                      onClick={() => setAudioData(null)}
                      aria-label="Remove recorded audio"
                      className="text-slate-400 hover:text-slate-700"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                )}
              </div>
            )}
          </div>
        </form>

        {error && (
          <div className="mt-4 px-4 py-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
            {error}
          </div>
        )}
      </div>

      {result ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 border border-slate-200 rounded-xl bg-white overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-semibold text-sm text-slate-900">
                Cosine Similarity Ranking
              </h3>
              <span className="text-xs text-slate-500 tabular-nums">
                Top {result.matches.length} Knowledge Base entries
              </span>
            </div>

            <div className="divide-y divide-slate-200">
              {result.matches.map((match) => {
                const isSelected = selectedMatch?.entry.id === match.entry.id;
                const pct = Math.max(0, Math.min(100, match.similarity * 100));
                return (
                  <button
                    key={match.entry.id}
                    type="button"
                    onClick={() => setSelectedMatch(match)}
                    className={`w-full text-left px-5 py-3.5 transition-colors flex items-center justify-between gap-4 ${
                      isSelected ? "bg-emerald-50/60" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono tabular-nums text-slate-700 font-medium">
                          #{match.rank}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{match.entry.cropMr} ({match.entry.cropEn})</span>
                        <span aria-hidden="true">·</span>
                        <span>{match.entry.category}</span>
                      </div>
                      <div className="mt-0.5 font-medium text-sm text-slate-900 truncate">
                        {match.entry.titleMr}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {match.entry.titleEn}
                      </div>
                    </div>

                    <div className="w-28 shrink-0 text-right">
                      <div className="font-mono tabular-nums text-sm font-semibold text-slate-900">
                        {match.similarity.toFixed(4)}
                      </div>
                      <div className="mt-1.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-600 rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 border border-slate-200 rounded-xl bg-white p-5">
            {selectedMatch ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    {selectedMatch.entry.cropMr} · {selectedMatch.entry.season}
                  </span>
                  <span className="font-mono tabular-nums text-emerald-700 font-medium">
                    Cosine {selectedMatch.similarity.toFixed(4)}
                  </span>
                </div>

                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    {selectedMatch.entry.titleMr}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {selectedMatch.entry.titleEn}
                  </p>
                </div>

                {selectedMatch.entry.imagePath ? (
                  <img
                    src={selectedMatch.entry.imagePath}
                    alt={selectedMatch.entry.titleEn}
                    referrerPolicy="no-referrer"
                    className="w-full aspect-[4/3] object-cover rounded-lg border border-slate-200"
                  />
                ) : (
                  <div className="w-full aspect-[4/3] rounded-lg bg-slate-50 border border-slate-200 flex flex-col items-center justify-center p-4 text-center">
                    <Sprout className="w-7 h-7 text-emerald-700 mb-2" />
                    <span className="text-sm font-medium text-slate-800">
                      {selectedMatch.entry.cropMr} · {selectedMatch.entry.category}
                    </span>
                    <span className="text-xs text-slate-500 mt-1">
                      Textual agronomy advisory record
                    </span>
                  </div>
                )}

                <div className="space-y-3 text-sm border-t border-slate-200 pt-4">
                  <div>
                    <div className="text-xs font-medium text-slate-500">Symptoms (लक्षणे)</div>
                    <p className="mt-1 text-slate-800 leading-relaxed">
                      {selectedMatch.entry.symptomsMr}
                    </p>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Recommended Solution (उपाय)</div>
                    <p className="mt-1 text-slate-800 leading-relaxed">
                      {selectedMatch.entry.solutionMr}
                    </p>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Dosage (प्रमाण)</div>
                    <p className="mt-1 text-slate-800 leading-relaxed">
                      {selectedMatch.entry.dosageMr}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onUseMatchInPipeline(
                      selectedMatch.entry.symptomsMr,
                      selectedMatch.entry.imagePath
                    )
                  }
                  className="w-full h-10 px-4 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Run Full 4-Step Voice Pipeline with This Case</span>
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="border border-slate-200 rounded-xl bg-white p-10 text-center">
          <Sprout className="w-8 h-8 text-emerald-700 mx-auto mb-3" />
          <h3 className="font-display text-base font-semibold text-slate-900">
            Ready for Multimodal Semantic Matching
          </h3>
          <p className="mt-1 text-sm text-slate-600 max-w-lg mx-auto">
            Enter a Marathi or English query, attach a crop photo, or record voice audio above and click{" "}
            <span className="font-medium text-slate-900">Rank Matches</span> to inspect live cosine similarity scores from{" "}
            <span className="font-mono text-xs">gemini-embedding-2</span>.
          </p>
        </div>
      )}
    </div>
  );
}
