import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CalendarClock, FlaskConical, ShieldCheck, Users } from "lucide-react";

import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Faculty Timetable Allocator — automatic faculty and timetable allocation" },
      {
        name: "description",
        content:
          "Enter faculty, sections, subjects and rooms once. Faculty Timetable Allocator decides who teaches what and when, with no faculty, class or room clashes.",
      },
      { property: "og:title", content: "Faculty Timetable Allocator — automatic faculty and timetable allocation" },
      {
        property: "og:description",
        content: "A constraint-based timetable generator for college departments.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const SAMPLE = [
  ["9 – 10", "DBMS", "Dr. Rao", "tone-1", "AI", "Prof. Shetty", "tone-3"],
  ["10 – 11", "OS", "Prof. Kumar", "tone-2", "DBMS", "Dr. Rao", "tone-1"],
  ["11 – 12", "CN", "Dr. Nair", "tone-4", "OS", "Prof. Kumar", "tone-2"],
  ["12 – 1", "AI", "Prof. Shetty", "tone-3", "CN", "Dr. Nair", "tone-4"],
] as const;

const FEATURES = [
  {
    icon: Users,
    title: "Faculty are allocated for you",
    text: "Each subject goes to someone qualified for it, within their weekly hours and around the times they are away.",
  },
  {
    icon: ShieldCheck,
    title: "No clashes, checked twice",
    text: "A teacher, a class and a room are never in two places at once. A second check confirms it after every run.",
  },
  {
    icon: FlaskConical,
    title: "Labs, batches and electives",
    text: "Labs get consecutive periods in a lab that fits the batch. Open electives run for all sections together.",
  },
  {
    icon: CalendarClock,
    title: "Full days, half days, Week A and B",
    text: "Choose which weekdays are full or half, set breaks, and alternate lab sessions between two weeks.",
  },
];

function Index() {
  const { user } = useAuth();
  return (
    <div className="min-h-screen bg-paper">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Brand />
        <Button asChild variant="outline" size="sm">
          {user ? <Link to="/dashboard">Open dashboard</Link> : <Link to="/auth">Sign in</Link>}
        </Button>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-20">
        <section className="grid items-center gap-12 py-10 lg:grid-cols-[1.05fr_1fr] lg:py-16">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-muted-foreground">
              Constraint-based scheduling for departments
            </p>
            <h1 className="mt-4 text-4xl font-semibold leading-[1.08] text-ink sm:text-5xl lg:text-6xl">
              Enter the department once. Get the timetable back.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground">
              Faculty Timetable Allocator takes your faculty, sections, subjects and rooms, then works out who teaches what, where and
              when. You never pick a teacher for a slot by hand.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg">
                {user ? (
                  <Link to="/dashboard">
                    Open dashboard <ArrowRight />
                  </Link>
                ) : (
                  <Link to="/auth">
                    Set up a department <ArrowRight />
                  </Link>
                )}
              </Button>
            </div>
          </div>

          <div className="rounded-xl border bg-card p-4 shadow-lg sm:p-5">
            <div className="flex items-center justify-between border-b pb-3">
              <p className="font-display text-base font-semibold">Monday · Semester 5</p>
              <span className="rounded-full bg-success/15 px-2.5 py-1 text-xs font-medium text-success">
                0 clashes
              </span>
            </div>
            <table className="mt-3 w-full border-separate border-spacing-1.5 text-sm">
              <thead>
                <tr className="text-left font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="w-16 font-normal">Time</th>
                  <th className="font-normal">CSE 5A</th>
                  <th className="font-normal">CSE 5B</th>
                </tr>
              </thead>
              <tbody>
                {SAMPLE.map(([time, a, af, at, b, bf, bt]) => (
                  <tr key={time}>
                    <td className="font-mono text-xs text-muted-foreground">{time}</td>
                    <td className={`rounded-md px-3 py-2 ${at}`}>
                      <p className="font-semibold text-ink">{a}</p>
                      <p className="text-xs text-ink/70">{af}</p>
                    </td>
                    <td className={`rounded-md px-3 py-2 ${bt}`}>
                      <p className="font-semibold text-ink">{b}</p>
                      <p className="text-xs text-ink/70">{bf}</p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-lg border bg-card p-5">
              <f.icon className="size-5 text-primary" />
              <h2 className="mt-3 text-lg font-semibold">{f.title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{f.text}</p>
            </div>
          ))}
        </section>

        <section className="mt-14 rounded-xl border bg-card p-6 sm:p-8">
          <h2 className="text-2xl font-semibold">How it works</h2>
          <ol className="mt-6 grid gap-6 sm:grid-cols-3">
            {[
              ["Enter your department", "Faculty and what they can teach, sections with student counts, subjects with weekly lectures and labs, rooms and labs."],
              ["Set the week", "Pick full days and half days, timings, breaks and how many periods a teacher may take in a row."],
              ["Generate", "The scheduler assigns faculty, rooms and time slots, then lists anything it could not fit and why."],
            ].map(([title, text], i) => (
              <li key={title}>
                <span className="font-mono text-sm text-marigold-foreground">
                  <span className="rounded bg-marigold px-1.5 py-0.5">0{i + 1}</span>
                </span>
                <h3 className="mt-3 text-lg font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{text}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>
    </div>
  );
}
