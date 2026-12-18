import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { uid } from "@/lib/timetable/types";

import { EmptyState, Field, NumberInput, SectionHeader, type EditorProps } from "./shared";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function SectionsTab({ data, update }: EditorProps) {
  const [semester, setSemester] = useState(1);
  const [count, setCount] = useState(2);
  const [students, setStudents] = useState(60);
  const semesters = [...new Set(data.sections.map((s) => s.semester))].sort((a, b) => a - b);

  const nextName = (sem: number, taken: string[]) =>
    LETTERS.split("").find((l) => !taken.includes(l)) ?? `S${taken.length + 1}`;
  const addSections = (sem: number, n: number, size: number) =>
    update((d) => {
      const taken = d.sections.filter((s) => s.semester === sem).map((s) => s.name);
      const added = [];
      for (let i = 0; i < n; i++) {
        const name = nextName(sem, taken);
        taken.push(name);
        added.push({ id: uid(), semester: sem, name, students: size });
      }
      return { ...d, sections: [...d.sections, ...added] };
    });
  const remove = (id: string) =>
    update((d) => ({
      ...d,
      sections: d.sections.filter((s) => s.id !== id),
      subjects: d.subjects.map((s) => ({ ...s, sectionIds: s.sectionIds.filter((x) => x !== id) })),
    }));

  return (
    <div>
      <SectionHeader title="Sections" text="Every semester, its sections and how many students are in each one." />

      <div className="mb-6 grid items-end gap-4 rounded-xl border bg-card p-4 sm:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
        <Field label="Semester">
          <NumberInput aria-label="Semester" value={semester} min={1} max={12} onChange={setSemester} />
        </Field>
        <Field label="Number of sections">
          <NumberInput aria-label="Number of sections" value={count} min={1} max={12} onChange={setCount} />
        </Field>
        <Field label="Students per section">
          <NumberInput aria-label="Students per section" value={students} min={1} max={500} onChange={setStudents} />
        </Field>
        <Button onClick={() => addSections(semester, count, students)}>
          <Plus /> Add sections
        </Button>
      </div>

      {semesters.length === 0 ? (
        <EmptyState title="No sections yet" text="Choose a semester, how many sections it has and the usual class size, then adjust each section's student count." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {semesters.map((sem) => {
            const list = data.sections.filter((s) => s.semester === sem);
            return (
              <div key={sem} className="rounded-xl border bg-card p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold">Semester {sem}</h3>
                  <span className="font-mono text-xs text-muted-foreground">
                    {list.length} sections · {list.reduce((a, s) => a + s.students, 0)} students
                  </span>
                </div>
                <div className="mt-3 grid gap-2">
                  {list.map((s) => (
                    <div key={s.id} className="grid grid-cols-[5rem_minmax(0,1fr)_auto] items-center gap-2">
                      <Input
                        aria-label={`Section name, semester ${sem}`}
                        value={s.name}
                        onChange={(e) =>
                          update((d) => ({
                            ...d,
                            sections: d.sections.map((x) => (x.id === s.id ? { ...x, name: e.target.value } : x)),
                          }))
                        }
                      />
                      <div className="flex items-center gap-2">
                        <NumberInput
                          aria-label={`Students in semester ${sem} section ${s.name}`}
                          value={s.students}
                          min={1}
                          max={500}
                          onChange={(n) =>
                            update((d) => ({
                              ...d,
                              sections: d.sections.map((x) => (x.id === s.id ? { ...x, students: n } : x)),
                            }))
                          }
                        />
                        <span className="text-xs text-muted-foreground">students</span>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground hover:text-destructive"
                        aria-label={`Remove semester ${sem} section ${s.name}`}
                        onClick={() => remove(s.id)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  ))}
                </div>
                <Button variant="outline" size="sm" className="mt-3" onClick={() => addSections(sem, 1, list.at(-1)?.students ?? 60)}>
                  <Plus /> Add a section
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
