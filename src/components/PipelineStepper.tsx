import { CheckCircle2, Circle, Loader2, AlertCircle } from "lucide-react";
import type { StepStatus } from "../lib/types.ts";

export interface StepIndicatorItem {
  id: "stt" | "kb" | "solve" | "tts";
  index: string;
  title: string;
  titleMr: string;
  model: string;
  status: StepStatus;
  durationMs?: number;
}

interface PipelineStepperProps {
  steps: StepIndicatorItem[];
  activeStepId: string;
  onSelectStep: (id: "stt" | "kb" | "solve" | "tts") => void;
}

export function PipelineStepper({
  steps,
  activeStepId,
  onSelectStep,
}: PipelineStepperProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-xl bg-white overflow-hidden">
      {steps.map((step, idx) => {
        const isActive = activeStepId === step.id;
        return (
          <button
            key={step.id}
            type="button"
            onClick={() => onSelectStep(step.id)}
            className={`text-left px-4 py-3.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-700 ${
              idx > 0 ? "border-t sm:border-t-0 sm:border-l border-slate-200" : ""
            } ${
              isActive
                ? "bg-emerald-50/60"
                : "bg-white hover:bg-slate-50"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono tabular-nums text-slate-500">
                Step {step.index}
              </span>
              <span className="flex items-center gap-1.5 text-xs font-medium">
                {step.status === "running" && (
                  <>
                    <Loader2 className="w-3.5 h-3.5 text-amber-600 animate-spin" />
                    <span className="text-amber-700">Processing</span>
                  </>
                )}
                {step.status === "completed" && (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                    <span className="text-emerald-700 tabular-nums font-mono">
                      {step.durationMs !== undefined ? `${step.durationMs} ms` : "Done"}
                    </span>
                  </>
                )}
                {step.status === "error" && (
                  <>
                    <AlertCircle className="w-3.5 h-3.5 text-red-600" />
                    <span className="text-red-700">Failed</span>
                  </>
                )}
                {step.status === "idle" && (
                  <>
                    <Circle className="w-3.5 h-3.5 text-slate-300" />
                    <span className="text-slate-400">Waiting</span>
                  </>
                )}
              </span>
            </div>

            <div className="mt-1.5 font-display font-semibold text-sm text-slate-900 truncate">
              {step.title}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 truncate">
              {step.titleMr} · <span className="font-mono">{step.model}</span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
