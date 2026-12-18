import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { CalendarCheck, Loader2, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createProject, deleteProject, projectsQuery, type ProjectSummary } from "@/lib/projects";
import { sampleProjectData } from "@/lib/timetable/sample";
import { DEPARTMENTS, emptyProjectData } from "@/lib/timetable/types";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Your departments — Faculty Timetable Allocator" },
      { name: "description", content: "Your saved department setups and timetables." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Your departments — Faculty Timetable Allocator" },
      { property: "og:description", content: "Your saved department setups and timetables." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(projectsQuery),
  pendingComponent: () => <p className="p-10 text-center text-sm text-muted-foreground">Loading your departments…</p>,
  errorComponent: DashboardError,
  notFoundComponent: () => <p className="p-10 text-center text-sm text-muted-foreground">Nothing here.</p>,
  component: Dashboard,
});

function DashboardError({ error, reset }: ErrorComponentProps) {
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

function Dashboard() {
  const { data: projects } = useSuspenseQuery(projectsQuery);
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<ProjectSummary | null>(null);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const tryExample = useMutation({
    mutationFn: () => createProject({ name: "Example CSE timetable", department: "CSE", data: sampleProjectData() }),
    onSuccess: async (id) => {
      await qc.invalidateQueries({ queryKey: ["projects"] });
      void navigate({ to: "/departments/$projectId", params: { projectId: id }, search: { tab: "timetable" } });
    },
    onError: (e) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteProject(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["projects"] });
      toast.success("Department deleted.");
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold">Your departments</h1>
          <p className="mt-1 text-sm text-muted-foreground">Each one holds a department's setup and its generated timetable.</p>
        </div>
        <Button onClick={() => setCreating(true)}>
          <Plus /> New department
        </Button>
      </div>

      {projects.length === 0 ? (
        <div className="mt-8 rounded-xl border border-dashed bg-card p-10 text-center">
          <CalendarCheck className="mx-auto size-9 text-primary" />
          <h2 className="mt-3 text-xl font-semibold">Set up your first department</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Add faculty, sections, subjects and rooms, then generate the timetable. You can start from an example
            department to see how it works.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button onClick={() => setCreating(true)}>
              <Plus /> New department
            </Button>
            <Button variant="outline" disabled={tryExample.isPending} onClick={() => tryExample.mutate()}>
              {tryExample.isPending && <Loader2 className="animate-spin" />}
              Try an example
            </Button>
          </div>
        </div>
      ) : (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <li key={p.id} className="relative rounded-xl border bg-card p-5 transition-shadow hover:shadow-md">
              <Link
                to="/departments/$projectId"
                params={{ projectId: p.id }}
                className="block after:absolute after:inset-0 after:rounded-xl focus-visible:outline-hidden focus-visible:after:ring-2 focus-visible:after:ring-ring"
              >
                <span className="rounded bg-accent px-2 py-0.5 font-mono text-xs text-accent-foreground">
                  {p.department || "Department"}
                </span>
                <h2 className="mt-3 truncate text-xl font-semibold">{p.name}</h2>
              </Link>
              <p className="mt-2 text-sm text-muted-foreground">
                {p.counts.faculty} faculty · {p.counts.sections} sections · {p.counts.subjects} subjects
              </p>
              <div className="mt-4 flex items-center justify-between">
                <span className={p.hasTimetable ? "text-xs font-medium text-success" : "text-xs text-muted-foreground"}>
                  {p.hasTimetable ? "Timetable generated" : "No timetable yet"}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="relative z-10 text-muted-foreground hover:text-destructive"
                  aria-label={`Delete ${p.name}`}
                  onClick={() => setRemoving(p)}
                >
                  <Trash2 />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <CreateDialog open={creating} onOpenChange={setCreating} />

      <AlertDialog open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {removing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Its faculty, sections, subjects, rooms and timetable will be removed for good.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (removing) remove.mutate(removing.id);
                setRemoving(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}

function CreateDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [department, setDepartment] = useState<string>("CSE");
  const [custom, setCustom] = useState("");
  const [name, setName] = useState("");
  const [sample, setSample] = useState(false);
  const dept = department === "other" ? custom.trim() : department;

  const create = useMutation({
    mutationFn: () =>
      createProject({
        name: name.trim() || `${dept} timetable`,
        department: dept,
        data: sample ? sampleProjectData() : emptyProjectData(),
      }),
    onSuccess: async (id) => {
      await qc.invalidateQueries({ queryKey: ["projects"] });
      onOpenChange(false);
      void navigate({ to: "/departments/$projectId", params: { projectId: id } });
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New department</DialogTitle>
          <DialogDescription>Select the department you are building a timetable for.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (dept) create.mutate();
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="new-dept">Department</Label>
            <Select value={department} onValueChange={setDepartment}>
              <SelectTrigger id="new-dept">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DEPARTMENTS.map((d) => (
                  <SelectItem key={d} value={d}>
                    {d}
                  </SelectItem>
                ))}
                <SelectItem value="other">Other…</SelectItem>
              </SelectContent>
            </Select>
            {department === "other" && (
              <Input aria-label="Department name" placeholder="Department name" value={custom} onChange={(e) => setCustom(e.target.value)} required />
            )}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="new-name">Name</Label>
            <Input id="new-name" placeholder={`${dept || "Department"} timetable`} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <label className="flex items-start gap-3 rounded-lg border p-3 text-sm">
            <Checkbox className="mt-0.5" checked={sample} onCheckedChange={(v) => setSample(v === true)} />
            <span>
              <span className="font-medium">Start with an example department</span>
              <span className="block text-muted-foreground">
                Made-up faculty, sections, subjects and rooms you can edit or replace.
              </span>
            </span>
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending || !dept}>
              {create.isPending && <Loader2 className="animate-spin" />}
              Create
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
