import { useEffect, useState, type ReactNode } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { buildGrid, formatTime, slotKey } from "@/lib/timetable/slots";
import { DAY_LABELS, type Preferences, type ProjectData } from "@/lib/timetable/types";
import { cn } from "@/lib/utils";

export interface EditorProps {
  data: ProjectData;
  update: (fn: (d: ProjectData) => ProjectData) => void;
  department: string;
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <Label className="text-xs font-medium text-muted-foreground">{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Number box that lets the user clear and retype without snapping to zero mid-edit. */
export function NumberInput({
  value,
  onChange,
  min = 0,
  max = 999,
  className,
  ...rest
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  className?: string;
  id?: string;
  "aria-label"?: string;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => {
    setText((t) => (Number(t) === value ? t : String(value)));
  }, [value]);
  return (
    <Input
      {...rest}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      className={className}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const n = Number(e.target.value);
        if (e.target.value !== "" && Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
      }}
      onBlur={() => setText(String(value))}
    />
  );
}

export function SectionHeader({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="mb-5 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
      <div className="min-w-0">
        <h2 className="text-2xl font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{text}</p>
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed bg-card p-8 text-center">
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Click cells to mark the times someone (or a room) is not available. */
export function AvailabilityGrid({
  prefs,
  value,
  onChange,
}: {
  prefs: Preferences;
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const grid = buildGrid(prefs);
  if (grid.days.length === 0 || grid.periods.length === 0) {
    return <p className="text-sm text-muted-foreground">Set the working days and hours in Preferences first.</p>;
  }
  const set = new Set(value);
  const toggle = (keys: string[]) => {
    const allOn = keys.every((k) => set.has(k));
    const next = new Set(set);
    for (const k of keys) {
      if (allOn) next.delete(k);
      else next.add(k);
    }
    onChange([...next]);
  };
  return (
    <div className="overflow-x-auto">
      <table className="border-separate border-spacing-1 text-xs">
        <thead>
          <tr>
            <th />
            {grid.periods.map((p) => (
              <th key={p.index} className="px-1 font-mono font-normal text-muted-foreground">
                {formatTime(p.start)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.days.map((day) => {
            const usable = grid.periods.slice(0, day.periodCount);
            return (
              <tr key={day.key}>
                <th className="pr-2 text-left font-medium">
                  <button
                    type="button"
                    className="hover:underline"
                    onClick={() => toggle(usable.map((p) => slotKey(day.key, p.start)))}
                    title="Toggle the whole day"
                  >
                    {DAY_LABELS[day.key].slice(0, 3)}
                  </button>
                </th>
                {grid.periods.map((p) => {
                  const key = slotKey(day.key, p.start);
                  const off = set.has(key);
                  if (p.index >= day.periodCount) {
                    return <td key={p.index} className="h-7 min-w-12 rounded bg-muted/50" />;
                  }
                  return (
                    <td key={p.index}>
                      <button
                        type="button"
                        aria-pressed={off}
                        aria-label={`${DAY_LABELS[day.key]} ${formatTime(p.start)} ${off ? "unavailable" : "available"}`}
                        onClick={() => toggle([key])}
                        className={cn(
                          "h-7 w-full min-w-12 rounded border text-[10px] font-medium transition-colors",
                          off
                            ? "border-destructive/40 bg-destructive/15 text-destructive"
                            : "border-success/30 bg-success/10 text-success hover:bg-success/20",
                        )}
                      >
                        {off ? "Away" : "Free"}
                      </button>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-muted-foreground">Click a time to mark it away. Click a day name to toggle the whole day.</p>
    </div>
  );
}
