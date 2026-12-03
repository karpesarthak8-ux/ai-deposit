import { Loader2, ShieldAlert, CheckCircle2 } from "lucide-react";
import type { DecisionTriageResult } from "../lib/types.ts";

interface DecisionTriageCardProps {
  triage: DecisionTriageResult | null;
  loading: boolean;
  error: string | null;
  onRunTriage: () => void;
}

const DEPT_LABELS: Record<string, string> = {
  pest_control: "Pest Control (कीड नियंत्रण)",
  disease_management: "Disease Management (रोग व्यवस्थापन)",
  soil_nutrition: "Soil & Nutrition (जमीन व अन्नद्रव्ये)",
  irrigation_schedule: "Irrigation Schedule (सिंचन व्यवस्थापन)",
  crop_insurance: "Crop Insurance & Weather (पीक विमा व हवामान)",
  other: "General Advisory (सामान्य सल्ला)",
};

export function DecisionTriageCard({
  triage,
  loading,
  error,
  onRunTriage,
}: DecisionTriageCardProps) {
  const sortedDepts = triage
    ? Object.entries(triage.department.probabilities)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 4)
    : [];

  return (
    <div className="border border-slate-200 rounded-xl bg-white p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <div className="text-xs text-slate-500">
            Calibrated Triage & Routing · <span className="font-mono">gemini-decision-1</span>
          </div>
          <h3 className="mt-0.5 font-display text-base font-semibold text-slate-900">
            Urgency, Department & Risk Rubric Check
          </h3>
        </div>

        <div className="flex items-center gap-3">
          {triage && (
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {triage.durationMs} ms · 0 output tokens
            </span>
          )}
          <button
            type="button"
            onClick={onRunTriage}
            disabled={loading}
            className="h-9 px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            {loading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Scoring...</span>
              </>
            ) : (
              <span>Run Decision Triage</span>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
          {error}
        </div>
      )}

      {!triage && !loading && (
        <p className="text-sm text-slate-500">
          Evaluate the current farmer query and attached crop photo with calibrated yes/no urgency, department routing, and a 4-level severity rubric.
        </p>
      )}

      {triage && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-1">
          {/* Yes/No Urgency */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
            <div className="text-xs font-medium text-slate-500">Urgency Check (noul)</div>
            <div className="flex items-center gap-2">
              {triage.isUrgent.label ? (
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              )}
              <span className="font-display font-semibold text-sm text-slate-900">
                {triage.isUrgent.label ? "Urgent Field Action" : "Routine Advisory"}
              </span>
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-600">
              P(urgent) = {(triage.isUrgent.probability * 100).toFixed(1)}% · Conf{" "}
              {(triage.isUrgent.confidence * 100).toFixed(1)}%
            </div>
          </div>

          {/* Department Routing */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
            <div className="text-xs font-medium text-slate-500">Routed Department (choice)</div>
            <div className="font-display font-semibold text-sm text-slate-900">
              {DEPT_LABELS[triage.department.choice] || triage.department.choice}
            </div>
            <div className="space-y-1 pt-1">
              {sortedDepts.map(([dept, prob]) => (
                <div key={dept} className="flex items-center justify-between text-xs text-slate-600">
                  <span className="truncate">{dept}</span>
                  <span className="font-mono tabular-nums">{(prob * 100).toFixed(1)}%</span>
                </div>
              ))}
            </div>
          </div>

          {/* Severity Rubric */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
            <div className="text-xs font-medium text-slate-500">Severity Rubric (score)</div>
            <div className="font-mono tabular-nums font-semibold text-sm text-slate-900">
              {triage.severity.score.toFixed(2)} / 3.00 ({(triage.severity.normalized * 100).toFixed(0)}%)
            </div>
            <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-700 rounded-full"
                style={{ width: `${Math.min(100, Math.max(0, triage.severity.normalized * 100))}%` }}
              />
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {triage.severity.topLevelLabel}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
