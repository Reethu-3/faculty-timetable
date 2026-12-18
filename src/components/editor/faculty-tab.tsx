import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DEPARTMENTS, uid, type Faculty } from "@/lib/timetable/types";

import { AvailabilityGrid, EmptyState, Field, NumberInput, SectionHeader, type EditorProps } from "./shared";

export function FacultyTab({ data, update, department }: EditorProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const current = data.faculty.find((f) => f.id === editing) ?? null;
  const depts = [...new Set([department, ...DEPARTMENTS, ...data.faculty.map((f) => f.department)].filter(Boolean))];

  const patch = (id: string, p: Partial<Faculty>) =>
    update((d) => ({ ...d, faculty: d.faculty.map((f) => (f.id === id ? { ...f, ...p } : f)) }));
  const add = () => {
    const id = uid();
    update((d) => ({
      ...d,
      faculty: [...d.faculty, { id, name: "", department, specialization: "", maxHours: 16, unavailable: [] }],
    }));
    setEditing(id);
  };
  const remove = (id: string) =>
    update((d) => ({
      ...d,
      faculty: d.faculty.filter((f) => f.id !== id),
      subjects: d.subjects.map((s) => ({ ...s, facultyIds: s.facultyIds.filter((x) => x !== id) })),
    }));
  const toggleSubject = (facultyId: string, subjectId: string, on: boolean) =>
    update((d) => ({
      ...d,
      subjects: d.subjects.map((s) =>
        s.id !== subjectId
          ? s
          : { ...s, facultyIds: on ? [...new Set([...s.facultyIds, facultyId])] : s.facultyIds.filter((x) => x !== facultyId) },
      ),
    }));

  const addButton = (
    <Button onClick={add}>
      <Plus /> Add faculty
    </Button>
  );

  return (
    <div>
      <SectionHeader
        title="Faculty"
        text="Who teaches in the department, what they specialise in, which subjects they can take and their weekly limit."
        action={addButton}
      />
      {data.faculty.length === 0 ? (
        <EmptyState title="No faculty yet" text="Add each faculty member with their specialisation and maximum weekly teaching hours." action={addButton} />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Department</th>
                <th className="px-4 py-3 font-medium">Can teach</th>
                <th className="px-4 py-3 font-medium">Max hours</th>
                <th className="px-4 py-3 font-medium">Away</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {data.faculty.map((f) => {
                const teaches = data.subjects.filter((s) => s.facultyIds.includes(f.id));
                return (
                  <tr key={f.id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <p className="font-medium">{f.name || <span className="text-muted-foreground">Unnamed</span>}</p>
                      <p className="text-xs text-muted-foreground">{f.specialization}</p>
                    </td>
                    <td className="px-4 py-3">{f.department}</td>
                    <td className="max-w-64 px-4 py-3">
                      {teaches.length === 0 ? (
                        <span className="text-xs text-warning">No subjects selected</span>
                      ) : (
                        <span className="text-xs">{teaches.map((s) => s.name || s.code).join(", ")}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono">{f.maxHours} h</td>
                    <td className="px-4 py-3 font-mono text-xs">{f.unavailable.length > 0 ? `${f.unavailable.length} slots` : "—"}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" aria-label={`Edit ${f.name || "faculty"}`} onClick={() => setEditing(f.id)}>
                          <Pencil />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-muted-foreground hover:text-destructive"
                          aria-label={`Remove ${f.name || "faculty"}`}
                          onClick={() => remove(f.id)}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={current !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Faculty member</DialogTitle>
            <DialogDescription>Changes are saved as you type.</DialogDescription>
          </DialogHeader>
          {current && (
            <div className="grid gap-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Faculty name">
                  <Input value={current.name} placeholder="Dr. Anitha Rao" onChange={(e) => patch(current.id, { name: e.target.value })} />
                </Field>
                <Field label="Department">
                  <Select value={current.department} onValueChange={(v) => patch(current.id, { department: v })}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select department" />
                    </SelectTrigger>
                    <SelectContent>
                      {depts.map((d) => (
                        <SelectItem key={d} value={d}>
                          {d}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Specialization">
                  <Input
                    value={current.specialization}
                    placeholder="Mathematics, Programming"
                    onChange={(e) => patch(current.id, { specialization: e.target.value })}
                  />
                </Field>
                <Field label="Maximum weekly teaching hours">
                  <NumberInput value={current.maxHours} min={1} max={60} onChange={(n) => patch(current.id, { maxHours: n })} />
                </Field>
              </div>

              <Field label="Subjects they can teach" hint={data.subjects.length === 0 ? "Add subjects in the Subjects tab, then tick them here." : ""}>
                <div className="grid gap-2 sm:grid-cols-2">
                  {data.subjects.map((s) => (
                    <label key={s.id} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
                      <Checkbox
                        checked={s.facultyIds.includes(current.id)}
                        onCheckedChange={(v) => toggleSubject(current.id, s.id, v === true)}
                      />
                      <span className="min-w-0 truncate">
                        {s.name || s.code || "Unnamed subject"}
                        <span className="ml-1 text-xs text-muted-foreground">Sem {s.semester}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </Field>

              <Field label="Availability">
                <AvailabilityGrid prefs={data.prefs} value={current.unavailable} onChange={(u) => patch(current.id, { unavailable: u })} />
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
