// Independent conflict detector: re-reads a generated timetable and reports every broken rule.
import { buildGrid, periodLabel, slotKey } from "./slots";
import {
  DAY_LABELS,
  sectionLabel,
  subjectSections,
  type ProjectData,
  type TimetableResult,
} from "./types";

export interface Clash {
  type:
    | "faculty-clash"
    | "section-clash"
    | "room-clash"
    | "unqualified"
    | "overload"
    | "unavailable"
    | "capacity"
    | "outside-hours"
    | "hours-missing";
  message: string;
}

export function checkTimetable(data: ProjectData, result: TimetableResult): Clash[] {
  const clashes: Clash[] = [];
  const grid = buildGrid(data.prefs);
  const fac = new Map(data.faculty.map((f) => [f.id, f]));
  const sec = new Map(data.sections.map((s) => [s.id, s]));
  const room = new Map(data.rooms.map((r) => [r.id, r]));
  const sub = new Map(data.subjects.map((s) => [s.id, s]));
  const weeks = Array.from({ length: result.weekCount }, (_, i) => i);
  const hpp = data.prefs.periodMinutes / 60;
  const when = (day: string, p: number, w: number) => {
    const per = grid.periods[p];
    const wk = result.weekCount > 1 ? ` (Week ${w === 0 ? "A" : "B"})` : "";
    return `${DAY_LABELS[day as keyof typeof DAY_LABELS]} ${per ? periodLabel(per) : ""}${wk}`;
  };

  const seen = new Map<string, string>();
  const claim = (kind: Clash["type"], who: string, name: string, pl: { id: string; day: string }, p: number, w: number) => {
    const key = `${kind}|${who}|${w}|${pl.day}|${p}`;
    const prev = seen.get(key);
    if (prev && prev !== pl.id) {
      clashes.push({ type: kind, message: `${name} is booked twice on ${when(pl.day, p, w)}.` });
    }
    seen.set(key, pl.id);
  };

  const hours = new Map<string, number[]>();
  for (const pl of result.placements) {
    const subject = sub.get(pl.subjectId);
    const day = grid.days.find((d) => d.key === pl.day);
    if (!day || pl.period + pl.length > day.periodCount) {
      clashes.push({
        type: "outside-hours",
        message: `${subject?.name ?? "A session"} is placed outside the working hours on ${DAY_LABELS[pl.day]}.`,
      });
    }
    for (const fid of pl.facultyIds) {
      const f = fac.get(fid);
      if (subject && !subject.facultyIds.includes(fid)) {
        clashes.push({ type: "unqualified", message: `${f?.name ?? "A teacher"} is not qualified for ${subject.name}.` });
      }
      const h = hours.get(fid) ?? weeks.map(() => 0);
      for (const w of pl.weeks) h[w] = (h[w] ?? 0) + pl.length * hpp;
      hours.set(fid, h);
    }
    if (subject && pl.roomIds.length > 0) {
      const batches = pl.kind === "lab" ? Math.max(1, subject.labBatches) : 1;
      const biggest = Math.max(...pl.sectionIds.map((id) => sec.get(id)?.students ?? 0));
      for (const rid of pl.roomIds) {
        const r = room.get(rid);
        // Rooms are allotted smallest-first, so the largest room must fit the largest group.
        if (r && r.capacity < Math.ceil(Math.min(...pl.sectionIds.map((id) => sec.get(id)?.students ?? 0)) / batches)) {
          clashes.push({ type: "capacity", message: `${r.name} is too small for ${subject.name} (${biggest} students).` });
        }
      }
    }
    for (let q = pl.period; q < pl.period + pl.length; q++) {
      const per = grid.periods[q];
      for (const w of pl.weeks) {
        for (const id of pl.sectionIds) {
          const s = sec.get(id);
          claim("section-clash", id, s ? sectionLabel(s) : "A section", pl, q, w);
        }
        for (const id of pl.facultyIds) claim("faculty-clash", id, fac.get(id)?.name ?? "A teacher", pl, q, w);
        for (const id of pl.roomIds) claim("room-clash", id, room.get(id)?.name ?? "A room", pl, q, w);
      }
      if (!per) continue;
      const key = slotKey(pl.day, per.start);
      for (const id of pl.facultyIds) {
        const f = fac.get(id);
        if (f?.unavailable.includes(key)) {
          clashes.push({ type: "unavailable", message: `${f.name} is marked unavailable on ${when(pl.day, q, pl.weeks[0] ?? 0)}.` });
        }
      }
      for (const id of pl.roomIds) {
        const r = room.get(id);
        if (r?.unavailable.includes(key)) {
          clashes.push({ type: "unavailable", message: `${r.name} is marked unavailable on ${when(pl.day, q, pl.weeks[0] ?? 0)}.` });
        }
      }
    }
  }

  for (const [fid, h] of hours) {
    const f = fac.get(fid);
    if (f && Math.max(...h) > f.maxHours + 1e-9) {
      clashes.push({ type: "overload", message: `${f.name} teaches ${Math.max(...h)} h a week, above the ${f.maxHours} h limit.` });
    }
  }

  // Every subject must receive its weekly sessions for every section.
  for (const subject of data.subjects) {
    for (const s of subjectSections(subject, data.sections)) {
      const mine = result.placements.filter((p) => p.subjectId === subject.id && p.sectionIds.includes(s.id));
      const lectures = mine.filter((p) => p.kind === "lecture").length;
      if (lectures < subject.lecturesPerWeek) {
        clashes.push({
          type: "hours-missing",
          message: `${subject.name} for ${sectionLabel(s)} has ${lectures} of ${subject.lecturesPerWeek} weekly lectures.`,
        });
      }
      const labs = mine.filter((p) => p.kind === "lab").length;
      if (labs < subject.labsPerWeek) {
        clashes.push({
          type: "hours-missing",
          message: `${subject.name} for ${sectionLabel(s)} has ${labs} of ${subject.labsPerWeek} weekly labs.`,
        });
      }
    }
  }
  return clashes;
}
