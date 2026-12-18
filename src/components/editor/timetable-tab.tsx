import { AlertTriangle, CheckCircle2, Download, Info, Loader2, Printer, Shuffle, Sparkles, XCircle } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { downloadBlob, timetableCsv } from "@/lib/timetable/export";
import { buildGrid, formatTime, periodLabel } from "@/lib/timetable/slots";
import {
  DAY_LABELS,
  hashInput,
  sectionLabel,
  type DayKey,
  type Placement,
  type TimetableResult,
} from "@/lib/timetable/types";
import { checkTimetable } from "@/lib/timetable/validate";
import { cn } from "@/lib/utils";

import { SectionHeader, type EditorProps } from "./shared";

type Mode = "section" | "faculty" | "room" | "day";

interface Props extends EditorProps {
  projectName: string;
  result: TimetableResult | null;
  generating: boolean;
  onGenerate: (seed: number) => void;
}

export function TimetableTab({ data, department, projectName, result, generating, onGenerate }: Props) {
  const grid = useMemo(() => buildGrid(data.prefs), [data.prefs]);
  const [mode, setMode] = useState<Mode>("section");
  const [pick, setPick] = useState<Record<Mode, string>>({ section: "", faculty: "", room: "", day: "" });
  const [week, setWeek] = useState(0);

  const stale = result !== null && result.inputHash !== hashInput(data);
  const clashes = useMemo(
    () => (result && !stale ? checkTimetable(data, result).filter((c) => c.type !== "hours-missing") : []),
    [data, result, stale],
  );
  const ready = data.sections.length > 0 && data.subjects.length > 0 && data.faculty.length > 0;
  const missing = [
    data.faculty.length === 0 && "faculty",
    data.sections.length === 0 && "sections",
    data.subjects.length === 0 && "subjects",
  ].filter(Boolean);

  const generate = (
    <Button size="lg" disabled={!ready || generating} onClick={() => onGenerate(1)}>
      {generating ? <Loader2 className="animate-spin" /> : <Sparkles />}
      {generating ? "Generating…" : result ? "Generate again" : "Generate timetable"}
    </Button>
  );

  const options: Record<Mode, { id: string; label: string }[]> = {
    section: data.sections.map((s) => ({ id: s.id, label: sectionLabel(s) })),
    faculty: data.faculty.map((f) => ({ id: f.id, label: f.name || "Unnamed" })),
    room: data.rooms.map((r) => ({ id: r.id, label: r.name })),
    day: grid.days.map((d) => ({ id: d.key, label: DAY_LABELS[d.key] })),
  };
  const selected = options[mode].find((o) => o.id === pick[mode]) ?? options[mode][0];
  const weekCount = result?.weekCount ?? 1;
  const w = Math.min(week, weekCount - 1);

  const columns =
    mode === "day"
      ? data.sections.map((s) => ({ key: s.id, label: sectionLabel(s), day: (selected?.id ?? "mon") as DayKey }))
      : grid.days.map((d) => ({ key: d.key, label: DAY_LABELS[d.key], day: d.key }));

  const inColumn = (pl: Placement, colKey: string): boolean => {
    if (!pl.weeks.includes(w)) return false;
    if (mode === "day") return pl.day === selected?.id && pl.sectionIds.includes(colKey);
    if (pl.day !== colKey || !selected) return false;
    if (mode === "section") return pl.sectionIds.includes(selected.id);
    if (mode === "faculty") return pl.facultyIds.includes(selected.id);
    return pl.roomIds.includes(selected.id);
  };

  const tone = (subjectId: string) => `tone-${(Math.max(0, data.subjects.findIndex((s) => s.id === subjectId)) % 8) + 1}`;
  const names = <T extends { id: string }>(list: T[], ids: string[], f: (t: T) => string) =>
    ids
      .map((id) => list.find((x) => x.id === id))
      .filter((x): x is T => Boolean(x))
      .map(f)
      .join(", ");

  const errors = result?.issues.filter((i) => i.level === "error") ?? [];
  const warnings = result?.issues.filter((i) => i.level === "warning") ?? [];
  const infos = result?.issues.filter((i) => i.level === "info") ?? [];

  return (
    <div>
      <div className="print:hidden">
        <SectionHeader
          title="Timetable"
          text="The scheduler assigns faculty, rooms and time slots, then checks the result for clashes."
          action={generate}
        />
        {!ready && (
          <p className="mb-4 rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
            Add {missing.join(", ")} before generating.
          </p>
        )}
      </div>

      {!result ? (
        <div className="ruled-paper rounded-xl border bg-card p-10 text-center print:hidden">
          <h3 className="text-xl font-semibold">No timetable yet</h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            When the setup is ready, press Generate timetable. Faculty are allocated automatically — you do not choose
            who teaches each slot.
          </p>
        </div>
      ) : (
        <>
          <div className="mb-4 grid gap-3 print:hidden">
            {stale && (
              <div className="flex items-start gap-3 rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
                <p>The setup has changed since this timetable was generated. Generate again to bring it up to date.</p>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-4">
              <Stat label="Sessions placed" value={`${result.stats.placed} / ${result.stats.sessions}`} good={result.stats.placed === result.stats.sessions} />
              <Stat label="Clashes found" value={stale ? "—" : String(clashes.length)} good={clashes.length === 0} />
              <Stat label="Problems" value={String(errors.length)} good={errors.length === 0} />
              <Stat label="Arrangements tried" value={String(result.stats.attempts)} good />
            </div>
            {(errors.length > 0 || warnings.length > 0 || infos.length > 0 || clashes.length > 0) && (
              <ul className="grid gap-2 rounded-xl border bg-card p-4 text-sm">
                {clashes.map((c, i) => (
                  <li key={`c${i}`} className="flex gap-2">
                    <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" /> {c.message}
                  </li>
                ))}
                {errors.map((e, i) => (
                  <li key={`e${i}`} className="flex gap-2">
                    <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" /> {e.message}
                  </li>
                ))}
                {warnings.map((e, i) => (
                  <li key={`w${i}`} className="flex gap-2">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" /> {e.message}
                  </li>
                ))}
                {infos.map((e, i) => (
                  <li key={`i${i}`} className="flex gap-2">
                    <Info className="mt-0.5 size-4 shrink-0 text-primary" /> {e.message}
                  </li>
                ))}
              </ul>
            )}
            {errors.length === 0 && clashes.length === 0 && !stale && (
              <p className="flex items-center gap-2 text-sm text-success">
                <CheckCircle2 className="size-4" /> Every session is placed with no faculty, section or room clashes.
              </p>
            )}
          </div>

          <div className="mb-3 flex flex-wrap items-center gap-2 print:hidden">
            <ToggleGroup type="single" variant="outline" size="sm" value={mode} aria-label="View by" onValueChange={(v) => v && setMode(v as Mode)}>
              <ToggleGroupItem value="section">By section</ToggleGroupItem>
              <ToggleGroupItem value="faculty">By faculty</ToggleGroupItem>
              <ToggleGroupItem value="room">By room</ToggleGroupItem>
              <ToggleGroupItem value="day">All sections</ToggleGroupItem>
            </ToggleGroup>
            {options[mode].length > 0 && (
              <Select value={selected?.id ?? ""} onValueChange={(v) => setPick((p) => ({ ...p, [mode]: v }))}>
                <SelectTrigger className="h-8 w-52" aria-label="Show timetable for">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {options[mode].map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {weekCount > 1 && (
              <ToggleGroup type="single" variant="outline" size="sm" value={String(w)} aria-label="Week" onValueChange={(v) => v && setWeek(Number(v))}>
                <ToggleGroupItem value="0">Week A</ToggleGroupItem>
                <ToggleGroupItem value="1">Week B</ToggleGroupItem>
              </ToggleGroup>
            )}
            <div className="ml-auto flex gap-2">
              <Button variant="outline" size="sm" disabled={generating} onClick={() => onGenerate(result.seed + 1)}>
                <Shuffle /> Try another arrangement
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  downloadBlob(
                    new Blob([timetableCsv(data, result)], { type: "text/csv;charset=utf-8" }),
                    `${(projectName || "timetable").replace(/[^\w-]+/g, "-")}.csv`,
                  )
                }
              >
                <Download /> Export CSV
              </Button>
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                <Printer /> Print
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border bg-card p-3 print:border-0 print:p-0">
            <p className="mb-2 hidden text-lg font-semibold print:block">
              {department} · {selected?.label} {weekCount > 1 ? `· Week ${w === 0 ? "A" : "B"}` : ""}
            </p>
            {columns.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">Nothing to show in this view.</p>
            ) : (
              <table className="w-full min-w-[720px] table-fixed border-separate border-spacing-1 text-sm">
                <thead>
                  <tr>
                    <th className="w-24 text-left font-mono text-[11px] font-normal uppercase tracking-wider text-muted-foreground">Time</th>
                    {columns.map((c) => (
                      <th key={c.key} className="pb-1 text-left text-xs font-semibold">
                        {c.label}
                        {mode !== "day" && data.prefs.days[c.day] === "half" && (
                          <span className="ml-1.5 rounded bg-marigold/40 px-1 font-mono text-[10px] font-normal text-marigold-foreground">half</span>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {grid.periods.map((per, p) => {
                    const prev = grid.periods[p - 1];
                    return [
                      prev && prev.block !== per.block ? (
                        <tr key={`b${p}`}>
                          <td className="py-1 font-mono text-[11px] text-muted-foreground">{formatTime(prev.end)}</td>
                          <td colSpan={columns.length} className="rounded bg-muted py-1 text-center font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
                            {data.prefs.breaks.find((b) => b.start <= `${String(Math.floor(prev.end / 60)).padStart(2, "0")}:${String(prev.end % 60).padStart(2, "0")}` && b.end > `${String(Math.floor(prev.end / 60)).padStart(2, "0")}:${String(prev.end % 60).padStart(2, "0")}`)?.label ?? "Break"}
                          </td>
                        </tr>
                      ) : null,
                      <tr key={p}>
                        <td className="align-top font-mono text-[11px] leading-tight text-muted-foreground">{periodLabel(per)}</td>
                        {columns.map((c) => {
                          const day = grid.days.find((d) => d.key === c.day);
                          const here = result.placements.filter((pl) => inColumn(pl, c.key));
                          const starts = here.filter((pl) => pl.period === p);
                          const covered = here.some((pl) => pl.period < p && pl.period + pl.length > p);
                          if (covered) return null;
                          if (!day || p >= day.periodCount) {
                            return <td key={c.key} className="h-16 rounded-md bg-muted/40" aria-label="No classes" />;
                          }
                          if (starts.length === 0) {
                            return <td key={c.key} className="h-16 rounded-md border border-dashed" />;
                          }
                          const span = Math.max(...starts.map((s) => s.length));
                          return (
                            <td key={c.key} rowSpan={span} className="h-16 p-0 align-top">
                              <div className="flex h-full flex-col gap-1">
                                {starts.map((pl) => {
                                  const sub = data.subjects.find((s) => s.id === pl.subjectId);
                                  return (
                                    <div key={pl.id} className={cn("flex-1 rounded-md px-2 py-1.5", tone(pl.subjectId))}>
                                      <p className="truncate font-semibold leading-tight text-ink" title={sub?.name}>
                                        {sub?.name ?? "Subject"}
                                      </p>
                                      <p className="font-mono text-[10px] text-ink/60">
                                        {sub?.code}
                                        {pl.kind === "lab" && " · LAB"}
                                        {sub?.kind === "elective" && " · ELECTIVE"}
                                        {weekCount > 1 && pl.weeks.length === 1 && ` · WEEK ${pl.weeks[0] === 0 ? "A" : "B"} ONLY`}
                                      </p>
                                      {mode !== "faculty" && (
                                        <p className="truncate text-xs text-ink/80">{names(data.faculty, pl.facultyIds, (f) => f.name || "Unnamed")}</p>
                                      )}
                                      {(mode === "faculty" || mode === "room") && (
                                        <p className="truncate text-xs text-ink/80">{names(data.sections, pl.sectionIds, sectionLabel)}</p>
                                      )}
                                      {mode !== "room" && pl.roomIds.length > 0 && (
                                        <p className="truncate text-[11px] text-ink/60">{names(data.rooms, pl.roomIds, (r) => r.name)}</p>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </td>
                          );
                        })}
                      </tr>,
                    ];
                  })}
                </tbody>
              </table>
            )}
          </div>

          <div className="mt-6 rounded-xl border bg-card p-4 print:hidden">
            <h3 className="text-lg font-semibold">Faculty workload</h3>
            <p className="text-sm text-muted-foreground">Weekly teaching hours allocated against each person's limit.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {data.faculty.map((f) => {
                const h = Math.max(0, ...(result.facultyHours[f.id] ?? [0]));
                const pct = Math.min(100, (h / Math.max(1, f.maxHours)) * 100);
                return (
                  <div key={f.id}>
                    <div className="flex justify-between text-sm">
                      <span className="truncate">{f.name || "Unnamed"}</span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {Number.isInteger(h) ? h : h.toFixed(1)} / {f.maxHours} h
                      </span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-secondary">
                      <div className={cn("h-full rounded-full", pct >= 100 ? "bg-marigold" : "bg-primary")} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, good }: { label: string; value: string; good: boolean }) {
  return (
    <div className="rounded-lg border bg-card px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("font-mono text-xl font-medium", good ? "text-foreground" : "text-destructive")}>{value}</p>
    </div>
  );
}
