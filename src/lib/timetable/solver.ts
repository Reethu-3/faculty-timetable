// Deterministic constraint-based timetable generator.
// Phase 1 assigns qualified faculty to every subject/section within workload limits.
// Phase 2 places sessions on the weekly grid with randomized-greedy search, conflict
// repair ("kicking") and several seeded restarts, keeping the lowest-penalty result.
import { buildGrid, slotKey } from "./slots";
import {
  hashInput,
  sectionLabel,
  subjectSections,
  type Issue,
  type Placement,
  type ProjectData,
  type RoomType,
  type TimetableResult,
} from "./types";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface TeachSlot {
  subjectIdx: number;
  sectionIdx: number;
  kind: "lecture" | "lab";
  batch: number;
  hours: number[];
  eligible: number[];
  assigned: number;
}
interface Need {
  type: RoomType;
  minCap: number;
  equipment: string;
  sectionIdx: number;
  cands: number[];
  /** False when no room of this type was entered at all: scheduled without a room. */
  wanted: boolean;
}
interface Session {
  idx: number;
  subjectIdx: number;
  kind: "lecture" | "lab";
  sectionIdxs: number[];
  facultyIdxs: number[];
  needs: Need[];
  len: number;
  weekOptions: number[][];
}
interface Placed {
  d: number;
  p: number;
  weeks: number[];
  rooms: number[];
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export function generateTimetable(data: ProjectData, seed = 1): TimetableResult {
  const t0 = Date.now();
  const issues: Issue[] = [];
  const { faculty, sections, subjects, rooms, prefs } = data;
  const grid = buildGrid(prefs);
  const D = grid.days.length;
  const P = grid.periods.length;
  const W = prefs.weekMode === "ab" ? 2 : 1;
  const S = D * P;
  const hpp = prefs.periodMinutes / 60;
  const allWeeks = W === 2 ? [0, 1] : [0];

  const finish = (placements: Placement[], stats: TimetableResult["stats"]): TimetableResult => {
    const order = { error: 0, warning: 1, info: 2 } as const;
    issues.sort((a, b) => order[a.level] - order[b.level]);
    const facultyHours: Record<string, number[]> = {};
    for (const f of faculty) facultyHours[f.id] = allWeeks.map(() => 0);
    for (const pl of placements) {
      for (const fid of pl.facultyIds) {
        const h = facultyHours[fid];
        if (!h) continue;
        for (const w of pl.weeks) h[w] = (h[w] ?? 0) + pl.length * hpp;
      }
    }
    return {
      version: 1,
      generatedAt: new Date().toISOString(),
      seed,
      inputHash: hashInput(data),
      weekCount: W,
      placements,
      issues,
      facultyHours,
      stats,
    };
  };

  if (D === 0 || P === 0) {
    issues.push({
      level: "error",
      message:
        D === 0
          ? "No working days are selected. Choose at least one full or half day in Preferences."
          : "The working hours leave no room for a single period. Check the start time, end time and period length.",
    });
    return finish([], { sessions: 0, placed: 0, attempts: 0, penalty: 0, ms: Date.now() - t0 });
  }

  const blockOf = grid.periods.map((p) => p.block);
  let longestBlock = 1;
  {
    let run = 1;
    for (let q = 1; q < P; q++) {
      run = blockOf[q] === blockOf[q - 1] ? run + 1 : 1;
      if (run > longestBlock) longestBlock = run;
    }
  }

  const nFac = faculty.length;
  const nSec = sections.length;
  const nRoom = rooms.length;
  const facIdx = new Map(faculty.map((f, i) => [f.id, i]));
  const secIdx = new Map(sections.map((s, i) => [s.id, i]));

  const staticBusy = (keys: string[]): Uint8Array => {
    const set = new Set(keys);
    const a = new Uint8Array(S);
    if (set.size === 0) return a;
    grid.days.forEach((day, d) => {
      grid.periods.forEach((per, p) => {
        if (set.has(slotKey(day.key, per.start))) a[d * P + p] = 1;
      });
    });
    return a;
  };
  const facU = faculty.map((f) => staticBusy(f.unavailable));
  const roomU = rooms.map((r) => staticBusy(r.unavailable));

  // ---------- Phase 1: faculty assignment ----------
  const teach: TeachSlot[] = [];
  let altNoteNeeded = false;
  const activeSubjects: { subjectIdx: number; sectionIdxs: number[] }[] = [];

  subjects.forEach((sub, subjectIdx) => {
    const label = sub.name || sub.code || "Unnamed subject";
    const secs = subjectSections(sub, sections)
      .map((s) => secIdx.get(s.id))
      .filter((i): i is number => i !== undefined);
    if (secs.length === 0) {
      issues.push({
        level: "warning",
        message: `${label} has no sections in semester ${sub.semester}, so it was not scheduled.`,
      });
      return;
    }
    if (sub.lecturesPerWeek <= 0 && sub.labsPerWeek <= 0) {
      issues.push({ level: "warning", message: `${label} has no weekly lectures or labs set.` });
      return;
    }
    const eligible = sub.facultyIds
      .map((id) => facIdx.get(id))
      .filter((i): i is number => i !== undefined);
    if (eligible.length === 0) {
      issues.push({
        level: "error",
        message: `No faculty is marked as able to teach ${label}, so it was left out of the timetable.`,
      });
      return;
    }
    activeSubjects.push({ subjectIdx, sectionIdxs: secs });
    const lecH = sub.lecturesPerWeek * sub.lecturePeriods * hpp;
    const labH = sub.labsPerWeek * sub.labPeriods * hpp;
    if (W === 1 && sub.labsPerWeek > 0 && sub.labPattern !== "weekly") altNoteNeeded = true;
    const labHours = allWeeks.map((w) => {
      if (W === 1) return labH;
      if (sub.labPattern === "weekA") return w === 0 ? labH : 0;
      if (sub.labPattern === "weekB") return w === 1 ? labH : 0;
      return labH;
    });
    for (const sectionIdx of secs) {
      if (sub.lecturesPerWeek > 0) {
        teach.push({
          subjectIdx,
          sectionIdx,
          kind: "lecture",
          batch: 0,
          hours: allWeeks.map(() => lecH),
          eligible,
          assigned: -1,
        });
      }
      if (sub.labsPerWeek > 0) {
        for (let b = 0; b < Math.max(1, sub.labBatches); b++) {
          teach.push({
            subjectIdx,
            sectionIdx,
            kind: "lab",
            batch: b,
            hours: labHours,
            eligible,
            assigned: -1,
          });
        }
      }
    }
  });
  if (altNoteNeeded) {
    issues.push({
      level: "info",
      message:
        "Alternate-week labs run every week because the timetable repeats weekly. Switch to Week A / Week B in Preferences to alternate them.",
    });
  }

  const load = faculty.map(() => allWeeks.map(() => 0));
  const fits = (f: number, hours: number[]) =>
    allWeeks.every((w) => load[f]![w]! + hours[w]! <= faculty[f]!.maxHours + 1e-9);
  const addLoad = (f: number, hours: number[], sign: number) => {
    for (const w of allWeeks) load[f]![w]! += sign * hours[w]!;
  };
  const sumH = (h: number[]) => h.reduce((a, b) => a + b, 0);
  const teachOrder = teach
    .map((t, i) => ({ t, i }))
    .sort(
      (a, b) =>
        a.t.eligible.length - b.t.eligible.length || sumH(b.t.hours) - sumH(a.t.hours) || a.i - b.i,
    )
    .map((x) => x.t);

  for (const slot of teachOrder) {
    let best = -1;
    let bestScore = Infinity;
    for (const f of slot.eligible) {
      if (!fits(f, slot.hours)) continue;
      const max = Math.max(1, faculty[f]!.maxHours);
      let score = Math.max(...allWeeks.map((w) => (load[f]![w]! + slot.hours[w]!) / max));
      for (const other of teach) {
        if (other.assigned !== f || other === slot) continue;
        if (other.subjectIdx !== slot.subjectIdx || other.sectionIdx !== slot.sectionIdx) continue;
        // Same teacher for a section's lecture and lab is good; one teacher on two parallel batches is not.
        score += other.kind === "lab" && slot.kind === "lab" ? 10 : -0.5;
      }
      if (score < bestScore - 1e-9) {
        bestScore = score;
        best = f;
      }
    }
    if (best < 0) {
      // One-step repair: hand one of a qualified teacher's other classes to a colleague.
      outer: for (const f of slot.eligible) {
        for (const other of teach) {
          if (other.assigned !== f) continue;
          addLoad(f, other.hours, -1);
          if (fits(f, slot.hours)) {
            const g = other.eligible.find((x) => x !== f && fits(x, other.hours));
            if (g !== undefined) {
              other.assigned = g;
              addLoad(g, other.hours, 1);
              best = f;
              break outer;
            }
          }
          addLoad(f, other.hours, 1);
        }
      }
    }
    if (best >= 0) {
      slot.assigned = best;
      addLoad(best, slot.hours, 1);
    }
  }

  const reported = new Set<string>();
  for (const slot of teach) {
    if (slot.assigned >= 0) continue;
    const key = `${slot.subjectIdx}|${slot.sectionIdx}|${slot.kind}`;
    if (reported.has(key)) continue;
    reported.add(key);
    const sub = subjects[slot.subjectIdx]!;
    const who = slot.eligible
      .map((f) => `${faculty[f]!.name || "Unnamed"} (${fmt(Math.max(...load[f]!))}/${fmt(faculty[f]!.maxHours)} h)`)
      .join(", ");
    issues.push({
      level: "error",
      message: `${sub.name} ${slot.kind} for ${sectionLabel(sections[slot.sectionIdx]!)} has no teacher: every qualified faculty member is at their weekly limit (needs ${fmt(Math.max(...slot.hours))} h). Qualified: ${who}.`,
    });
  }

  // ---------- Build sessions ----------
  const hasType: Record<RoomType, boolean> = {
    classroom: rooms.some((r) => r.type === "classroom"),
    lab: rooms.some((r) => r.type === "lab"),
  };
  if (!hasType.classroom) {
    issues.push({
      level: "warning",
      message: "No classrooms were entered, so lectures have no room and room clashes are not checked.",
    });
  }
  const roomsFor = (type: RoomType, minCap: number, equipment: string): number[] => {
    const eq = equipment.trim().toLowerCase();
    return rooms
      .map((r, i) => ({ r, i }))
      .filter(
        ({ r }) =>
          r.type === type &&
          r.capacity >= minCap &&
          (eq === "" || r.equipment.some((e) => e.trim().toLowerCase() === eq)),
      )
      .sort((a, b) => a.r.capacity - b.r.capacity || a.i - b.i)
      .map((x) => x.i);
  };

  const sessions: Session[] = [];
  let droppedPeriods = 0;
  let warnedNoLabs = false;
  for (const { subjectIdx, sectionIdxs } of activeSubjects) {
    const sub = subjects[subjectIdx]!;
    const groups = sub.kind === "elective" ? [sectionIdxs] : sectionIdxs.map((s) => [s]);
    for (const group of groups) {
      const groupName = group.map((s) => sectionLabel(sections[s]!)).join(", ");
      for (const kind of ["lecture", "lab"] as const) {
        const count = kind === "lecture" ? sub.lecturesPerWeek : sub.labsPerWeek;
        if (count <= 0) continue;
        const len = Math.max(1, kind === "lecture" ? sub.lecturePeriods : sub.labPeriods);
        const slots = teach.filter(
          (t) => t.subjectIdx === subjectIdx && t.kind === kind && group.includes(t.sectionIdx),
        );
        if (slots.some((t) => t.assigned < 0)) {
          droppedPeriods += count * len;
          continue;
        }
        const facultyIdxs = [...new Set(slots.map((t) => t.assigned))];
        if (kind === "lab" && sub.labBatches > 1) {
          for (const s of group) {
            const mine = slots.filter((t) => t.sectionIdx === s).map((t) => t.assigned);
            if (new Set(mine).size < mine.length) {
              issues.push({
                level: "warning",
                message: `${sub.name} lab for ${sectionLabel(sections[s]!)} has ${mine.length} batches but only ${new Set(mine).size} available teacher(s), so one teacher supervises more than one batch.`,
              });
            }
          }
        }
        const needs: Need[] = [];
        let impossible = "";
        for (const s of group) {
          const students = sections[s]!.students;
          const type: RoomType = kind === "lab" ? "lab" : "classroom";
          const batches = kind === "lab" ? Math.max(1, sub.labBatches) : 1;
          const minCap = Math.ceil(students / batches);
          const equipment = kind === "lab" ? sub.labEquipment : "";
          for (let b = 0; b < batches; b++) {
            if (!hasType[type]) {
              if (type === "lab" && !warnedNoLabs) {
                warnedNoLabs = true;
                issues.push({
                  level: "warning",
                  message: "No laboratories were entered, so lab sessions have no room and lab clashes are not checked.",
                });
              }
              needs.push({ type, minCap, equipment, sectionIdx: s, cands: [], wanted: false });
              continue;
            }
            const cands = roomsFor(type, minCap, equipment);
            if (cands.length === 0) {
              impossible = `no ${type === "lab" ? "laboratory" : "classroom"} seats ${minCap} students${equipment.trim() ? ` with ${equipment.trim()}` : ""}`;
            }
            needs.push({ type, minCap, equipment, sectionIdx: s, cands, wanted: true });
          }
        }
        if (!impossible && len > longestBlock) {
          impossible = `it needs ${len} periods in a row but the longest stretch without a break is ${longestBlock}`;
        }
        if (impossible) {
          droppedPeriods += count * len;
          issues.push({
            level: "error",
            message: `${sub.name} ${kind} for ${groupName} cannot be scheduled: ${impossible}.`,
          });
          continue;
        }
        let weekOptions: number[][] = [allWeeks];
        if (kind === "lab" && W === 2) {
          if (sub.labPattern === "weekA") weekOptions = [[0]];
          else if (sub.labPattern === "weekB") weekOptions = [[1]];
          else if (sub.labPattern === "alternate") weekOptions = [[0], [1]];
        }
        for (let n = 0; n < count; n++) {
          sessions.push({
            idx: sessions.length,
            subjectIdx,
            kind,
            sectionIdxs: group,
            facultyIdxs,
            needs,
            len,
            weekOptions,
          });
        }
      }
    }
  }

  // Capacity pre-check: does each section's weekly load fit into the week at all?
  const weekCapacity = grid.days.reduce((a, d) => a + d.periodCount, 0);
  sections.forEach((sec, s) => {
    const need = allWeeks.map(() => 0);
    for (const ses of sessions) {
      if (!ses.sectionIdxs.includes(s)) continue;
      if (ses.weekOptions.length > 1) continue;
      for (const w of ses.weekOptions[0]!) need[w]! += ses.len;
    }
    const worst = Math.max(...need);
    if (worst > weekCapacity) {
      issues.push({
        level: "error",
        message: `${sectionLabel(sec)} needs ${worst} periods a week but the working days only hold ${weekCapacity}. Reduce weekly hours or add working time.`,
      });
    }
  });

  // Home classroom per section (largest sections choose first) keeps a class in one room.
  const home = sections.map(() => -1);
  {
    const taken = new Set<number>();
    const order = sections.map((_, i) => i).sort((a, b) => sections[b]!.students - sections[a]!.students || a - b);
    for (const s of order) {
      const c = roomsFor("classroom", sections[s]!.students, "").find((r) => !taken.has(r));
      if (c !== undefined) {
        home[s] = c;
        taken.add(c);
      }
    }
  }

  const n = sessions.length;
  if (n === 0) {
    if (issues.length === 0) {
      issues.push({ level: "error", message: "There is nothing to schedule yet. Add sections, subjects and faculty first." });
    }
    return finish([], { sessions: 0, placed: 0, attempts: 0, penalty: 0, ms: Date.now() - t0 });
  }
  const bySubject = new Map<number, number[]>();
  for (const s of sessions) {
    const l = bySubject.get(s.subjectIdx) ?? [];
    l.push(s.idx);
    bySubject.set(s.subjectIdx, l);
  }

  // ---------- Phase 2: placement ----------
  let secBusy: Int32Array[] = [];
  let facBusy: Int32Array[] = [];
  let roomBusy: Int32Array[] = [];
  let placed: (Placed | null)[] = [];
  const reset = () => {
    secBusy = Array.from({ length: W * nSec }, () => new Int32Array(S));
    facBusy = Array.from({ length: W * nFac }, () => new Int32Array(S));
    roomBusy = Array.from({ length: W * nRoom }, () => new Int32Array(S));
    placed = sessions.map(() => null);
  };

  const staticOk = (s: Session, d: number, p: number): boolean => {
    if (p + s.len > grid.days[d]!.periodCount) return false;
    for (let q = p + 1; q < p + s.len; q++) if (blockOf[q] !== blockOf[p]) return false;
    for (const f of s.facultyIdxs) {
      const u = facU[f]!;
      for (let q = p; q < p + s.len; q++) if (u[d * P + q]) return false;
    }
    return true;
  };

  const continuityOk = (f: number, w: number, d: number, p: number, len: number): boolean => {
    const busy = facBusy[w * nFac + f]!;
    const base = d * P;
    let back = 0;
    for (let q = p - 1; q >= 0 && blockOf[q] === blockOf[p] && busy[base + q] !== 0; q--) back++;
    let fwd = 0;
    const end = p + len - 1;
    for (let q = end + 1; q < P && blockOf[q] === blockOf[end] && busy[base + q] !== 0; q++) fwd++;
    return (back === 0 && fwd === 0) || back + fwd + len <= prefs.maxContinuous;
  };

  const freeOk = (s: Session, d: number, p: number, weeks: number[]): boolean => {
    const base = d * P;
    for (const w of weeks) {
      for (const sec of s.sectionIdxs) {
        const b = secBusy[w * nSec + sec]!;
        for (let q = p; q < p + s.len; q++) if (b[base + q] !== 0) return false;
      }
      for (const f of s.facultyIdxs) {
        const b = facBusy[w * nFac + f]!;
        for (let q = p; q < p + s.len; q++) if (b[base + q] !== 0) return false;
        if (!continuityOk(f, w, d, p, s.len)) return false;
      }
    }
    return true;
  };

  const roomFree = (r: number, d: number, p: number, len: number, weeks: number[]): boolean => {
    const base = d * P;
    const u = roomU[r]!;
    for (let q = p; q < p + len; q++) if (u[base + q]) return false;
    for (const w of weeks) {
      const b = roomBusy[w * nRoom + r]!;
      for (let q = p; q < p + len; q++) if (b[base + q] !== 0) return false;
    }
    return true;
  };

  const pickRooms = (s: Session, d: number, p: number, weeks: number[]): number[] | null => {
    const chosen: number[] = [];
    for (const need of s.needs) {
      if (!need.wanted) {
        chosen.push(-1);
        continue;
      }
      let pick = -1;
      const h = need.type === "classroom" ? home[need.sectionIdx]! : -1;
      if (h >= 0 && need.cands.includes(h) && !chosen.includes(h) && roomFree(h, d, p, s.len, weeks)) {
        pick = h;
      } else {
        for (const r of need.cands) {
          if (chosen.includes(r)) continue;
          if (roomFree(r, d, p, s.len, weeks)) {
            pick = r;
            break;
          }
        }
      }
      if (pick < 0) return null;
      chosen.push(pick);
    }
    return chosen;
  };

  const gaps = (busy: Int32Array, base: number, addStart: number, addLen: number): number => {
    let first = -1;
    let last = -1;
    let count = 0;
    for (let q = 0; q < P; q++) {
      if (busy[base + q] !== 0 || (q >= addStart && q < addStart + addLen)) {
        if (first < 0) first = q;
        last = q;
        count++;
      }
    }
    return count === 0 ? 0 : last - first + 1 - count;
  };

  const cost = (s: Session, d: number, p: number, weeks: number[], chosen: number[]): number => {
    const base = d * P;
    const day = grid.days[d]!;
    let c = p * 1.5;
    for (let q = p; q < p + s.len; q++) if (q >= day.overflowFrom) c += 1000;
    for (const w of weeks) {
      for (const sec of s.sectionIdxs) {
        const b = secBusy[w * nSec + sec]!;
        c += 25 * (gaps(b, base, p, s.len) - gaps(b, base, -1, 0));
        if (s.kind === "lecture") {
          const seen = new Set<number>();
          for (let q = 0; q < P; q++) {
            const o = b[base + q]!;
            if (o !== 0 && !seen.has(o)) {
              seen.add(o);
              const other = sessions[o - 1]!;
              if (other.subjectIdx === s.subjectIdx && other.kind === "lecture") c += 60;
            }
          }
        }
      }
      for (const f of s.facultyIdxs) {
        const b = facBusy[w * nFac + f]!;
        c += 8 * (gaps(b, base, p, s.len) - gaps(b, base, -1, 0));
        let used = s.len;
        for (let q = 0; q < P; q++) if (b[base + q] !== 0) used++;
        if (used > 4) c += 15 * (used - 4);
      }
    }
    s.needs.forEach((need, i) => {
      const h = need.type === "classroom" ? home[need.sectionIdx]! : -1;
      if (h >= 0 && chosen[i] !== h) c += 3;
    });
    if (s.weekOptions.length > 1) {
      for (const o of bySubject.get(s.subjectIdx) ?? []) {
        const pl = placed[o];
        if (pl && sessions[o]!.kind === "lab" && pl.weeks.length === 1 && pl.weeks[0] === weeks[0]) c += 5;
      }
    }
    return c;
  };

  const mark = (s: Session, pl: Placed, value: number) => {
    const base = pl.d * P;
    for (const w of pl.weeks) {
      for (const sec of s.sectionIdxs) secBusy[w * nSec + sec]!.fill(value, base + pl.p, base + pl.p + s.len);
      for (const f of s.facultyIdxs) facBusy[w * nFac + f]!.fill(value, base + pl.p, base + pl.p + s.len);
      for (const r of pl.rooms) if (r >= 0) roomBusy[w * nRoom + r]!.fill(value, base + pl.p, base + pl.p + s.len);
    }
  };
  const place = (s: Session, pl: Placed) => {
    mark(s, pl, s.idx + 1);
    placed[s.idx] = pl;
  };
  const unplace = (s: Session) => {
    const pl = placed[s.idx];
    if (!pl) return;
    mark(s, pl, 0);
    placed[s.idx] = null;
  };

  const findBest = (s: Session, rng: () => number): Placed | null => {
    let best: Placed | null = null;
    let bestCost = Infinity;
    for (let d = 0; d < D; d++) {
      for (let p = 0; p + s.len <= P; p++) {
        if (!staticOk(s, d, p)) continue;
        for (const weeks of s.weekOptions) {
          if (!freeOk(s, d, p, weeks)) continue;
          const chosen = pickRooms(s, d, p, weeks);
          if (!chosen) continue;
          const c = cost(s, d, p, weeks, chosen) + rng() * 0.9;
          if (c < bestCost) {
            bestCost = c;
            best = { d, p, weeks, rooms: chosen };
          }
        }
      }
    }
    return best;
  };

  const kickCount = new Int32Array(n);
  const findKick = (s: Session, rng: () => number): { pl: Placed; victims: number[] } | null => {
    let best: { pl: Placed; victims: number[] } | null = null;
    let bestScore = Infinity;
    for (let d = 0; d < D; d++) {
      for (let p = 0; p + s.len <= P; p++) {
        if (!staticOk(s, d, p)) continue;
        const base = d * P;
        for (const weeks of s.weekOptions) {
          const victims = new Set<number>();
          for (const w of weeks) {
            for (let q = p; q < p + s.len; q++) {
              for (const sec of s.sectionIdxs) {
                const o = secBusy[w * nSec + sec]![base + q]!;
                if (o) victims.add(o - 1);
              }
              for (const f of s.facultyIdxs) {
                const o = facBusy[w * nFac + f]![base + q]!;
                if (o) victims.add(o - 1);
              }
            }
          }
          if (victims.size > 3) continue;
          const saved = [...victims].map((v) => ({ v, pl: placed[v]! }));
          for (const { v } of saved) unplace(sessions[v]!);
          let chosen: number[] | null = null;
          if (freeOk(s, d, p, weeks)) {
            chosen = pickRooms(s, d, p, weeks);
            if (!chosen) {
              // Free a room by evicting whoever holds the best-fitting one.
              const extra = new Set<number>();
              for (const need of s.needs) {
                if (!need.wanted) continue;
                const r = need.cands.find((x) => {
                  for (let q = p; q < p + s.len; q++) if (roomU[x]![base + q]) return false;
                  return true;
                });
                if (r === undefined) continue;
                for (const w of weeks) {
                  for (let q = p; q < p + s.len; q++) {
                    const o = roomBusy[w * nRoom + r]![base + q]!;
                    if (o) extra.add(o - 1);
                  }
                }
              }
              if (extra.size > 0 && extra.size + victims.size <= 3) {
                const more = [...extra].map((v) => ({ v, pl: placed[v]! }));
                for (const { v } of more) unplace(sessions[v]!);
                chosen = freeOk(s, d, p, weeks) ? pickRooms(s, d, p, weeks) : null;
                for (const { v, pl } of more) place(sessions[v]!, pl);
                if (chosen) for (const { v } of more) victims.add(v);
              }
            }
          }
          for (const { v, pl } of saved) place(sessions[v]!, pl);
          if (!chosen || victims.size === 0) continue;
          let score = rng() * 0.5;
          for (const v of victims) score += 1 + kickCount[v]! * 2;
          if (score < bestScore) {
            bestScore = score;
            best = { pl: { d, p, weeks, rooms: chosen }, victims: [...victims] };
          }
        }
      }
    }
    return best;
  };

  const penalty = (): number => {
    let total = 0;
    for (const s of sessions) {
      const pl = placed[s.idx];
      if (!pl) {
        total += 10000 * s.len;
        continue;
      }
      const day = grid.days[pl.d]!;
      for (let q = pl.p; q < pl.p + s.len; q++) if (q >= day.overflowFrom) total += 1000;
    }
    for (let w = 0; w < W; w++) {
      for (let d = 0; d < D; d++) {
        for (let sec = 0; sec < nSec; sec++) {
          const b = secBusy[w * nSec + sec]!;
          total += 25 * gaps(b, d * P, -1, 0);
          const seen = new Set<number>();
          const subs = new Set<number>();
          for (let q = 0; q < P; q++) {
            const o = b[d * P + q]!;
            if (!o || seen.has(o)) continue;
            seen.add(o);
            const ses = sessions[o - 1]!;
            if (ses.kind !== "lecture") continue;
            if (subs.has(ses.subjectIdx)) total += 60;
            subs.add(ses.subjectIdx);
          }
        }
        for (let f = 0; f < nFac; f++) total += 8 * gaps(facBusy[w * nFac + f]!, d * P, -1, 0);
      }
    }
    return total;
  };

  const feasibleStatic = sessions.map((s) => {
    let c = 0;
    for (let d = 0; d < D; d++) for (let p = 0; p + s.len <= P; p++) if (staticOk(s, d, p)) c++;
    return c;
  });

  const attempts = Math.min(30, Math.max(4, Math.round(3000 / n)));
  let bestPlaced: (Placed | null)[] | null = null;
  let bestPenalty = Infinity;
  let done = 0;
  for (let a = 0; a < attempts; a++) {
    const rng = mulberry32(seed * 7919 + a * 104729 + 17);
    reset();
    kickCount.fill(0);
    const key = sessions.map(
      (s) =>
        s.len * 100 +
        s.sectionIdxs.length * 30 +
        s.needs.length * 10 -
        feasibleStatic[s.idx]! * 0.5 +
        (a === 0 ? 0 : rng() * 25),
    );
    const queue = sessions.map((s) => s.idx).sort((x, y) => key[y]! - key[x]! || x - y);
    let kicks = 0;
    const maxKicks = 12 * n;
    const failed: number[] = [];
    while (queue.length > 0) {
      const s = sessions[queue.shift()!]!;
      const pl = findBest(s, rng);
      if (pl) {
        place(s, pl);
        continue;
      }
      if (kicks < maxKicks) {
        const k = findKick(s, rng);
        if (k) {
          for (const v of k.victims) {
            unplace(sessions[v]!);
            kickCount[v]!++;
            queue.push(v);
          }
          kicks += k.victims.length;
          place(s, k.pl);
          continue;
        }
      }
      failed.push(s.idx);
    }
    // Improvement: lift each session and drop it back into its best slot.
    for (let pass = 0; pass < 2; pass++) {
      for (const s of sessions) {
        const old = placed[s.idx];
        if (!old) continue;
        unplace(s);
        place(s, findBest(s, rng) ?? old);
      }
      for (const i of failed) {
        if (placed[i]) continue;
        const pl = findBest(sessions[i]!, rng);
        if (pl) place(sessions[i]!, pl);
      }
    }
    const pen = penalty();
    done++;
    if (pen < bestPenalty) {
      bestPenalty = pen;
      bestPlaced = placed.slice();
    }
    if (bestPenalty === 0 || Date.now() - t0 > 4000) break;
  }

  // ---------- Result ----------
  const placements: Placement[] = [];
  const missing = new Map<string, { s: Session; count: number; total: number }>();
  for (const s of sessions) {
    const key = `${s.subjectIdx}|${s.kind}|${s.sectionIdxs.join(",")}`;
    const m = missing.get(key) ?? { s, count: 0, total: 0 };
    m.total++;
    const pl = bestPlaced?.[s.idx];
    if (!pl) {
      m.count++;
    } else {
      placements.push({
        id: `p${s.idx}`,
        subjectId: subjects[s.subjectIdx]!.id,
        sectionIds: s.sectionIdxs.map((i) => sections[i]!.id),
        kind: s.kind,
        facultyIds: s.facultyIdxs.map((i) => faculty[i]!.id),
        roomIds: pl.rooms.filter((r) => r >= 0).map((r) => rooms[r]!.id),
        day: grid.days[pl.d]!.key,
        period: pl.p,
        length: s.len,
        weeks: pl.weeks,
      });
    }
    missing.set(key, m);
  }
  for (const { s, count, total } of missing.values()) {
    if (count === 0) continue;
    const sub = subjects[s.subjectIdx]!;
    const who = s.sectionIdxs.map((i) => sectionLabel(sections[i]!)).join(", ");
    issues.push({
      level: "error",
      message: `${sub.name} ${s.kind} for ${who}: ${count} of ${total} weekly session${total === 1 ? "" : "s"} could not be placed. There is no free time where the section, the teacher and a suitable room are all available.`,
    });
  }
  const overflow = placements.filter((pl) => {
    const day = grid.days.find((d) => d.key === pl.day);
    return day ? pl.period + pl.length > day.overflowFrom : false;
  }).length;
  if (overflow > 0) {
    issues.push({
      level: "warning",
      message: `${overflow} session${overflow === 1 ? "" : "s"} had to run past the half-day end time because the week was too full.`,
    });
  }

  return finish(placements, {
    sessions: n,
    placed: placements.length,
    attempts: done,
    penalty: bestPenalty,
    ms: Date.now() - t0,
  });
}
