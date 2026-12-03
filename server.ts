import dotenv from "dotenv";
dotenv.config();

import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import type { Request, Response } from "express";
import { WebSocketServer, type WebSocket } from "ws";
import { createServer as createViteServer } from "vite";
import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  Type,
  type LiveServerMessage,
} from "@google/genai";
import { FARM_KNOWLEDGE_BASE } from "./src/data/knowledgeBase.ts";
import type { KnowledgeEntry } from "./src/lib/types.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getAiClients() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
  const ttsAi = new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
  return { ai, ttsAi };
}

const clients = getAiClients();

interface IndexedKbEntry {
  entry: KnowledgeEntry;
  textVector: number[];
  imageVector?: number[];
  fusedVector?: number[];
  modalities: string[];
}

let kbIndexCache: IndexedKbEntry[] | null = null;
let kbIndexingPromise: Promise<IndexedKbEntry[]> | null = null;

function resolveLocalAssetPath(publicUrlPath: string): string | null {
  const cleanRel = publicUrlPath.replace(/^\/+/, "");
  const candidates = [
    path.resolve(__dirname, cleanRel),
    path.resolve(__dirname, "dist", cleanRel),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function buildEntryTextForEmbedding(entry: KnowledgeEntry): string {
  return [
    `Crop: ${entry.cropMr} (${entry.cropEn})`,
    `Title: ${entry.titleMr} | ${entry.titleEn}`,
    `Category: ${entry.category} | Season: ${entry.season}`,
    `Symptoms: ${entry.symptomsMr} ${entry.symptomsEn}`,
    `Solution: ${entry.solutionMr}`,
    `Dosage: ${entry.dosageMr}`,
    entry.fertilizerGuideMr ? `Fertilizer Guide: ${entry.fertilizerGuideMr}` : "",
    `Precaution: ${entry.precautionMr}`,
  ]
    .filter(Boolean)
    .join("\n");
}

function normalizeVector(vec: number[]): number[] {
  let norm = 0;
  for (let i = 0; i < vec.length; i++) {
    norm += vec[i] * vec[i];
  }
  const denom = Math.sqrt(norm);
  if (denom === 0) return vec;
  return vec.map((v) => v / denom);
}

function fuseEmbeddings(embeddings: Array<{ values?: number[] }> | undefined): number[] {
  if (!embeddings || embeddings.length === 0) {
    throw new Error("No embedding values returned by gemini-embedding-2");
  }
  const valid = embeddings
    .map((e) => e.values)
    .filter((v): v is number[] => Array.isArray(v) && v.length > 0);
  if (valid.length === 0) {
    throw new Error("Empty embedding vector returned by gemini-embedding-2");
  }
  if (valid.length === 1) {
    return normalizeVector(valid[0]);
  }
  const dims = valid[0].length;
  const avg = new Array<number>(dims).fill(0);
  for (const vec of valid) {
    const nVec = normalizeVector(vec);
    for (let i = 0; i < dims; i++) {
      avg[i] += nVec[i];
    }
  }
  return normalizeVector(avg);
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

async function ensureKnowledgeBaseIndexed(ai: GoogleGenAI): Promise<IndexedKbEntry[]> {
  if (kbIndexCache) {
    return kbIndexCache;
  }
  if (kbIndexingPromise) {
    return kbIndexingPromise;
  }

  kbIndexingPromise = (async () => {
    const indexed: IndexedKbEntry[] = [];
    for (const entry of FARM_KNOWLEDGE_BASE) {
      const textContent = buildEntryTextForEmbedding(entry);
      const textEmbedResult = await ai.models.embedContent({
        model: "gemini-embedding-2",
        contents: textContent,
      });
      const textVector = fuseEmbeddings(textEmbedResult.embeddings);
      const modalities = ["text"];

      let imageVector: number[] | undefined;
      let fusedVector: number[] | undefined;

      if (entry.imagePath) {
        const diskPath = resolveLocalAssetPath(entry.imagePath);
        if (diskPath) {
          const imgBytes = fs.readFileSync(diskPath).toString("base64");
          const imagePart = {
            inlineData: {
              data: imgBytes,
              mimeType: "image/jpeg",
            },
          };
          const [imgRes, fusedRes] = await Promise.all([
            ai.models.embedContent({
              model: "gemini-embedding-2",
              contents: { parts: [imagePart] },
            }),
            ai.models.embedContent({
              model: "gemini-embedding-2",
              contents: { parts: [{ text: textContent }, imagePart] },
            }),
          ]);
          imageVector = fuseEmbeddings(imgRes.embeddings);
          fusedVector = fuseEmbeddings(fusedRes.embeddings);
          modalities.push("image");
        }
      }

      indexed.push({ entry, textVector, imageVector, fusedVector, modalities });
    }
    kbIndexCache = indexed;
    kbIndexingPromise = null;
    return indexed;
  })().catch((err) => {
    kbIndexingPromise = null;
    throw err;
  });

  return kbIndexingPromise;
}

function extractGeminiError(err: unknown): { status: number; message: string } {
  const anyErr = err as { status?: number; message?: string; error?: { code?: number; message?: string; status?: string } };
  let status = typeof anyErr?.status === "number" ? anyErr.status : 500;
  let message = anyErr?.error?.message || anyErr?.message || "Upstream Gemini API request failed.";

  if (typeof message === "string" && message.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(message) as { error?: { code?: number; message?: string } };
      if (parsed?.error?.message) {
        message = parsed.error.message;
      }
      if (typeof parsed?.error?.code === "number") {
        status = parsed.error.code;
      }
    } catch {
      // keep original message
    }
  }
  return { status, message };
}

function isCapacityError(err: unknown): boolean {
  const { status, message } = extractGeminiError(err);
  return (
    status === 429 ||
    status === 503 ||
    message.includes("high demand") ||
    message.includes("quota") ||
    message.includes("RESOURCE_EXHAUSTED") ||
    message.includes("UNAVAILABLE")
  );
}

async function createAppServer() {
  const app = express();
  app.use(express.json({ limit: "30mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      kbEntries: FARM_KNOWLEDGE_BASE.length,
      kbIndexed: Boolean(kbIndexCache),
    });
  });

  app.get("/api/knowledge-base", (_req: Request, res: Response) => {
    res.json({
      entries: FARM_KNOWLEDGE_BASE,
      indexedCount: kbIndexCache ? kbIndexCache.length : 0,
      vectorDimensions: kbIndexCache?.[0]?.textVector.length ?? 0,
    });
  });

  // Reusable backend execution helpers for Steps 1, 2, 3, 4 & Triage
  async function executeStep1Transcribe(params: {
    audioBase64?: string;
    audioMimeType?: string;
    textQuery?: string;
    imageBase64?: string;
    imageMimeType?: string;
  }) {
    if (!clients) throw new Error("GEMINI_API_KEY is not configured in Secrets.");
    const startedAt = Date.now();
    const { audioBase64, audioMimeType, textQuery, imageBase64, imageMimeType } = params;

    if (audioBase64 && audioMimeType) {
      const cleanMime = audioMimeType.split(";")[0].trim() || "audio/webm";
      const audioParts = [
        { inlineData: { mimeType: cleanMime, data: audioBase64 } },
        {
          text: "Transcribe this Indian farmer's voice message accurately in Marathi (Devanagari script). Preserve crop names, pest names, and symptoms faithfully. Return only the Marathi transcription.",
        },
      ];

      let modelUsed = "gemini-3.5-transcribe";
      let response;
      try {
        response = await clients.ttsAi.models.generateContent({
          model: "gemini-3.5-transcribe",
          contents: { parts: audioParts },
        });
      } catch (sttErr) {
        const parsed = extractGeminiError(sttErr);
        if (parsed.status === 404 || parsed.message.includes("NOT_FOUND")) {
          modelUsed = "gemini-4-hydrogen";
          response = await clients.ai.models.generateContent({
            model: "gemini-4-hydrogen",
            contents: { parts: audioParts },
          });
        } else {
          throw sttErr;
        }
      }

      const transcriptMarathi = (response.text || "").trim();
      let visualObservationMr: string | undefined;

      if (imageBase64 && imageMimeType) {
        const imgResp = await clients.ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: {
            parts: [
              { inlineData: { mimeType: imageMimeType, data: imageBase64 } },
              {
                text: "Identify the crop and visible leaf/boll/fruit symptoms in 1 short Marathi sentence.",
              },
            ],
          },
        });
        visualObservationMr = (imgResp.text || "").trim();
      }

      return {
        transcriptMarathi:
          transcriptMarathi || "आवाज स्पष्ट ऐकू आला नाही. कृपया पुन्हा प्रयत्न करा.",
        detectedMode: (imageBase64 ? "image+text" : "audio") as "image+text" | "audio",
        visualObservationMr,
        durationMs: Date.now() - startedAt,
        modelUsed,
      };
    }

    if (imageBase64 && imageMimeType && !textQuery?.trim()) {
      const imgResp = await clients.ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: {
          parts: [
            { inlineData: { mimeType: imageMimeType, data: imageBase64 } },
            {
              text: "Look at this crop photo as a Maharashtra agricultural extension officer. Write a 1-sentence Marathi farmer-style question describing the visible crop and pest/disease symptoms.",
            },
          ],
        },
      });
      const obs = (imgResp.text || "").trim();
      return {
        transcriptMarathi: obs,
        detectedMode: "image" as const,
        visualObservationMr: obs,
        durationMs: Date.now() - startedAt,
        modelUsed: "gemini-4-hydrogen",
      };
    }

    if (textQuery?.trim()) {
      let visualObservationMr: string | undefined;
      if (imageBase64 && imageMimeType) {
        const imgResp = await clients.ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: {
            parts: [
              { inlineData: { mimeType: imageMimeType, data: imageBase64 } },
              {
                text: "Summarize the visible crop symptom in 1 concise Marathi phrase.",
              },
            ],
          },
        });
        visualObservationMr = (imgResp.text || "").trim();
      }

      return {
        transcriptMarathi: textQuery.trim(),
        detectedMode: (imageBase64 ? "image+text" : "text") as "image+text" | "text",
        visualObservationMr,
        durationMs: Date.now() - startedAt,
        modelUsed: "marathi-text-normalized",
      };
    }

    throw Object.assign(new Error("Provide audio, crop photo, or Marathi text query."), {
      status: 400,
    });
  }

  async function executeStep2Search(params: {
    queryText?: string;
    imageBase64?: string;
    imageMimeType?: string;
    audioBase64?: string;
    audioMimeType?: string;
    topK?: number;
  }) {
    if (!clients) throw new Error("GEMINI_API_KEY is not configured in Secrets.");
    const startedAt = Date.now();
    const { queryText, imageBase64, imageMimeType, audioBase64, audioMimeType, topK = 4 } = params;

    const queryParts: Array<
      | { text: string }
      | { inlineData: { data: string; mimeType: string } }
    > = [];
    const queryModalities: string[] = [];

    if (queryText?.trim()) {
      queryParts.push({ text: queryText.trim() });
      queryModalities.push("text");
    }
    if (imageBase64 && imageMimeType) {
      queryParts.push({
        inlineData: { data: imageBase64, mimeType: imageMimeType },
      });
      queryModalities.push("image");
    }
    if (audioBase64 && audioMimeType) {
      const cleanMime = audioMimeType.split(";")[0].trim() || "audio/webm";
      queryParts.push({
        inlineData: { data: audioBase64, mimeType: cleanMime },
      });
      queryModalities.push("audio");
    }

    if (queryParts.length === 0) {
      throw Object.assign(new Error("Search query requires text, image, or audio."), { status: 400 });
    }

    const [indexedKb, queryEmbedResult] = await Promise.all([
      ensureKnowledgeBaseIndexed(clients.ai),
      clients.ai.models.embedContent({
        model: "gemini-embedding-2",
        contents: { parts: queryParts },
      }),
    ]);

    const queryVector = fuseEmbeddings(queryEmbedResult.embeddings);
    const hasImage = Boolean(imageBase64 && imageMimeType);
    const hasTextOrAudio = Boolean(queryText?.trim() || (audioBase64 && audioMimeType));

    const scored = indexedKb
      .map((item) => {
        let similarity: number;
        if (hasImage && hasTextOrAudio) {
          if (item.fusedVector && item.imageVector) {
            const fusedSim = cosineSimilarity(queryVector, item.fusedVector);
            const splitSim =
              0.55 * cosineSimilarity(queryVector, item.textVector) +
              0.45 * cosineSimilarity(queryVector, item.imageVector);
            similarity = Math.max(fusedSim, splitSim);
          } else {
            similarity = cosineSimilarity(queryVector, item.textVector);
          }
        } else if (hasImage && !hasTextOrAudio) {
          similarity = item.imageVector
            ? cosineSimilarity(queryVector, item.imageVector)
            : cosineSimilarity(queryVector, item.textVector);
        } else {
          similarity = cosineSimilarity(queryVector, item.textVector);
        }

        return {
          entry: item.entry,
          similarity,
          matchedModalities: Array.from(new Set([...queryModalities, ...item.modalities])),
        };
      })
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, Math.min(Math.max(Number(topK) || 4, 1), indexedKb.length))
      .map((item, idx) => ({
        ...item,
        rank: idx + 1,
      }));

    return {
      matches: scored,
      queryDimensions: queryVector.length,
      indexedCount: indexedKb.length,
      durationMs: Date.now() - startedAt,
      modelUsed: "gemini-embedding-2",
    };
  }

  async function executeStep3Solve(params: {
    queryMarathi: string;
    imageBase64?: string;
    imageMimeType?: string;
    matchedEntries: Array<{ entry: KnowledgeEntry; similarity: number }>;
    voiceDetailMode?: "detailed" | "concise";
  }) {
    if (!clients) throw new Error("GEMINI_API_KEY is not configured in Secrets.");
    const startedAt = Date.now();
    const {
      queryMarathi,
      imageBase64,
      imageMimeType,
      matchedEntries,
      voiceDetailMode = "detailed",
    } = params;

    if (!queryMarathi?.trim()) {
      throw Object.assign(
        new Error("Marathi query is required to generate an agronomy solution."),
        { status: 400 }
      );
    }

    const contextText = (matchedEntries || [])
      .slice(0, 3)
      .map(
        (m, idx) =>
          `[Match #${idx + 1} | Cosine Similarity: ${m.similarity.toFixed(4)}]\nCrop: ${m.entry.cropMr} (${m.entry.cropEn})\nTitle: ${m.entry.titleMr}\nSymptoms: ${m.entry.symptomsMr}\nSolution: ${m.entry.solutionMr}\nDosage: ${m.entry.dosageMr}${m.entry.fertilizerGuideMr ? `\nFertilizer Guide: ${m.entry.fertilizerGuideMr}` : ""}\nPrecaution: ${m.entry.precautionMr}`
      )
      .join("\n\n");

    const parts: Array<
      | { text: string }
      | { inlineData: { data: string; mimeType: string } }
    > = [
      {
        text: `Farmer's Marathi Query: "${queryMarathi}"\nRequested Voice Detail Level: ${voiceDetailMode}\n\nTop Farm Knowledge Base Matches (ranked by gemini-embedding-2 cosine similarity):\n${contextText}`,
      },
    ];

    if (imageBase64 && imageMimeType) {
      parts.push({
        inlineData: { data: imageBase64, mimeType: imageMimeType },
      });
    }

    const isDetailed = voiceDetailMode !== "concise";
    const solveSchema = {
      type: Type.OBJECT,
      properties: {
        diagnosisMarathi: {
          type: Type.STRING,
          description: "Short crop & problem diagnosis in Marathi.",
        },
        marathiReply: {
          type: Type.STRING,
          description: isDetailed
            ? "Complete, detailed, natural spoken Marathi voice advisory script (7-10 well-paced sentences, no bullet symbols or markdown) covering: 1) respectful greeting and diagnosis, 2) complete fertilizer usage (names, exact kg/acre or gm/liter dosage, crop stage, soil/drip/foliar method), 3) spraying or treatment steps with exact dosage, and 4) safety & fertilizer-mixing precautions."
            : "Concise spoken-style natural Marathi voice response (3-4 clear sentences, no markdown) addressing the farmer respectfully.",
        },
        actionSteps: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "3-4 concrete field action steps in Marathi with exact dosage and timing.",
        },
        fertilizerRecommendations: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              stageMr: {
                type: Type.STRING,
                description: "Crop stage or timing in Marathi (e.g. पेरणीच्या वेळी / फुलोरा अवस्था).",
              },
              fertilizerNameMr: {
                type: Type.STRING,
                description: "Fertilizer or nutrient name in Marathi (e.g. युरिया, डीएपी, १९:१९:१९, ०:५२:३४, सूक्ष्म अन्नद्रव्ये).",
              },
              dosageMr: {
                type: Type.STRING,
                description: "Exact dose per acre or per liter of water in Marathi.",
              },
              applicationMethodMr: {
                type: Type.STRING,
                description: "Application method and mixing rule in Marathi (e.g. ओलाव्यात मातीआड, ठिबक, पर्णफवारणी).",
              },
              startDay: {
                type: Type.INTEGER,
                description: "Recommended application window start day from sowing/season start (0 to 130).",
              },
              endDay: {
                type: Type.INTEGER,
                description: "Recommended application window end day from sowing/season start (5 to 140).",
              },
              priorityLevel: {
                type: Type.INTEGER,
                description: "Application intensity/priority from 1 (light supplement) to 4 (critical basal or peak dose).",
              },
            },
            required: [
              "stageMr",
              "fertilizerNameMr",
              "dosageMr",
              "applicationMethodMr",
              "startDay",
              "endDay",
              "priorityLevel",
            ],
          },
          description:
            "2-4 stage-wise fertilizer and nutrient usage recommendations in Marathi tailored to this crop and query with day windows (0-130).",
        },
        precautions: {
          type: Type.STRING,
          description: "Key spraying, soil moisture, fertilizer compatibility, or weather safety precautions in Marathi.",
        },
        englishSummary: {
          type: Type.STRING,
          description: "Concise 2-3 sentence English summary of the diagnosis, fertilizer schedule, and field advice.",
        },
      },
      required: [
        "diagnosisMarathi",
        "marathiReply",
        "actionSteps",
        "fertilizerRecommendations",
        "precautions",
        "englishSummary",
      ],
    };

    const systemInstruction = isDetailed
      ? "You are KrishiVani, a respectful, practical Maharashtra Krishi Vigyan Kendra agricultural extension officer speaking to farmers in natural Marathi. Ground your advice in the provided Farm Knowledge Base matches and include complete fertilizer usage guidance (basal NPK, split urea/potash, water-soluble grades like 19:19:19 / 12:61:00 / 0:52:34 / 0:0:50, micronutrients, or biofertilizers as appropriate for the crop). IMPORTANT FOR VOICE REPLAY: Make marathiReply a comprehensive, fluent, spoken Marathi script with all exact dosages, per-acre or per-liter quantities, timing, application method, and precautions read aloud clearly without markdown or bullet points."
      : "You are KrishiVani, a respectful, practical Maharashtra Krishi Vigyan Kendra agricultural advisor speaking to farmers in natural Marathi. Ground your advice in the provided Farm Knowledge Base matches. Keep marathiReply conversational, warm, and 3-4 sentences max so it sounds clear when spoken aloud via Text-to-Speech.";

    let modelUsed = "gemini-4-hydrogen";
    let response;
    try {
      response = await clients.ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: { parts },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: solveSchema,
        },
      });
    } catch (solveErr) {
      if (!isCapacityError(solveErr)) throw solveErr;
      modelUsed = "gemini-3.1-flash-lite";
      response = await clients.ai.models.generateContent({
        model: "gemini-3.1-flash-lite",
        contents: { parts },
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: solveSchema,
        },
      });
    }

    const parsed = JSON.parse((response.text || "{}").trim());
    return {
      ...parsed,
      fertilizerRecommendations: Array.isArray(parsed.fertilizerRecommendations)
        ? parsed.fertilizerRecommendations
        : [],
      voiceDetailMode,
      durationMs: Date.now() - startedAt,
      modelUsed,
    };
  }

  async function executeStep4Tts(text: string, voiceName = "Kore") {
    if (!clients) throw new Error("GEMINI_API_KEY is not configured in Secrets.");
    const startedAt = Date.now();
    if (!text?.trim()) {
      throw Object.assign(new Error("Marathi reply text is required for TTS."), { status: 400 });
    }
    const allowedVoices = ["Kore", "Puck", "Zephyr", "Charon", "Fenrir"];
    const selectedVoice = allowedVoices.includes(voiceName) ? voiceName : "Kore";

    const response = await clients.ttsAi.models.generateContent({
      model: "gemini-3.8-flash-lite-tts",
      contents: [
        {
          role: "user",
          parts: [
            {
              text: text.trim(),
              speechMetadata: {
                style:
                  "Warm, clear, well-paced Marathi agricultural extension officer explaining complete fertilizer usage, dosages, crop stages, and safety precautions step by step to a farmer",
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: selectedVoice },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      throw Object.assign(new Error("TTS model returned no audio payload."), { status: 502 });
    }

    return {
      audioBase64: base64Audio,
      mimeType: "audio/wav",
      voiceName: selectedVoice,
      durationMs: Date.now() - startedAt,
      modelUsed: "gemini-3.8-flash-lite-tts",
    };
  }

  // Consolidated Backend Pipeline (runs Steps 1 -> 2 -> 3 -> 4 + Triage on server, returns final Text + Voice result)
  app.post("/api/advisory", async (req: Request, res: Response) => {
    if (!clients) {
      res.status(503).json({ error: "GEMINI_API_KEY is not configured in Secrets." });
      return;
    }

    const totalStart = Date.now();
    try {
      const {
        audioBase64,
        audioMimeType,
        textQuery,
        imageBase64,
        imageMimeType,
        voiceName = "Kore",
        voiceDetailMode = "detailed",
      } = req.body as {
        audioBase64?: string;
        audioMimeType?: string;
        textQuery?: string;
        imageBase64?: string;
        imageMimeType?: string;
        voiceName?: string;
        voiceDetailMode?: "detailed" | "concise";
      };

      // Step 1 on backend
      const step1 = await executeStep1Transcribe({
        audioBase64,
        audioMimeType,
        textQuery,
        imageBase64,
        imageMimeType,
      });

      // Step 2 on backend (+ calibrated decision triage in parallel)
      const triagePromise = (async () => {
        try {
          const inputBlocks: Array<
            | { type: "text"; text: string }
            | { type: "image"; data: string; mime_type: string; resolution: "low" }
          > = [{ type: "text", text: step1.transcriptMarathi + "\n" }];
          if (imageBase64 && imageMimeType) {
            inputBlocks.push({
              type: "image",
              data: imageBase64,
              mime_type: imageMimeType,
              resolution: "low",
            });
          }
          const severityCriteria = [
            "Low risk: routine preventive care or general inquiry",
            "Moderate risk: localized early symptoms manageable on schedule",
            "High risk: active spread threatening yield if untreated soon",
            "Critical risk: widespread crop damage or urgent 72-hour deadline",
          ];
          const tStart = Date.now();
          const tRes = await clients.ttsAi.decisions.create({
            model: "gemini-decision-1",
            input: inputBlocks,
            questions: {
              is_urgent: {
                type: "noul",
                instructions:
                  "Is this farmer query reporting an active pest outbreak, spreading crop disease, or time-sensitive emergency requiring immediate field action?",
                criteria: {
                  true_description:
                    "Active pest infestation, spreading blight/virus, or urgent crop loss.",
                  false_description:
                    "General planning, routine fertilizer schedule, or informational question.",
                },
              },
              department: {
                type: "choice",
                instructions: "Which agricultural advisory department should handle this query?",
                criteria: {
                  pest_control: "Insect pests, caterpillars, borers, mites, or whiteflies.",
                  disease_management: "Fungal blights, viral leaf curl, bacterial spots, or rust.",
                  soil_nutrition: "Soil pH, micronutrient chlorosis, or fertilizer deficiencies.",
                  irrigation_schedule: "Drip fertigation, water stress, or scheduling.",
                  crop_insurance: "Weather damage, waterlogging, or PMFBY insurance claims.",
                  other: "Any query outside these agronomy categories.",
                },
              },
              severity: {
                type: "score",
                instructions: "How severe is the crop risk described?",
                criteria: severityCriteria,
              },
            },
          });
          const answers = tRes.answers;
          if (!answers) return null;
          const urgentAns = answers.is_urgent;
          const deptAns = answers.department;
          const sevAns = answers.severity;
          const urgentProb = urgentAns?.type === "noul" ? urgentAns.noul : 0.5;
          const urgentConf = urgentAns?.type === "noul" ? urgentAns.confidence : 0.5;
          const deptChoice = deptAns?.type === "choice" ? deptAns.choice : "other";
          const deptConf = deptAns?.type === "choice" ? deptAns.confidence : 0;
          const deptProbs = deptAns?.type === "choice" ? deptAns.probabilities : {};
          const sevScore = sevAns?.type === "score" ? sevAns.score : 0;
          const sevConf = sevAns?.type === "score" ? sevAns.confidence : 0;
          const sevLegend = sevAns?.type === "score" ? sevAns.legend : {};
          const sevProbs = sevAns?.type === "score" ? sevAns.probabilities : {};
          const topLevel = Object.entries(sevProbs).sort(([, a], [, b]) => b - a)[0]?.[0];
          return {
            isUrgent: { probability: urgentProb, confidence: urgentConf, label: urgentProb >= 0.5 },
            department: { choice: deptChoice, confidence: deptConf, probabilities: deptProbs },
            severity: {
              score: sevScore,
              normalized: sevScore / (severityCriteria.length - 1),
              topLevelLabel: topLevel ? sevLegend[topLevel] || "" : severityCriteria[0],
              confidence: sevConf,
              legend: sevLegend,
              probabilities: sevProbs,
            },
            durationMs: Date.now() - tStart,
            modelUsed: "gemini-decision-1",
          };
        } catch {
          return null;
        }
      })();

      const [step2, triage] = await Promise.all([
        executeStep2Search({
          queryText: step1.transcriptMarathi,
          imageBase64,
          imageMimeType,
          audioBase64,
          audioMimeType,
          topK: 4,
        }),
        triagePromise,
      ]);

      // Step 3 on backend
      const step3 = await executeStep3Solve({
        queryMarathi: step1.transcriptMarathi,
        imageBase64,
        imageMimeType,
        matchedEntries: step2.matches,
        voiceDetailMode,
      });

      // Step 4 (Voice synthesis) on backend
      let voice = null;
      let voiceError: string | undefined;
      try {
        voice = await executeStep4Tts(step3.marathiReply, voiceName);
      } catch (ttsErr) {
        voiceError = extractGeminiError(ttsErr).message;
      }

      const best = step2.matches[0];
      res.json({
        queryMarathi: step1.transcriptMarathi,
        detectedMode: step1.detectedMode,
        visualObservationMr: step1.visualObservationMr,
        topMatch: best
          ? {
              id: best.entry.id,
              titleMr: best.entry.titleMr,
              titleEn: best.entry.titleEn,
              cropMr: best.entry.cropMr,
              similarity: best.similarity,
            }
          : null,
        solution: step3,
        voice,
        voiceError,
        triage,
        totalDurationMs: Date.now() - totalStart,
      });
    } catch (err) {
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Step 1: Speech-to-Text (gemini-3.5-transcribe) or Image/Text query normalization
  app.post("/api/pipeline/transcribe", async (req: Request, res: Response) => {
    if (!clients) {
      res.status(503).json({ error: "GEMINI_API_KEY is not configured in Secrets." });
      return;
    }
    try {
      const result = await executeStep1Transcribe(req.body);
      res.json(result);
    } catch (err) {
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Step 2: Smart Semantic & Multimodal Search via gemini-embedding-2
  app.post("/api/pipeline/search", async (req: Request, res: Response) => {
    if (!clients) {
      res.status(503).json({ error: "GEMINI_API_KEY is not configured in Secrets." });
      return;
    }
    try {
      const result = await executeStep2Search(req.body);
      res.json(result);
    } catch (err) {
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Step 3: Solution Generation (gemini-4-hydrogen)
  app.post("/api/pipeline/solve", async (req: Request, res: Response) => {
    if (!clients) {
      res.status(503).json({ error: "GEMINI_API_KEY is not configured in Secrets." });
      return;
    }
    try {
      const result = await executeStep3Solve(req.body);
      res.json(result);
    } catch (err) {
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Step 4: Marathi Text-to-Speech Reply (gemini-3.8-flash-lite-tts)
  app.post("/api/pipeline/tts", async (req: Request, res: Response) => {
    if (!clients) {
      res.status(503).json({ error: "GEMINI_API_KEY is not configured in Secrets." });
      return;
    }
    try {
      const { text, voiceName = "Kore" } = req.body as {
        text: string;
        voiceName?: string;
      };
      const result = await executeStep4Tts(text, voiceName);
      res.json(result);
    } catch (err) {
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Helper: Synthesize a sample Marathi farmer voice recording so users without a mic can test Step 1 Audio -> STT -> KB -> Solution -> TTS
  app.post("/api/pipeline/synthesize-sample", async (req: Request, res: Response) => {
    if (!clients) {
      res.status(503).json({ error: "GEMINI_API_KEY is not configured in Secrets." });
      return;
    }
    try {
      const { text } = req.body as { text: string };
      if (!text?.trim()) {
        res.status(400).json({ error: "Sample Marathi text is required." });
        return;
      }
      const response = await clients.ttsAi.models.generateContent({
        model: "gemini-3.8-flash-lite-tts",
        contents: [
          {
            role: "user",
            parts: [
              {
                text: text.trim(),
                speechMetadata: {
                  style: "Natural rural Maharashtra farmer asking a genuine crop question",
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: "Puck" },
            },
          },
        },
      });

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: "Could not synthesize sample farmer voice." });
        return;
      }
      res.json({ audioBase64: base64Audio, mimeType: "audio/wav" });
    } catch (err) {
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Decisions API: Fast calibrated triage (gemini-decision-1 on v1beta)
  app.post("/api/decisions/triage", async (req: Request, res: Response) => {
    if (!clients) {
      res.status(503).json({ error: "GEMINI_API_KEY is not configured in Secrets." });
      return;
    }

    const startedAt = Date.now();
    try {
      const { queryText, imageBase64, imageMimeType } = req.body as {
        queryText?: string;
        imageBase64?: string;
        imageMimeType?: string;
      };

      if (!queryText?.trim() && !imageBase64) {
        res.status(400).json({ error: "Provide query text or a crop image for triage." });
        return;
      }

      const inputBlocks: Array<
        | { type: "text"; text: string }
        | { type: "image"; data: string; mime_type: string; resolution: "low" }
      > = [];

      if (queryText?.trim()) {
        inputBlocks.push({
          type: "text",
          text: queryText.trim() + "\n",
        });
      }
      if (imageBase64 && imageMimeType) {
        inputBlocks.push({
          type: "image",
          data: imageBase64,
          mime_type: imageMimeType,
          resolution: "low",
        });
      }

      const severityCriteria = [
        "Low risk: routine preventive care or general inquiry",
        "Moderate risk: localized early symptoms manageable on schedule",
        "High risk: active spread threatening yield if untreated soon",
        "Critical risk: widespread crop damage or urgent 72-hour deadline",
      ];

      const result = await clients.ttsAi.decisions.create({
        model: "gemini-decision-1",
        input: inputBlocks,
        questions: {
          is_urgent: {
            type: "noul",
            instructions:
              "Is this farmer query reporting an active pest outbreak, spreading crop disease, or time-sensitive emergency requiring immediate field action?",
            criteria: {
              true_description:
                "Active pest infestation, spreading blight/virus, or urgent crop loss.",
              false_description:
                "General planning, routine fertilizer schedule, or informational question.",
            },
          },
          department: {
            type: "choice",
            instructions:
              "Which agricultural advisory department should handle this query?",
            criteria: {
              pest_control: "Insect pests, caterpillars, borers, mites, or whiteflies.",
              disease_management: "Fungal blights, viral leaf curl, bacterial spots, or rust.",
              soil_nutrition: "Soil pH, micronutrient chlorosis, or fertilizer deficiencies.",
              irrigation_schedule: "Drip fertigation, water stress, or scheduling.",
              crop_insurance: "Weather damage, waterlogging, or PMFBY insurance claims.",
              other: "Any query outside these agronomy categories.",
            },
          },
          severity: {
            type: "score",
            instructions: "How severe is the crop risk described?",
            criteria: severityCriteria,
          },
        },
      });

      const answers = result.answers;
      if (!answers) {
        res.status(400).json({
          error: "Decisions API returned no answers for this input.",
        });
        return;
      }

      const urgentAns = answers.is_urgent;
      const deptAns = answers.department;
      const sevAns = answers.severity;

      const urgentProb = urgentAns?.type === "noul" ? urgentAns.noul : 0.5;
      const urgentConf = urgentAns?.type === "noul" ? urgentAns.confidence : 0.5;

      const deptChoice = deptAns?.type === "choice" ? deptAns.choice : "other";
      const deptConf = deptAns?.type === "choice" ? deptAns.confidence : 0;
      const deptProbs = deptAns?.type === "choice" ? deptAns.probabilities : {};

      const sevScore = sevAns?.type === "score" ? sevAns.score : 0;
      const sevConf = sevAns?.type === "score" ? sevAns.confidence : 0;
      const sevLegend = sevAns?.type === "score" ? sevAns.legend : {};
      const sevProbs = sevAns?.type === "score" ? sevAns.probabilities : {};
      const topLevel = Object.entries(sevProbs).sort(([, a], [, b]) => b - a)[0]?.[0];

      res.json({
        isUrgent: {
          probability: urgentProb,
          confidence: urgentConf,
          label: urgentProb >= 0.5,
        },
        department: {
          choice: deptChoice,
          confidence: deptConf,
          probabilities: deptProbs,
        },
        severity: {
          score: sevScore,
          normalized: sevScore / (severityCriteria.length - 1),
          topLevelLabel: topLevel ? sevLegend[topLevel] || "" : severityCriteria[0],
          confidence: sevConf,
          legend: sevLegend,
          probabilities: sevProbs,
        },
        durationMs: Date.now() - startedAt,
        modelUsed: "gemini-decision-1",
      });
    } catch (err) {
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Document & File Analysis (.pdf, .docx, .xlsx, .pptx, .txt, .md, .csv)
  app.post("/api/docs/analyze", async (req: Request, res: Response) => {
    if (!clients) {
      res.status(503).json({ error: "GEMINI_API_KEY is not configured in Secrets." });
      return;
    }

    const startedAt = Date.now();
    try {
      const { fileBase64, mimeType, fileName, prompt, mode } = req.body as {
        fileBase64?: string;
        mimeType?: string;
        fileName?: string;
        prompt?: string;
        mode?: "summary" | "extract" | "qa";
      };

      if (!fileBase64 || !mimeType) {
        res.status(400).json({ error: "Uploaded file data and MIME type are required." });
        return;
      }

      const allowedMimeTypes = new Set([
        "application/pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "text/plain",
        "text/markdown",
        "text/csv",
      ]);

      const cleanMime = mimeType.split(";")[0].trim();
      if (!allowedMimeTypes.has(cleanMime)) {
        res.status(400).json({
          error: "Unsupported file type. Upload PDF (.pdf), Word (.docx), Excel (.xlsx), PowerPoint (.pptx), or plain text/markdown.",
        });
        return;
      }

      const taskInstruction =
        mode === "extract"
          ? "Extract structured key-value metrics, recommendations, dates, dosages, or commands from this document."
          : mode === "qa"
          ? `Answer this specific question grounded strictly in the document: "${prompt || "Summarize the main sections."}"`
          : `Summarize this document concisely and extract key bullet points. ${prompt ? `Also address: ${prompt}` : ""}`;

      const docSchema = {
        type: Type.OBJECT,
        properties: {
          summary: {
            type: Type.STRING,
            description: "Concise 2-4 sentence summary of the uploaded document.",
          },
          keyPoints: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "4-6 key bullet takeaways from the document.",
          },
          extractedItems: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                value: { type: Type.STRING },
              },
              required: ["label", "value"],
            },
            description: "Up to 6 structured label-value facts extracted from the document.",
          },
          answer: {
            type: Type.STRING,
            description: "Direct answer to the user's question or task based on the file.",
          },
        },
        required: ["summary", "keyPoints", "extractedItems", "answer"],
      };

      const docContents = {
        parts: [
          {
            inlineData: {
              mimeType: cleanMime,
              data: fileBase64,
            },
          },
          {
            text: taskInstruction,
          },
        ],
      };

      let modelUsed = "gemini-4-hydrogen";
      let response;
      try {
        response = await clients.ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: docContents,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              "You are a precise document analyst. Ground every statement in the uploaded file without inventing details.",
            responseMimeType: "application/json",
            responseSchema: docSchema,
          },
        });
      } catch (docErr) {
        if (!isCapacityError(docErr)) throw docErr;
        modelUsed = "gemini-3.1-flash-lite";
        response = await clients.ai.models.generateContent({
          model: "gemini-3.1-flash-lite",
          contents: docContents,
          config: {
            systemInstruction:
              "You are a precise document analyst. Ground every statement in the uploaded file without inventing details.",
            responseMimeType: "application/json",
            responseSchema: docSchema,
          },
        });
      }

      const parsed = JSON.parse((response.text || "{}").trim());
      res.json({
        fileName: fileName || "uploaded-document",
        summary: parsed.summary || "",
        keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints : [],
        extractedItems: Array.isArray(parsed.extractedItems) ? parsed.extractedItems : [],
        answer: parsed.answer || "",
        durationMs: Date.now() - startedAt,
        modelUsed,
      });
    } catch (err) {
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Multi-turn Chatbot + Optional Google Search Grounding
  app.post("/api/chat", async (req: Request, res: Response) => {
    if (!clients) {
      res.status(503).json({ error: "GEMINI_API_KEY is not configured in Secrets." });
      return;
    }

    const startedAt = Date.now();
    try {
      const { messages, persona, modelMode, enableSearch } = req.body as {
        messages?: Array<{ role: "user" | "model"; text: string }>;
        persona?: "agronomy" | "developer";
        modelMode?: "fast" | "balanced";
        enableSearch?: boolean;
      };

      if (!messages || !Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: "At least one chat message is required." });
        return;
      }

      const model = modelMode === "fast" ? "gemini-3.1-flash-lite" : "gemini-4-hydrogen";
      const systemInstruction =
        persona === "developer"
          ? "You are a helpful developer workflow and Claude Code CLI guide. Answer concisely with accurate terminal commands, session commands (/help, /clear, /exit), and practical software engineering guidance."
          : "You are KrishiVani, a knowledgeable Maharashtra agricultural extension advisor. Respond clearly in Marathi or English matching the user's language, with practical crop management, dosage, and weather advice.";

      const contents = messages
        .filter((m) => m.text?.trim())
        .slice(-20)
        .map((m) => ({
          role: m.role === "model" ? "model" : "user",
          parts: [{ text: m.text.trim() }],
        }));

      const config: {
        systemInstruction: string;
        thinkingConfig?: { thinkingLevel: ThinkingLevel };
        tools?: Array<{ googleSearch: Record<string, never> }>;
      } = {
        systemInstruction,
      };

      if (model === "gemini-4-hydrogen") {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      }
      if (enableSearch) {
        config.tools = [{ googleSearch: {} }];
      }

      let activeModel = model;
      let response;
      try {
        response = await clients.ai.models.generateContent({
          model: activeModel,
          contents,
          config,
        });
      } catch (chatErr) {
        if (activeModel === "gemini-4-hydrogen" && isCapacityError(chatErr)) {
          activeModel = "gemini-3.1-flash-lite";
          const fallbackConfig = { ...config };
          delete fallbackConfig.thinkingConfig;
          response = await clients.ai.models.generateContent({
            model: activeModel,
            contents,
            config: fallbackConfig,
          });
        } else {
          throw chatErr;
        }
      }

      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const citations = chunks
        .map((c) => c.web)
        .filter((w): w is { uri: string; title?: string } => Boolean(w?.uri))
        .map((w) => ({
          uri: w.uri,
          title: w.title || w.uri,
        }));

      res.json({
        reply: (response.text || "").trim(),
        modelUsed: activeModel,
        citations,
        durationMs: Date.now() - startedAt,
      });
    } catch (err) {
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV === "production") {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
    if (url.pathname === "/ws/live") {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request);
      });
    }
  });

  wss.on("connection", async (clientWs: WebSocket, req) => {
    if (!clients) {
      clientWs.send(JSON.stringify({ error: "GEMINI_API_KEY is not configured." }));
      clientWs.close();
      return;
    }

    const reqUrl = new URL(req.url || "/ws/live", `http://${req.headers.host || "localhost"}`);
    const mode = reqUrl.searchParams.get("mode") || "voice";
    const targetLang = reqUrl.searchParams.get("target") || "mr";
    const voice = reqUrl.searchParams.get("voice") || "Kore";
    const allowedVoices = new Set(["Kore", "Puck", "Zephyr", "Charon", "Fenrir"]);
    const voiceName = allowedVoices.has(voice) ? voice : "Kore";

    let session: Awaited<ReturnType<typeof clients.ttsAi.live.connect>> | null = null;
    let closed = false;

    try {
      if (mode === "translate") {
        session = await clients.ttsAi.live.connect({
          model: "gemini-3.5-live-translate-preview",
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            translationConfig: {
              targetLanguageCode: targetLang,
              echoTargetLanguage: false,
            },
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              if (closed || clientWs.readyState !== 1) return;
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({ inputTranscript: content.inputTranscription.text })
                );
              }
              if (content?.outputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({ outputTranscript: content.outputTranscription.text })
                );
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
                }
              }
              if (content?.interrupted) {
                clientWs.send(JSON.stringify({ interrupted: true }));
              }
              if (content?.turnComplete) {
                clientWs.send(JSON.stringify({ turnComplete: true }));
              }
            },
            onerror: (err) => {
              if (!closed && clientWs.readyState === 1) {
                clientWs.send(JSON.stringify({ error: err.message || "Live translation error" }));
              }
            },
          },
        });
      } else if (mode === "transcribe") {
        session = await clients.ttsAi.live.connect({
          model: "gemini-3.5-transcribe-live",
          config: {
            responseModalities: [Modality.TEXT],
            inputAudioTranscription: {
              languageCodes: [],
            },
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              if (closed || clientWs.readyState !== 1) return;
              const content = message.serverContent;
              if (content?.interimInputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({ interimTranscript: content.interimInputTranscription.text })
                );
              }
              if (content?.inputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({ transcript: content.inputTranscription.text })
                );
              }
            },
            onerror: (err) => {
              if (!closed && clientWs.readyState === 1) {
                clientWs.send(JSON.stringify({ error: err.message || "Live transcription error" }));
              }
            },
          },
        });
      } else {
        session = await clients.ttsAi.live.connect({
          model: "gemini-3.8-live",
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName } },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            systemInstruction:
              "You are KrishiVani, a warm, helpful Marathi and English agricultural and technical voice advisor. Keep spoken answers concise and natural.",
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              if (closed || clientWs.readyState !== 1) return;
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({ inputTranscript: content.inputTranscription.text })
                );
              }
              if (content?.outputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({ outputTranscript: content.outputTranscription.text })
                );
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
                }
              }
              if (content?.interrupted) {
                clientWs.send(JSON.stringify({ interrupted: true }));
              }
              if (content?.turnComplete) {
                clientWs.send(JSON.stringify({ turnComplete: true }));
              }
            },
            onerror: (err) => {
              if (!closed && clientWs.readyState === 1) {
                clientWs.send(JSON.stringify({ error: err.message || "Live voice error" }));
              }
            },
          },
        });
      }

      if (clientWs.readyState === 1) {
        clientWs.send(JSON.stringify({ connected: true, mode }));
      }
    } catch (err) {
      const { message } = extractGeminiError(err);
      if (clientWs.readyState === 1) {
        clientWs.send(JSON.stringify({ error: message }));
      }
      clientWs.close();
      return;
    }

    clientWs.on("message", (raw) => {
      if (!session || closed) return;
      try {
        const msg = JSON.parse(raw.toString()) as { audio?: string; text?: string };
        if (msg.audio) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: "audio/pcm;rate=16000" },
          });
        } else if (msg.text && mode === "voice") {
          session.sendRealtimeInput({ text: msg.text });
        }
      } catch {
        // ignore malformed chunk
      }
    });

    clientWs.on("close", () => {
      closed = true;
      try {
        session?.close();
      } catch {
        // ignore close errors
      }
    });
  });

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`KrishiVani server listening on http://0.0.0.0:${PORT}`);
    if (clients) {
      ensureKnowledgeBaseIndexed(clients.ai).catch((err) => {
        console.warn("Background KB embedding warmup deferred:", err?.message || err);
      });
    }
  });
}

createAppServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
