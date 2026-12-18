import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { buildGrid, periodLabel } from "@/lib/timetable/slots";
import { DAY_KEYS, DAY_LABELS, uid, type DayType, type Preferences } from "@/lib/timetable/types";

import { Field, NumberInput, SectionHeader, type EditorProps } from "./shared";

export function PreferencesTab({ data, update }: EditorProps) {
  const prefs = data.prefs;
  const set = (p: Partial<Preferences>) => update((d) => ({ ...d, prefs: { ...d.prefs, ...p } }));
  const grid = buildGrid(prefs);
  const full = DAY_KEYS.filter((k) => prefs.days[k] === "full");
  const half = DAY_KEYS.filter((k) => prefs.days[k] === "half");
  const halfPeriods = grid.days.find((d) => d.type === "half")?.overflowFrom ?? 0;

  return (
    <div>
      <SectionHeader title="Timetable preferences" text="Working days, full and half days, timings, breaks and the weekly pattern." />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border bg-card p-4">
          <h3 className="text-lg font-semibold">Working days</h3>
          <div className="mt-1 flex gap-4 text-sm text-muted-foreground">
            <span>
              <span className="font-mono text-base font-medium text-foreground">{full.length}</span> full days
            </span>
            <span>
              <span className="font-mono text-base font-medium text-foreground">{half.length}</span> half days
            </span>
          </div>
          <div className="mt-4 grid gap-2">
            {DAY_KEYS.map((k) => (
              <div key={k} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                <span className="text-sm font-medium">{DAY_LABELS[k]}</span>
                <ToggleGroup
                  type="single"
                  size="sm"
                  variant="outline"
                  value={prefs.days[k]}
                  aria-label={`${DAY_LABELS[k]} day type`}
                  onValueChange={(v) => v && set({ days: { ...prefs.days, [k]: v as DayType } })}
                >
                  <ToggleGroupItem value="full" className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
                    Full day
                  </ToggleGroupItem>
                  <ToggleGroupItem value="half" className="data-[state=on]:bg-marigold data-[state=on]:text-marigold-foreground">
                    Half day
                  </ToggleGroupItem>
                  <ToggleGroupItem value="off">Off</ToggleGroupItem>
                </ToggleGroup>
              </div>
            ))}
          </div>
          <label className="mt-5 flex items-start gap-3 rounded-lg border p-3 text-sm">
            <Switch checked={prefs.halfDaysStrict} onCheckedChange={(v) => set({ halfDaysStrict: v })} aria-label="Half days are compulsory" />
            <span>
              <span className="font-medium">Half days are {prefs.halfDaysStrict ? "compulsory" : "flexible"}</span>
              <span className="block text-muted-foreground">
                {prefs.halfDaysStrict
                  ? "Nothing is ever scheduled after the half-day end time."
                  : "Afternoons on half days are used only when the week cannot fit otherwise, and you are told when it happens."}
              </span>
            </span>
          </label>
        </div>

        <div className="grid content-start gap-4">
          <div className="rounded-xl border bg-card p-4">
            <h3 className="text-lg font-semibold">Timings</h3>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <Field label="Day starts">
                <Input type="time" value={prefs.startTime} onChange={(e) => set({ startTime: e.target.value })} />
              </Field>
              <Field label="Period length (minutes)">
                <NumberInput value={prefs.periodMinutes} min={15} max={180} onChange={(n) => set({ periodMinutes: n })} />
              </Field>
              <Field label="Full day ends">
                <Input type="time" value={prefs.fullDayEnd} onChange={(e) => set({ fullDayEnd: e.target.value })} />
              </Field>
              <Field label="Half day ends">
                <Input type="time" value={prefs.halfDayEnd} onChange={(e) => set({ halfDayEnd: e.target.value })} />
              </Field>
              <Field label="Most periods a teacher takes in a row" className="sm:col-span-2">
                <NumberInput value={prefs.maxContinuous} min={1} max={10} onChange={(n) => set({ maxContinuous: n })} />
              </Field>
            </div>
          </div>

          <div className="rounded-xl border bg-card p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">Breaks</h3>
              <Button
                variant="outline"
                size="sm"
                onClick={() => set({ breaks: [...prefs.breaks, { id: uid(), label: "Short break", start: "11:00", end: "11:15" }] })}
              >
                <Plus /> Add break
              </Button>
            </div>
            <div className="mt-3 grid gap-2">
              {prefs.breaks.length === 0 && <p className="text-sm text-muted-foreground">No breaks. Periods run back to back.</p>}
              {prefs.breaks.map((b) => {
                const edit = (p: Partial<typeof b>) => set({ breaks: prefs.breaks.map((x) => (x.id === b.id ? { ...x, ...p } : x)) });
                return (
                  <div key={b.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-2">
                    <Input aria-label="Break name" value={b.label} onChange={(e) => edit({ label: e.target.value })} />
                    <Input aria-label={`${b.label} starts`} type="time" className="w-28" value={b.start} onChange={(e) => edit({ start: e.target.value })} />
                    <Input aria-label={`${b.label} ends`} type="time" className="w-28" value={b.end} onChange={(e) => edit({ end: e.target.value })} />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground hover:text-destructive"
                      aria-label={`Remove ${b.label}`}
                      onClick={() => set({ breaks: prefs.breaks.filter((x) => x.id !== b.id) })}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border bg-card p-4">
            <h3 className="text-lg font-semibold">Weekly pattern</h3>
            <ToggleGroup
              type="single"
              variant="outline"
              className="mt-3 justify-start"
              value={prefs.weekMode}
              aria-label="Weekly pattern"
              onValueChange={(v) => v && set({ weekMode: v as Preferences["weekMode"] })}
            >
              <ToggleGroupItem value="single" className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
                Same every week
              </ToggleGroupItem>
              <ToggleGroupItem value="ab" className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
                Week A / Week B
              </ToggleGroupItem>
            </ToggleGroup>
            <p className="mt-2 text-sm text-muted-foreground">
              {prefs.weekMode === "ab"
                ? "Lectures repeat in both weeks. Labs set to alternate weeks, Week A only or Week B only differ between the two."
                : "One timetable repeats every week."}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-xl border bg-card p-4">
        <h3 className="text-lg font-semibold">Periods this gives you</h3>
        {grid.periods.length === 0 ? (
          <p className="mt-2 text-sm text-destructive">These timings leave no room for a period.</p>
        ) : (
          <>
            <div className="mt-3 flex flex-wrap gap-2">
              {grid.periods.map((p) => (
                <span
                  key={p.index}
                  className={`rounded-md border px-2.5 py-1 font-mono text-xs ${p.index < halfPeriods ? "bg-marigold/25" : "bg-secondary"}`}
                >
                  {periodLabel(p)}
                </span>
              ))}
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              {grid.periods.length} periods on a full day, {halfPeriods} on a half day (highlighted) —{" "}
              {grid.days.reduce((a, d) => a + Math.min(d.periodCount, d.overflowFrom), 0)} periods a week.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
