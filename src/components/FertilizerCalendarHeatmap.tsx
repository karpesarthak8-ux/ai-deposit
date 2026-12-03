import { useEffect, useMemo, useRef, useState } from "react";
import * as d3 from "d3";
import { CalendarDays } from "lucide-react";
import type { FertilizerRecommendation } from "../lib/types.ts";

export type SeasonKey = "rabi" | "kharif" | "summer";

interface SeasonMeta {
  key: SeasonKey;
  labelEn: string;
  labelMr: string;
  rangeLabel: string;
  startMonthZeroBased: number; // 0 = Jan, 5 = Jun, 9 = Oct, 1 = Feb
}

const SEASONS: Record<SeasonKey, SeasonMeta> = {
  rabi: {
    key: "rabi",
    labelEn: "Rabi",
    labelMr: "रब्बी",
    rangeLabel: "Oct – Feb",
    startMonthZeroBased: 9,
  },
  kharif: {
    key: "kharif",
    labelEn: "Kharif",
    labelMr: "खरीप",
    rangeLabel: "Jun – Oct",
    startMonthZeroBased: 5,
  },
  summer: {
    key: "summer",
    labelEn: "Summer",
    labelMr: "उन्हाळी",
    rangeLabel: "Feb – Jun",
    startMonthZeroBased: 1,
  },
};

export function detectCurrentSeason(date = new Date()): SeasonKey {
  const m = date.getMonth();
  if (m >= 5 && m <= 8) return "kharif";
  if (m >= 9 || m === 0) return "rabi";
  return "summer";
}

function getSeasonAnchorDate(season: SeasonKey, referenceDate = new Date()): Date {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  if (season === "rabi") {
    const startYear = month === 0 ? year - 1 : year;
    return new Date(startYear, 9, 1);
  }
  if (season === "kharif") {
    return new Date(year, 5, 1);
  }
  return new Date(year, 1, 1);
}

interface ResolvedWindow {
  item: FertilizerRecommendation;
  index: number;
  startDay: number;
  endDay: number;
  priority: number;
}

function inferStageDays(item: FertilizerRecommendation, idx: number, total: number): ResolvedWindow {
  const rawText = `${item.stageMr} ${item.applicationMethodMr}`.toLowerCase();

  let fallbackStart = Math.round((idx / Math.max(total, 1)) * 85);
  let fallbackEnd = fallbackStart + 10;
  let fallbackPriority = 3;

  if (
    rawText.includes("पेरणी") ||
    rawText.includes("लागवड") ||
    rawText.includes("मशागत") ||
    rawText.includes("basal") ||
    rawText.includes("sowing")
  ) {
    fallbackStart = 0;
    fallbackEnd = 7;
    fallbackPriority = 4;
  } else if (rawText.includes("फुटवे") || rawText.includes("वाढ") || rawText.includes("३०")) {
    fallbackStart = 21;
    fallbackEnd = 35;
    fallbackPriority = 3;
  } else if (rawText.includes("फुल") || rawText.includes("पात्या") || rawText.includes("४५") || rawText.includes("५०")) {
    fallbackStart = 42;
    fallbackEnd = 56;
    fallbackPriority = 4;
  } else if (rawText.includes("बोंड") || rawText.includes("शेंगा") || rawText.includes("फळ") || rawText.includes("६०")) {
    fallbackStart = 58;
    fallbackEnd = 76;
    fallbackPriority = 3;
  } else if (rawText.includes("दाणे") || rawText.includes("पक्व") || rawText.includes("७५") || rawText.includes("९०")) {
    fallbackStart = 77;
    fallbackEnd = 98;
    fallbackPriority = 2;
  }

  const startDay =
    typeof item.startDay === "number" && Number.isFinite(item.startDay)
      ? Math.max(0, Math.min(130, item.startDay))
      : fallbackStart;
  const endDay =
    typeof item.endDay === "number" && Number.isFinite(item.endDay)
      ? Math.max(startDay + 5, Math.min(139, item.endDay))
      : fallbackEnd;
  const priority =
    typeof item.priorityLevel === "number" && item.priorityLevel >= 1 && item.priorityLevel <= 4
      ? Math.round(item.priorityLevel)
      : fallbackPriority;

  return { item, index: idx, startDay, endDay, priority };
}

interface CalendarWeek {
  weekIndex: number;
  startDate: Date;
  endDate: Date;
  startDay: number;
  endDay: number;
  monthLabel: string;
  dayLabel: string;
  dateRangeLabel: string;
  isCurrentWeek: boolean;
}

interface HeatmapCell {
  rowIndex: number;
  weekIndex: number;
  window: ResolvedWindow;
  week: CalendarWeek;
  intensity: number; // 0 = inactive, 1..4 = priority
  isPeakWeek: boolean;
}

interface FertilizerCalendarHeatmapProps {
  recommendations: FertilizerRecommendation[];
  selectedStageIndex: number | null;
  onSelectStage: (idx: number | null) => void;
}

const TOTAL_WEEKS = 20;
const INTENSITY_COLORS = ["#f1f5f9", "#d1fae5", "#6ee7b7", "#10b981", "#047857"];
const INTENSITY_LABELS = ["Rest", "Light", "Moderate", "High", "Critical Dose"];

export function FertilizerCalendarHeatmap({
  recommendations,
  selectedStageIndex,
  onSelectStage,
}: FertilizerCalendarHeatmapProps) {
  const currentSeason = useMemo(() => detectCurrentSeason(), []);
  const [season, setSeason] = useState<SeasonKey>(currentSeason);
  const [hoveredCell, setHoveredCell] = useState<HeatmapCell | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [pinnedCell, setPinnedCell] = useState<HeatmapCell | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const resolvedWindows = useMemo(
    () =>
      recommendations.map((item, idx) =>
        inferStageDays(item, idx, recommendations.length)
      ),
    [recommendations]
  );

  const weeks = useMemo<CalendarWeek[]>(() => {
    const anchor = getSeasonAnchorDate(season);
    const today = new Date();
    const todayMs = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const monthFmt = new Intl.DateTimeFormat("en-US", { month: "short" });
    const fullFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

    return Array.from({ length: TOTAL_WEEKS }, (_, w) => {
      const startDay = w * 7;
      const endDay = startDay + 6;
      const startDate = new Date(anchor.getTime());
      startDate.setDate(anchor.getDate() + startDay);
      const endDate = new Date(anchor.getTime());
      endDate.setDate(anchor.getDate() + endDay);

      const sMs = startDate.getTime();
      const eMs = endDate.getTime();

      return {
        weekIndex: w,
        startDate,
        endDate,
        startDay,
        endDay,
        monthLabel: monthFmt.format(startDate),
        dayLabel: String(startDate.getDate()),
        dateRangeLabel: `${fullFmt.format(startDate)} – ${fullFmt.format(endDate)}`,
        isCurrentWeek: todayMs >= sMs && todayMs <= eMs,
      };
    });
  }, [season]);

  const cells = useMemo<HeatmapCell[]>(() => {
    const out: HeatmapCell[] = [];
    resolvedWindows.forEach((win, rowIndex) => {
      weeks.forEach((week) => {
        const overlaps = win.startDay <= week.endDay && win.endDay >= week.startDay;
        const midDay = (win.startDay + win.endDay) / 2;
        const isPeakWeek = overlaps && midDay >= week.startDay && midDay <= week.endDay;
        let intensity = 0;
        if (overlaps) {
          intensity = isPeakWeek ? win.priority : Math.max(1, win.priority - 1);
        }
        out.push({
          rowIndex,
          weekIndex: week.weekIndex,
          window: win,
          week,
          intensity,
          isPeakWeek,
        });
      });
    });
    return out;
  }, [resolvedWindows, weeks]);

  useEffect(() => {
    setPinnedCell(null);
  }, [recommendations, season]);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || resolvedWindows.length === 0) return;

    const svg = d3.select(svgEl);
    svg.selectAll("*").remove();

    const margin = { top: 44, right: 20, bottom: 20, left: 190 };
    const cellW = 30;
    const cellH = 34;
    const cellGap = 4;
    const gridW = TOTAL_WEEKS * (cellW + cellGap);
    const gridH = resolvedWindows.length * (cellH + cellGap);
    const totalW = margin.left + gridW + margin.right;
    const totalH = margin.top + gridH + margin.bottom;

    svg
      .attr("viewBox", `0 0 ${totalW} ${totalH}`)
      .attr("preserveAspectRatio", "xMidYMid meet");

    const xScale = d3
      .scaleBand<number>()
      .domain(weeks.map((w) => w.weekIndex))
      .range([0, gridW])
      .paddingInner(0.14);

    const yScale = d3
      .scaleBand<number>()
      .domain(resolvedWindows.map((_, i) => i))
      .range([0, gridH])
      .paddingInner(0.18);

    const colorScale = d3
      .scaleOrdinal<number, string>()
      .domain([0, 1, 2, 3, 4])
      .range(INTENSITY_COLORS);

    const root = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

    // Month header bands grouped cleanly along the top axis
    const monthSpans: Array<{ label: string; startIdx: number; count: number }> = [];
    weeks.forEach((w) => {
      const last = monthSpans[monthSpans.length - 1];
      if (last && last.label === w.monthLabel) {
        last.count += 1;
      } else {
        monthSpans.push({ label: w.monthLabel, startIdx: w.weekIndex, count: 1 });
      }
    });

    const monthGroup = root.append("g").attr("class", "month-headers");
    monthGroup
      .selectAll("text.month-label")
      .data(monthSpans)
      .join("text")
      .attr("class", "month-label")
      .attr("x", (d) => xScale(d.startIdx) ?? 0)
      .attr("y", -24)
      .attr("font-size", "11px")
      .attr("font-weight", "600")
      .attr("fill", "#334155")
      .text((d) => d.label);

    // Week start day numbers
    const dayAxis = root.append("g").attr("class", "week-day-labels");
    dayAxis
      .selectAll("text.day-label")
      .data(weeks)
      .join("text")
      .attr("class", "day-label")
      .attr("x", (d) => (xScale(d.weekIndex) ?? 0) + xScale.bandwidth() / 2)
      .attr("y", -8)
      .attr("text-anchor", "middle")
      .attr("font-size", "10px")
      .attr("font-family", "JetBrains Mono, monospace")
      .attr("font-weight", (d) => (d.isCurrentWeek ? "700" : "500"))
      .attr("fill", (d) => (d.isCurrentWeek ? "#047857" : "#64748b"))
      .text((d) => d.dayLabel);

    // Highlight current calendar week column when active season contains today
    const currentWeek = weeks.find((w) => w.isCurrentWeek);
    if (currentWeek) {
      const cx = (xScale(currentWeek.weekIndex) ?? 0) + xScale.bandwidth() / 2;
      root
        .append("line")
        .attr("x1", cx)
        .attr("x2", cx)
        .attr("y1", -4)
        .attr("y2", gridH + 6)
        .attr("stroke", "#047857")
        .attr("stroke-width", 1.5)
        .attr("stroke-dasharray", "3 3");

      root
        .append("text")
        .attr("x", cx)
        .attr("y", gridH + 17)
        .attr("text-anchor", "middle")
        .attr("font-size", "9px")
        .attr("font-weight", "600")
        .attr("fill", "#047857")
        .text("Now");
    }

    // Y-axis fertilizer & stage labels
    const yAxis = root.append("g").attr("class", "fertilizer-labels");
    resolvedWindows.forEach((win, i) => {
      const yPos = (yScale(i) ?? 0) + yScale.bandwidth() / 2;
      const isSelected = selectedStageIndex === i;

      const labelGroup = yAxis
        .append("g")
        .style("cursor", "pointer")
        .on("click", () => {
          onSelectStage(selectedStageIndex === i ? null : i);
        });

      const truncatedName =
        win.item.fertilizerNameMr.length > 22
          ? `${win.item.fertilizerNameMr.slice(0, 21)}…`
          : win.item.fertilizerNameMr;

      labelGroup
        .append("text")
        .attr("x", -12)
        .attr("y", yPos - 2)
        .attr("text-anchor", "end")
        .attr("font-size", "11px")
        .attr("font-weight", isSelected ? "700" : "600")
        .attr("fill", isSelected ? "#047857" : "#0f172a")
        .text(truncatedName);

      const stageShort =
        win.item.stageMr.length > 26
          ? `${win.item.stageMr.slice(0, 25)}…`
          : win.item.stageMr;

      labelGroup
        .append("text")
        .attr("x", -12)
        .attr("y", yPos + 11)
        .attr("text-anchor", "end")
        .attr("font-size", "10px")
        .attr("fill", "#64748b")
        .text(stageShort);
    });

    // Render calendar heatmap cells
    const cellGroup = root.append("g").attr("class", "heatmap-cells");
    cellGroup
      .selectAll<SVGRectElement, HeatmapCell>("rect.cal-cell")
      .data(cells)
      .join("rect")
      .attr("class", "cal-cell")
      .attr("x", (d) => xScale(d.weekIndex) ?? 0)
      .attr("y", (d) => yScale(d.rowIndex) ?? 0)
      .attr("width", xScale.bandwidth())
      .attr("height", yScale.bandwidth())
      .attr("rx", 4)
      .attr("fill", (d) => colorScale(d.intensity))
      .attr("stroke", (d) => {
        if (
          pinnedCell &&
          pinnedCell.rowIndex === d.rowIndex &&
          pinnedCell.weekIndex === d.weekIndex
        ) {
          return "#0f172a";
        }
        if (selectedStageIndex === d.rowIndex && d.intensity > 0) {
          return "#065f46";
        }
        if (d.week.isCurrentWeek) {
          return "#94a3b8";
        }
        return "transparent";
      })
      .attr("stroke-width", (d) =>
        pinnedCell &&
        pinnedCell.rowIndex === d.rowIndex &&
        pinnedCell.weekIndex === d.weekIndex
          ? 2
          : 1.2
      )
      .attr("opacity", (d) =>
        selectedStageIndex !== null && selectedStageIndex !== d.rowIndex && d.intensity > 0
          ? 0.45
          : 1
      )
      .style("cursor", "pointer")
      .on("mouseenter", function (event, d) {
        d3.select(this).attr("stroke", "#0f172a").attr("stroke-width", 1.5);
        setHoveredCell(d);
        if (containerRef.current) {
          const rect = containerRef.current.getBoundingClientRect();
          setTooltipPos({
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
          });
        }
      })
      .on("mousemove", function (event) {
        if (containerRef.current) {
          const rect = containerRef.current.getBoundingClientRect();
          setTooltipPos({
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
          });
        }
      })
      .on("mouseleave", function (_event, d) {
        const isPinned =
          pinnedCell &&
          pinnedCell.rowIndex === d.rowIndex &&
          pinnedCell.weekIndex === d.weekIndex;
        d3.select(this)
          .attr(
            "stroke",
            isPinned
              ? "#0f172a"
              : selectedStageIndex === d.rowIndex && d.intensity > 0
              ? "#065f46"
              : d.week.isCurrentWeek
              ? "#94a3b8"
              : "transparent"
          )
          .attr("stroke-width", isPinned ? 2 : 1.2);
        setHoveredCell(null);
      })
      .on("click", (_event, d) => {
        setPinnedCell((prev) =>
          prev && prev.rowIndex === d.rowIndex && prev.weekIndex === d.weekIndex ? null : d
        );
        onSelectStage(d.rowIndex);
      });
  }, [cells, weeks, resolvedWindows, selectedStageIndex, pinnedCell, onSelectStage]);

  const activeDetailCell = pinnedCell || hoveredCell;
  const seasonMeta = SEASONS[season];

  return (
    <div className="border-t border-slate-200 bg-white px-4 py-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CalendarDays className="w-4 h-4 text-emerald-700 shrink-0" />
          <div>
            <div className="text-xs font-semibold text-slate-800">
              Seasonal Application Calendar Heatmap ({seasonMeta.labelMr} · {seasonMeta.labelEn}{" "}
              {seasonMeta.rangeLabel})
            </div>
            <div className="text-[11px] text-slate-500">
              Weekly application schedule from sowing to harvest. Hover or click any calendar cell to inspect exact dates and dosage.
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
            {(["rabi", "kharif", "summer"] as const).map((key) => {
              const meta = SEASONS[key];
              const isCurrent = key === currentSeason;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSeason(key)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                    season === key
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {meta.labelEn}
                  {isCurrent ? " (Current)" : ""}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
            <span>Rest</span>
            {INTENSITY_COLORS.map((hex, i) => (
              <span
                key={hex}
                title={INTENSITY_LABELS[i]}
                className="inline-block w-3 h-3 rounded-sm border border-slate-200/60"
                style={{ backgroundColor: hex }}
              />
            ))}
            <span>Peak Dose</span>
          </div>
        </div>
      </div>

      {/* Interactive D3 SVG Container */}
      <div ref={containerRef} className="relative w-full overflow-x-auto">
        <svg
          ref={svgRef}
          className="w-full min-w-[660px] h-auto select-none block"
          role="img"
          aria-label="Seasonal fertilizer application calendar heatmap"
        />

        {hoveredCell && (
          <div
            className="pointer-events-none absolute z-20 w-64 rounded-lg bg-slate-900 text-white p-3 text-xs shadow-lg"
            style={{
              left: Math.min(Math.max(12, tooltipPos.x + 12), 460),
              top: Math.max(8, tooltipPos.y - 10),
            }}
          >
            <div className="font-mono text-[11px] text-emerald-300">
              {hoveredCell.week.dateRangeLabel} · Day {hoveredCell.week.startDay}–{hoveredCell.week.endDay}
            </div>
            <div className="mt-1 font-semibold text-white">
              {hoveredCell.window.item.fertilizerNameMr}
            </div>
            {hoveredCell.intensity > 0 ? (
              <div className="mt-1 space-y-0.5 text-[11px] text-slate-200">
                <div>Stage: {hoveredCell.window.item.stageMr}</div>
                <div>Dose: {hoveredCell.window.item.dosageMr}</div>
                <div className="text-slate-300">
                  Method: {hoveredCell.window.item.applicationMethodMr}
                </div>
              </div>
            ) : (
              <div className="mt-1 text-[11px] text-slate-400">
                No scheduled application this week ({hoveredCell.window.item.stageMr}: Day{" "}
                {hoveredCell.window.startDay}–{hoveredCell.window.endDay}).
              </div>
            )}
          </div>
        )}
      </div>

      {/* Selected / Inspected Cell Summary Strip */}
      <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        {activeDetailCell ? (
          <>
            <div className="flex flex-wrap items-center gap-2 text-slate-700">
              <span className="font-mono font-semibold text-emerald-800">
                {activeDetailCell.week.dateRangeLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-slate-900">
                {activeDetailCell.window.item.fertilizerNameMr}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {activeDetailCell.intensity > 0
                  ? `${activeDetailCell.window.item.dosageMr} (${activeDetailCell.window.item.applicationMethodMr})`
                  : `Scheduled Day ${activeDetailCell.window.startDay}–${activeDetailCell.window.endDay} (${activeDetailCell.window.item.stageMr})`}
              </span>
            </div>
            {pinnedCell && (
              <button
                type="button"
                onClick={() => {
                  setPinnedCell(null);
                  onSelectStage(null);
                }}
                className="text-[11px] text-slate-500 hover:text-slate-800"
              >
                Clear selection
              </button>
            )}
          </>
        ) : (
          <span className="text-slate-500">
            Active season: <strong className="text-slate-700">{seasonMeta.labelEn}</strong> ({seasonMeta.rangeLabel}). Hover or click a green week block to view application dates and dosage.
          </span>
        )}
      </div>
    </div>
  );
}
