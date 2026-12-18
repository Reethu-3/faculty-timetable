import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { uid, type LabPattern, type Subject, type SubjectKind } from "@/lib/timetable/types";

import { EmptyState, Field, NumberInput, SectionHeader, type EditorProps } from "./shared";

const KIND_LABEL: Record<SubjectKind, string> = {
  core: "Department subject",
  common: "Common subject",
  elective: "Open elective",
};
const PATTERN_LABEL: Record<LabPattern, string> = {
  weekly: "Every week",
  alternate: "Alternate weeks",
  weekA: "Week A only",
  weekB: "Week B only",
};

export function SubjectsTab({ data, update }: EditorProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const current = data.subjects.find((s) => s.id === editing) ?? null;
  const semesters = [...new Set(data.sections.map((s) => s.semester))].sort((a, b) => a - b);
  const equipment = [...new Set(data.rooms.flatMap((r) => r.equipment))].filter(Boolean);

  const patch = (id: string, p: Partial<Subject>) =>
    update((d) => ({ ...d, subjects: d.subjects.map((s) => (s.id === id ? { ...s, ...p } : s)) }));
  const add = () => {
    const id = uid();
    update((d) => ({
      ...d,
      subjects: [
        ...d.subjects,
        {
          id,
          code: "",
          name: "",
          semester: semesters[0] ?? 1,
          sectionIds: [],
          kind: "core",
          lecturesPerWeek: 3,
          lecturePeriods: 1,
          labsPerWeek: 0,
          labPeriods: 2,
          labPattern: "weekly",
          labBatches: 1,
          labEquipment: "",
          facultyIds: [],
        },
      ],
    }));
    setEditing(id);
  };
  const addButton = (
    <Button onClick={add}>
      <Plus /> Add subject
    </Button>
  );
  const hours = (s: Subject) =>
    ((s.lecturesPerWeek * s.lecturePeriods + s.labsPerWeek * s.labPeriods) * data.prefs.periodMinutes) / 60;
  const groups = [...new Set(data.subjects.map((s) => s.semester))].sort((a, b) => a - b);

  return (
    <div>
      <SectionHeader
        title="Subjects"
        text="Each subject's weekly lectures and labs, the sections that take it and the faculty qualified to teach it."
        action={addButton}
      />
      {data.subjects.length === 0 ? (
        <EmptyState title="No subjects yet" text="Add the subjects for each semester with their weekly lecture and lab sessions." action={addButton} />
      ) : (
        <div className="grid gap-6">
          {groups.map((sem) => (
            <div key={sem}>
              <h3 className="mb-2 font-mono text-xs uppercase tracking-wider text-muted-foreground">Semester {sem}</h3>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {data.subjects
                  .filter((s) => s.semester === sem)
                  .map((s) => {
                    const names = s.facultyIds
                      .map((id) => data.faculty.find((f) => f.id === id)?.name)
                      .filter((n): n is string => Boolean(n));
                    return (
                      <div key={s.id} className="rounded-xl border bg-card p-4">
                        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                          <div className="min-w-0">
                            <p className="font-mono text-xs text-muted-foreground">{s.code || "No code"}</p>
                            <p className="truncate font-semibold">{s.name || "Unnamed subject"}</p>
                          </div>
                          <div className="flex">
                            <Button variant="ghost" size="icon" aria-label={`Edit ${s.name || "subject"}`} onClick={() => setEditing(s.id)}>
                              <Pencil />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-muted-foreground hover:text-destructive"
                              aria-label={`Remove ${s.name || "subject"}`}
                              onClick={() => update((d) => ({ ...d, subjects: d.subjects.filter((x) => x.id !== s.id) }))}
                            >
                              <Trash2 />
                            </Button>
                          </div>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                          <span className="rounded bg-accent px-1.5 py-0.5 text-accent-foreground">{KIND_LABEL[s.kind]}</span>
                          <span className="rounded bg-secondary px-1.5 py-0.5">{s.lecturesPerWeek} lectures</span>
                          {s.labsPerWeek > 0 && (
                            <span className="rounded bg-secondary px-1.5 py-0.5">
                              {s.labsPerWeek} lab × {s.labPeriods} periods
                            </span>
                          )}
                          <span className="rounded bg-secondary px-1.5 py-0.5 font-mono">{hours(s)} h/week</span>
                        </div>
                        <p className="mt-3 text-xs text-muted-foreground">
                          {names.length > 0 ? (
                            <>Taught by: {names.join(", ")}</>
                          ) : (
                            <span className="font-medium text-destructive">No qualified faculty selected</span>
                          )}
                        </p>
                      </div>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={current !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Subject</DialogTitle>
            <DialogDescription>Changes are saved as you type.</DialogDescription>
          </DialogHeader>
          {current && (
            <div className="grid gap-5">
              <div className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
                <Field label="Subject code">
                  <Input value={current.code} placeholder="21CS51" onChange={(e) => patch(current.id, { code: e.target.value })} />
                </Field>
                <Field label="Subject name">
                  <Input value={current.name} placeholder="Database Management Systems" onChange={(e) => patch(current.id, { name: e.target.value })} />
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Semester">
                  <NumberInput
                    value={current.semester}
                    min={1}
                    max={12}
                    onChange={(n) => patch(current.id, { semester: n, sectionIds: [] })}
                  />
                </Field>
                <Field
                  label="Type"
                  hint={current.kind === "elective" ? "All its sections attend together, taught by one faculty member from any department." : ""}
                >
                  <Select value={current.kind} onValueChange={(v) => patch(current.id, { kind: v as SubjectKind })}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(KIND_LABEL) as SubjectKind[]).map((k) => (
                        <SelectItem key={k} value={k}>
                          {KIND_LABEL[k]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>

              <Field label="Sections" hint="Leave all unticked to include every section of the semester.">
                <div className="flex flex-wrap gap-2">
                  {data.sections.filter((s) => s.semester === current.semester).length === 0 && (
                    <p className="text-sm text-warning">Semester {current.semester} has no sections yet.</p>
                  )}
                  {data.sections
                    .filter((s) => s.semester === current.semester)
                    .map((s) => (
                      <label key={s.id} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
                        <Checkbox
                          checked={current.sectionIds.includes(s.id)}
                          onCheckedChange={(v) =>
                            patch(current.id, {
                              sectionIds: v === true ? [...current.sectionIds, s.id] : current.sectionIds.filter((x) => x !== s.id),
                            })
                          }
                        />
                        Section {s.name}
                      </label>
                    ))}
                </div>
              </Field>

              <div className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2">
                <Field label="Lectures per week">
                  <NumberInput value={current.lecturesPerWeek} max={20} onChange={(n) => patch(current.id, { lecturesPerWeek: n })} />
                </Field>
                <Field label="Periods per lecture" hint={`One period is ${data.prefs.periodMinutes} minutes.`}>
                  <NumberInput value={current.lecturePeriods} min={1} max={4} onChange={(n) => patch(current.id, { lecturePeriods: n })} />
                </Field>
                <Field label="Lab sessions per week">
                  <NumberInput value={current.labsPerWeek} max={10} onChange={(n) => patch(current.id, { labsPerWeek: n })} />
                </Field>
                <Field label="Consecutive periods per lab">
                  <NumberInput value={current.labPeriods} min={1} max={6} onChange={(n) => patch(current.id, { labPeriods: n })} />
                </Field>
                {current.labsPerWeek > 0 && (
                  <>
                    <Field label="Lab batches per section" hint="Each batch gets its own lab and teacher at the same time.">
                      <NumberInput value={current.labBatches} min={1} max={6} onChange={(n) => patch(current.id, { labBatches: n })} />
                    </Field>
                    <Field label="Lab runs">
                      <Select value={current.labPattern} onValueChange={(v) => patch(current.id, { labPattern: v as LabPattern })}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {(Object.keys(PATTERN_LABEL) as LabPattern[]).map((k) => (
                            <SelectItem key={k} value={k}>
                              {PATTERN_LABEL[k]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field label="Lab equipment needed" hint="Only labs listing this equipment are used. Leave empty for any lab." className="sm:col-span-2">
                      <Input
                        list="equipment-options"
                        value={current.labEquipment}
                        placeholder="Computers"
                        onChange={(e) => patch(current.id, { labEquipment: e.target.value })}
                      />
                      <datalist id="equipment-options">
                        {equipment.map((e) => (
                          <option key={e} value={e} />
                        ))}
                      </datalist>
                    </Field>
                  </>
                )}
              </div>

              <Field label="Faculty qualified to teach it" hint={data.faculty.length === 0 ? "Add faculty in the Faculty tab first." : ""}>
                <div className="grid gap-2 sm:grid-cols-2">
                  {data.faculty.map((f) => (
                    <label key={f.id} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
                      <Checkbox
                        checked={current.facultyIds.includes(f.id)}
                        onCheckedChange={(v) =>
                          patch(current.id, {
                            facultyIds: v === true ? [...current.facultyIds, f.id] : current.facultyIds.filter((x) => x !== f.id),
                          })
                        }
                      />
                      <span className="min-w-0 truncate">
                        {f.name || "Unnamed"}
                        <span className="ml-1 text-xs text-muted-foreground">{f.department}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </Field>
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setEditing(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
