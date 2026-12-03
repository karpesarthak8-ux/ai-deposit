export interface KnowledgeEntry {
  id: string;
  cropMr: string;
  cropEn: string;
  titleMr: string;
  titleEn: string;
  category: "Pest" | "Disease" | "Nutrition" | "Irrigation" | "Advisory";
  season: string;
  symptomsMr: string;
  symptomsEn: string;
  solutionMr: string;
  dosageMr: string;
  precautionMr: string;
  fertilizerGuideMr?: string;
  imagePath?: string;
}

export interface RankedKnowledgeMatch {
  entry: KnowledgeEntry;
  similarity: number;
  rank: number;
  matchedModalities: string[];
}

export interface TranscribeResult {
  transcriptMarathi: string;
  detectedMode: "audio" | "text" | "image+text" | "image";
  visualObservationMr?: string;
  durationMs: number;
  modelUsed: string;
}

export interface SearchResult {
  matches: RankedKnowledgeMatch[];
  queryDimensions: number;
  indexedCount: number;
  durationMs: number;
  modelUsed: string;
}

export interface FertilizerRecommendation {
  stageMr: string;
  fertilizerNameMr: string;
  dosageMr: string;
  applicationMethodMr: string;
  startDay?: number;
  endDay?: number;
  priorityLevel?: number;
}

export interface SolveResult {
  diagnosisMarathi: string;
  marathiReply: string;
  actionSteps: string[];
  fertilizerRecommendations?: FertilizerRecommendation[];
  precautions: string;
  englishSummary: string;
  voiceDetailMode?: "detailed" | "concise";
  durationMs: number;
  modelUsed: string;
}

export interface TtsResult {
  audioBase64: string;
  mimeType: string;
  voiceName: string;
  durationMs: number;
  modelUsed: string;
}

export interface UnifiedAdvisoryResult {
  queryMarathi: string;
  detectedMode: "audio" | "text" | "image+text" | "image";
  visualObservationMr?: string;
  topMatch: {
    id: string;
    titleMr: string;
    titleEn: string;
    cropMr: string;
    similarity: number;
  } | null;
  solution: SolveResult;
  voice: TtsResult | null;
  voiceError?: string;
  triage: DecisionTriageResult | null;
  totalDurationMs: number;
}

export interface DecisionTriageResult {
  isUrgent: {
    probability: number;
    confidence: number;
    label: boolean;
  };
  department: {
    choice: string;
    confidence: number;
    probabilities: Record<string, number>;
  };
  severity: {
    score: number;
    normalized: number;
    topLevelLabel: string;
    confidence: number;
    legend: Record<string, string>;
    probabilities: Record<string, number>;
  };
  durationMs: number;
  modelUsed: string;
}

export interface DocumentAnalysisResult {
  fileName: string;
  summary: string;
  keyPoints: string[];
  extractedItems: Array<{ label: string; value: string }>;
  answer: string;
  durationMs: number;
  modelUsed: string;
}

export interface ChatTurn {
  id: string;
  role: "user" | "model";
  text: string;
  modelUsed?: string;
  citations?: Array<{ title: string; uri: string }>;
  durationMs?: number;
}

export interface SavedAdvisoryRecord {
  id: string;
  userId: string;
  queryMarathi: string;
  matchedTitleMr: string;
  matchedTitleEn: string;
  cosineSimilarity: number;
  diagnosisMarathi: string;
  marathiReply: string;
  urgencyLevel: "low" | "moderate" | "high" | "critical" | "unassessed";
  department: string;
  createdAtMs: number;
}

export type PipelineStepId = "input" | "stt" | "kb" | "solve" | "tts";

export type StepStatus = "idle" | "running" | "completed" | "error";

export interface FarmerScenario {
  id: string;
  labelMr: string;
  labelEn: string;
  crop: string;
  queryMarathi: string;
  sampleImagePath?: string;
}
