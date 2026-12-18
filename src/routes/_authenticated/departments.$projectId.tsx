import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, CircleCheck, Lightbulb, Loader2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { FacultyTab } from "@/components/editor/faculty-tab";
import { PreferencesTab } from "@/components/editor/preferences-tab";
import { RoomsTab } from "@/components/editor/rooms-tab";
import { SectionsTab } from "@/components/editor/sections-tab";
import { SubjectsTab } from "@/components/editor/subjects-tab";
import { TimetableTab } from "@/components/editor/timetable-tab";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { projectQuery, saveProject } from "@/lib/projects";
import { generateTimetable } from "@/lib/timetable/solver";
import { DEPARTMENTS, hashInput, type ProjectData, type TimetableResult } from "@/lib/timetable/types";
import { cn } from "@/lib/utils";

const TABS = ["faculty", "sections", "subjects", "rooms", "preferences", "timetable"] as const;
type Tab = (typeof TABS)[number];

export const Route = createFileRoute("/_authenticated/departments/$projectId")({
  validateSearch: (s: Record<string, unknown>): { tab?: string } => {
    const t = s["tab"];
    return typeof t === "string" ? { tab: t } : {};
  },
  head: () => ({
    meta: [
      { title: "Department setup — Faculty Timetable Allocator" },
      { name: "description", content: "Enter faculty, sections, subjects and rooms, then generate the timetable." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Department setup — Faculty Timetable Allocator" },
      { property: "og:description", content: "Enter faculty, sections, subjects and rooms, then generate the timetable." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(projectQuery(params.projectId)),
  pendingComponent: () => <p className="p-10 text-center text-sm text-muted-foreground">Loading department…</p>,
  errorComponent: EditorError,
  notFoundComponent: () => (
    <div className="mx-auto max-w-md p-10 text-center">
      <h1 className="text-2xl font-semibold">Department not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">It may have been deleted, or it belongs to another account.</p>
      <Button asChild className="mt-4" variant="outline">
        <Link to="/dashboard">Back to your departments</Link>
      </Button>
    </div>
  ),
  component: Editor,
});

function EditorError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-md p-10 text-center">
      <p className="text-sm text-muted-foreground">{error instanceof Error ? error.message : "Something went wrong."}</p>
      <Button
        className="mt-4"
        variant="outline"
        onClick={() => {
          void router.invalidate();
          reset();
        }}
      >
        Try again
      </Button>
    </div>
  );
}

function Editor() {
  const { projectId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const qc = useQueryClient();
  const { data: project } = useSuspenseQuery(projectQuery(projectId));

  const [name, setName] = useState(project.name);
  const [department, setDepartment] = useState(project.department);
  const [data, setData] = useState<ProjectData>(project.data);
  const [result, setResult] = useState<TimetableResult | null>(project.result);
  const [status, setStatus] = useState<"saved" | "saving" | "error">("saved");
  const [generating, setGenerating] = useState(false);

  const tab: Tab = TABS.find((t) => t === search.tab) ?? "faculty";
  const latest = useRef({ name, department, data, result });
  latest.current = { name, department, data, result };
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(async () => {
    if (!dirty.current) return;
    dirty.current = false;
    const snap = latest.current;
    setStatus("saving");
    try {
      await saveProject(projectId, snap);
      qc.setQueryData(projectQuery(projectId).queryKey, { id: projectId, ...snap });
      void qc.invalidateQueries({ queryKey: ["projects"], exact: true });
      setStatus(dirty.current ? "saving" : "saved");
    } catch {
      dirty.current = true;
      setStatus("error");
    }
  }, [projectId, qc]);

  const touch = useCallback(() => {
    dirty.current = true;
    setStatus("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 700);
  }, [flush]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      void flush();
    },
    [flush],
  );

  const update = useCallback(
    (fn: (d: ProjectData) => ProjectData) => {
      setData(fn);
      touch();
    },
    [touch],
  );

  const generate = (seed: number) => {
    setGenerating(true);
    // Let the button show its busy state before the scheduler takes the main thread.
    setTimeout(() => {
      try {
        const next = generateTimetable(latest.current.data, seed);
        setResult(next);
        latest.current = { ...latest.current, result: next };
        touch();
        const errors = next.issues.filter((i) => i.level === "error").length;
        if (errors === 0) toast.success(`Timetable generated: ${next.stats.placed} sessions placed with no clashes.`);
        else toast.warning(`Timetable generated with ${errors} problem${errors === 1 ? "" : "s"} to review.`);
      } catch {
        toast.error("The timetable could not be generated. Please check the setup and try again.");
      } finally {
        setGenerating(false);
      }
    }, 40);
  };

  const depts = [...new Set([department, ...DEPARTMENTS].filter(Boolean))];
  const counts: Partial<Record<Tab, number>> = {
    faculty: data.faculty.length,
    sections: data.sections.length,
    subjects: data.subjects.length,
    rooms: data.rooms.length,
  };
  const props = { data, update, department };
  const go = (t: Tab) => {
    void navigate({ to: ".", search: { tab: t } });
    window.scrollTo({ top: 0 });
  };
  const noTeacher = data.subjects.filter((x) => x.facultyIds.length === 0).length;
  const done: Record<Tab, boolean> = {
    faculty: data.faculty.length > 0,
    sections: data.sections.length > 0,
    subjects: data.subjects.length > 0 && noTeacher === 0,
    rooms: data.rooms.length > 0,
    preferences: true,
    timetable: result !== null && result.inputHash === hashInput(data),
  };
  const help: Record<Tab, string> = {
    faculty: "Add everyone who teaches. For each person, set their weekly hour limit and any times they are away.",
    sections: "Pick a semester, say how many sections it has, then correct the student count of each section.",
    subjects:
      noTeacher > 0
        ? `${noTeacher} subject${noTeacher === 1 ? " has" : "s have"} no teacher ticked yet. Open ${noTeacher === 1 ? "it" : "them"} and tick who can teach.`
        : "Add each subject with its lectures and labs per week, then tick the faculty who can teach it.",
    rooms: "Add your classrooms and labs with how many students each holds. Without rooms, room clashes cannot be checked.",
    preferences: "Choose full days, half days and timings. The defaults work if you are unsure — you can skip this step.",
    timetable: "Press Generate timetable. Everything is allocated for you, and any problem is explained below.",
  };
  const index = TABS.indexOf(tab);
  const prevTab = TABS[index - 1];
  const nextTab = TABS[index + 1];
  const firstTodo = TABS.find((t) => !done[t]);

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 print:p-0">
      <div className="print:hidden">
        <Link to="/dashboard" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Your departments
        </Link>
        <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-center">
          <Input
            aria-label="Timetable name"
            className="h-11 font-display text-xl font-semibold md:text-xl"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              touch();
            }}
          />
          <Select
            value={department}
            onValueChange={(v) => {
              setDepartment(v);
              touch();
            }}
          >
            <SelectTrigger className="h-11" aria-label="Department">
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
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
            {status === "saving" && (
              <>
                <Loader2 className="size-3.5 animate-spin" /> Saving…
              </>
            )}
            {status === "saved" && (
              <>
                <Check className="size-3.5 text-success" /> All changes saved
              </>
            )}
            {status === "error" && (
              <button type="button" className="font-medium text-destructive underline" onClick={() => void flush()}>
                Not saved — retry
              </button>
            )}
          </span>
        </div>

        <nav className="mt-5 flex gap-1 overflow-x-auto border-b" aria-label="Setup steps">
          {TABS.map((t, i) => (
            <button
              key={t}
              type="button"
              aria-current={t === tab ? "page" : undefined}
              onClick={() => go(t)}
              className={cn(
                "-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium capitalize transition-colors",
                t === tab ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {done[t] && t !== "preferences" ? (
                <CircleCheck className="size-4 text-success" aria-label="Done" />
              ) : (
                <span className="font-mono text-[11px] text-muted-foreground">0{i + 1}</span>
              )}
              {t}
              {counts[t] !== undefined && (
                <span className="rounded-full bg-secondary px-1.5 font-mono text-[11px] text-secondary-foreground">{counts[t]}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="mt-4 flex items-start gap-3 rounded-lg border bg-accent/40 px-4 py-3 text-sm">
          <Lightbulb className="mt-0.5 size-4 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <p>
              <span className="font-medium">
                Step {index + 1} of {TABS.length}.
              </span>{" "}
              {help[tab]}
            </p>
            {firstTodo && firstTodo !== tab && TABS.indexOf(firstTodo) < index && (
              <button type="button" className="mt-1 font-medium text-primary hover:underline" onClick={() => go(firstTodo)}>
                Still to do: {firstTodo} →
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="mt-6 print:mt-0">
        {tab === "faculty" && <FacultyTab {...props} />}
        {tab === "sections" && <SectionsTab {...props} />}
        {tab === "subjects" && <SubjectsTab {...props} />}
        {tab === "rooms" && <RoomsTab {...props} />}
        {tab === "preferences" && <PreferencesTab {...props} />}
        {tab === "timetable" && (
          <TimetableTab {...props} projectName={name} result={result} generating={generating} onGenerate={generate} />
        )}
      </div>

      <div className="mt-8 flex items-center justify-between border-t pt-4 print:hidden">
        {prevTab ? (
          <Button variant="outline" onClick={() => go(prevTab)}>
            <ArrowLeft /> Back: <span className="capitalize">{prevTab}</span>
          </Button>
        ) : (
          <span />
        )}
        {nextTab && (
          <Button onClick={() => go(nextTab)}>
            Next: <span className="capitalize">{nextTab}</span> <ArrowRight />
          </Button>
        )}
      </div>
    </main>
  );
}
