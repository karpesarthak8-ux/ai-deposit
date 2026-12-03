import { useRef, useState } from "react";
import {
  FileText,
  Upload,
  Loader2,
  Send,
  Globe,
  ExternalLink,
  Trash2,
} from "lucide-react";
import type { ChatTurn, DocumentAnalysisResult } from "../lib/types.ts";

interface AdvisorDocsPanelProps {
  chatMessages: ChatTurn[];
  onAppendChatMessages: (userMsg: ChatTurn, modelMsg: ChatTurn, persona: "agronomy" | "developer") => void;
  onClearChat: () => void;
}

const SAMPLE_QUICKSTART_MD = `# Claude Code Quickstart Summary
1. Install Claude Code natively:
   - macOS/Linux/WSL: curl -fsSL https://claude.ai/install.sh | bash
   - Windows PowerShell: irm https://claude.ai/install.ps1 | iex
   - Homebrew: brew install --cask claude-code
   - WinGet: winget install Anthropic.ClaudeCode
2. Verify installation: claude --version
3. Start session in project folder: cd /path/to/your/project && claude
4. Essential CLI commands: claude, claude "task", claude -p "query", claude -c, claude -r
5. Session commands: /clear, /help, /exit (or Ctrl+D twice), /login, /resume
6. Shortcuts: / for commands & skills, Tab for completion, Up arrow for history, Shift+Tab to cycle permission modes.`;

function fileToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = reader.result as string;
      const base64 = dataUrl.split(",")[1] || "";
      resolve({
        base64,
        mimeType: file.type || "application/octet-stream",
      });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function inferMimeType(file: File): string {
  if (file.type) return file.type;
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".docx"))
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (lower.endsWith(".xlsx"))
    return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if (lower.endsWith(".pptx"))
    return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  if (lower.endsWith(".md")) return "text/markdown";
  if (lower.endsWith(".csv")) return "text/csv";
  return "text/plain";
}

export function AdvisorDocsPanel({
  chatMessages,
  onAppendChatMessages,
  onClearChat,
}: AdvisorDocsPanelProps) {
  // Document Analyzer State
  const [uploadedFile, setUploadedFile] = useState<{
    fileName: string;
    mimeType: string;
    base64: string;
  } | null>(null);
  const [docMode, setDocMode] = useState<"summary" | "extract" | "qa">("summary");
  const [docPrompt, setDocPrompt] = useState("");
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [docResult, setDocResult] = useState<DocumentAnalysisResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Multi-turn Chat & Web Research State
  const [persona, setPersona] = useState<"agronomy" | "developer">("agronomy");
  const [modelMode, setModelMode] = useState<"balanced" | "fast">("balanced");
  const [enableSearch, setEnableSearch] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocError(null);
    const parsed = await fileToBase64(file);
    setUploadedFile({
      fileName: file.name,
      mimeType: inferMimeType(file),
      base64: parsed.base64,
    });
  };

  const handleLoadQuickstartGuide = () => {
    const bytes = new TextEncoder().encode(SAMPLE_QUICKSTART_MD);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    setUploadedFile({
      fileName: "claude-code-quickstart.md",
      mimeType: "text/markdown",
      base64: btoa(binary),
    });
    setDocError(null);
  };

  const handleAnalyzeDoc = async () => {
    if (!uploadedFile) {
      setDocError("Upload a PDF, DOCX, XLSX, PPTX, or text/markdown file first.");
      return;
    }
    setDocLoading(true);
    setDocError(null);
    try {
      const resp = await fetch("/api/docs/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileBase64: uploadedFile.base64,
          mimeType: uploadedFile.mimeType,
          fileName: uploadedFile.fileName,
          mode: docMode,
          prompt: docPrompt.trim(),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Document analysis failed.");
      setDocResult(data as DocumentAnalysisResult);
    } catch (err) {
      setDocError(err instanceof Error ? err.message : "Could not analyze document.");
    } finally {
      setDocLoading(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text || chatLoading) return;

    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: "user",
      text,
    };
    const nextHistory = [...chatMessages, userTurn];
    setChatInput("");
    setChatError(null);
    setChatLoading(true);

    try {
      const resp = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          persona,
          modelMode,
          enableSearch,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Chat request failed.");

      const modelTurn: ChatTurn = {
        id: `m-${Date.now()}`,
        role: "model",
        text: data.reply,
        modelUsed: data.modelUsed,
        citations: data.citations,
        durationMs: data.durationMs,
      };
      onAppendChatMessages(userTurn, modelTurn, persona);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Failed to get response.");
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Multi-Turn Chatbot + Web Research */}
      <section className="lg:col-span-7 border border-slate-200 rounded-xl bg-white flex flex-col overflow-hidden">
        <div className="p-5 border-b border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Multi-Turn Advisor & Web Research Chat
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Switch between Marathi Agronomy or Developer CLI Quickstart roles with optional live Google Search grounding.
              </p>
            </div>
            <button
              type="button"
              onClick={onClearChat}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <select
              value={persona}
              onChange={(e) => setPersona(e.target.value as "agronomy" | "developer")}
              className="h-8 px-2.5 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-md focus:outline-none"
            >
              <option value="agronomy">Role: Marathi Agronomy Advisor</option>
              <option value="developer">Role: Claude Code & Dev Guide</option>
            </select>

            <select
              value={modelMode}
              onChange={(e) => setModelMode(e.target.value as "balanced" | "fast")}
              className="h-8 px-2.5 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-md focus:outline-none"
            >
              <option value="balanced">Model: gemini-4-hydrogen (Balanced)</option>
              <option value="fast">Model: gemini-3.1-flash-lite (Fast)</option>
            </select>

            <button
              type="button"
              onClick={() => setEnableSearch((v) => !v)}
              className={`h-8 px-3 text-xs font-medium rounded-md border flex items-center gap-1.5 transition-colors ${
                enableSearch
                  ? "bg-emerald-50 border-emerald-700 text-emerald-900"
                  : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Web Search Grounding</span>
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-[340px] max-h-[460px] overflow-y-auto p-5 space-y-4 bg-slate-50/40">
          {chatMessages.length === 0 ? (
            <div className="text-sm text-slate-500 space-y-3 py-6">
              <p>Ask a multi-turn question in Marathi or English, or try a quick starter:</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setChatInput("सोयाबीन पिकासाठी पिवळा मोझॅक टाळण्यासाठी सुरुवातीला काय काळजी घ्यावी?")
                  }
                  className="px-3 py-1.5 text-xs bg-white border border-slate-200 hover:bg-slate-50 rounded-md text-slate-700"
                >
                  सोयाबीन रोग प्रतिबंध उपाय
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPersona("developer");
                    setChatInput("How do I install Claude Code and resume a previous session?");
                  }}
                  className="px-3 py-1.5 text-xs bg-white border border-slate-200 hover:bg-slate-50 rounded-md text-slate-700"
                >
                  Claude Code install & /resume
                </button>
              </div>
            </div>
          ) : (
            chatMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === "user"
                      ? "bg-slate-900 text-white"
                      : "bg-white border border-slate-200 text-slate-800"
                  }`}
                >
                  {msg.text}
                </div>

                {msg.role === "model" && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    {msg.modelUsed && <span className="font-mono">{msg.modelUsed}</span>}
                    {msg.durationMs !== undefined && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{msg.durationMs} ms</span>
                      </>
                    )}
                    {msg.citations && msg.citations.length > 0 && (
                      <div className="w-full flex flex-wrap gap-2 mt-1">
                        {msg.citations.slice(0, 4).map((c, idx) => (
                          <a
                            key={idx}
                            href={c.uri}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-emerald-700 hover:underline"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span className="max-w-[200px] truncate">{c.title}</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
          {chatLoading && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Generating response...</span>
            </div>
          )}
        </div>

        {chatError && (
          <div className="mx-5 my-2 px-3 py-2 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
            {chatError}
          </div>
        )}

        <form onSubmit={handleSendChat} className="p-4 border-t border-slate-200 bg-white flex gap-2">
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder="Type your follow-up question..."
            className="flex-1 h-10 px-3.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-emerald-700"
          />
          <button
            type="submit"
            disabled={chatLoading || !chatInput.trim()}
            className="h-10 px-4 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send</span>
          </button>
        </form>
      </section>

      {/* Right: Document & File Analysis (.pdf, .docx, .xlsx, .pptx, .md) */}
      <section className="lg:col-span-5 border border-slate-200 rounded-xl bg-white p-5 space-y-4">
        <div className="border-b border-slate-200 pb-3">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Analyze Documents & Field Reports
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Upload <span className="font-mono">.pdf</span>, <span className="font-mono">.docx</span>,{" "}
            <span className="font-mono">.xlsx</span>, <span className="font-mono">.pptx</span>, or{" "}
            <span className="font-mono">.md/.txt</span> files to summarize and extract structured facts with{" "}
            <span className="font-mono">gemini-4-hydrogen</span>.
          </p>
        </div>

        <div className="space-y-3">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.xlsx,.pptx,.txt,.md,.csv"
            onChange={handleFileChange}
            className="hidden"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-9 px-3.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-lg flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5 text-slate-500" />
              <span>Upload Document</span>
            </button>

            <button
              type="button"
              onClick={handleLoadQuickstartGuide}
              className="h-9 px-3 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg"
            >
              Load Quickstart Sample
            </button>
          </div>

          {uploadedFile && (
            <div className="flex items-center gap-2 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
              <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
              <span className="font-medium truncate">{uploadedFile.fileName}</span>
              <span className="text-slate-400">·</span>
              <span className="font-mono text-slate-500 truncate">{uploadedFile.mimeType}</span>
            </div>
          )}

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(["summary", "extract", "qa"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setDocMode(m)}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  docMode === m ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
                }`}
              >
                {m === "summary" ? "Summarize" : m === "extract" ? "Extract Facts" : "Ask Question"}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={docPrompt}
            onChange={(e) => setDocPrompt(e.target.value)}
            placeholder="Optional question or focus area for the document..."
            className="w-full h-9 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-emerald-700"
          />

          <button
            type="button"
            onClick={handleAnalyzeDoc}
            disabled={docLoading || !uploadedFile}
            className="w-full h-10 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg flex items-center justify-center gap-2"
          >
            {docLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Analyzing File...</span>
              </>
            ) : (
              <span>Analyze Document</span>
            )}
          </button>
        </div>

        {docError && (
          <div className="px-3 py-2.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
            {docError}
          </div>
        )}

        {docResult && (
          <div className="border-t border-slate-200 pt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-medium text-slate-800 truncate">{docResult.fileName}</span>
              <span className="font-mono tabular-nums">{docResult.durationMs} ms</span>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-800 leading-relaxed">
              {docResult.summary}
            </div>

            {docResult.answer && (
              <div className="text-xs text-slate-700 leading-relaxed">
                <span className="font-semibold text-slate-900">Response: </span>
                {docResult.answer}
              </div>
            )}

            {docResult.keyPoints.length > 0 && (
              <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
                {docResult.keyPoints.map((pt, i) => (
                  <li key={i}>{pt}</li>
                ))}
              </ul>
            )}

            {docResult.extractedItems.length > 0 && (
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
                {docResult.extractedItems.map((item, i) => (
                  <div key={i} className="px-3 py-2 flex items-start justify-between gap-3 text-xs">
                    <span className="font-medium text-slate-600">{item.label}</span>
                    <span className="text-slate-900 text-right">{item.value}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
