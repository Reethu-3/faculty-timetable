// Data model for a department timetable setup. Stored as JSON on timetable_projects.data.

export const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type DayKey = (typeof DAY_KEYS)[number];
export const DAY_LABELS: Record<DayKey, string> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};
export type DayType = "full" | "half" | "off";

export const DEPARTMENTS = [
  "CSE",
  "AIML",
  "ISE",
  "ECE",
  "EEE",
  "Mechanical",
  "Civil",
  "Data Science",
  "MBA",
  "Basic Sciences",
] as const;

export interface Faculty {
  id: string;
  name: string;
  department: string;
  specialization: string;
  /** Maximum teaching hours per week. */
  maxHours: number;
  /** Times the faculty member cannot teach, as `${day}|${startMinute}` keys. */
  unavailable: string[];
}

export interface Section {
  id: string;
  semester: number;
  name: string;
  students: number;
}

export type SubjectKind = "core" | "common" | "elective";
export type LabPattern = "weekly" | "alternate" | "weekA" | "weekB";

export interface Subject {
  id: string;
  code: string;
  name: string;
  semester: number;
  /** Sections that take the subject. Empty means every section of the semester. */
  sectionIds: string[];
  kind: SubjectKind;
  lecturesPerWeek: number;
  /** Periods per lecture session. */
  lecturePeriods: number;
  labsPerWeek: number;
  /** Consecutive periods per lab session. */
  labPeriods: number;
  labPattern: LabPattern;
  /** Parallel lab batches per section, each in its own lab. */
  labBatches: number;
  /** Equipment the lab must have; empty for any lab. */
  labEquipment: string;
  /** Faculty qualified to teach the subject. */
  facultyIds: string[];
}

export type RoomType = "classroom" | "lab";
export interface Room {
  id: string;
  name: string;
  type: RoomType;
  capacity: number;
  equipment: string[];
  unavailable: string[];
}

export interface BreakSlot {
  id: string;
  label: string;
  start: string;
  end: string;
}

export interface Preferences {
  days: Record<DayKey, DayType>;
  startTime: string;
  fullDayEnd: string;
  halfDayEnd: string;
  periodMinutes: number;
  breaks: BreakSlot[];
  /** Longest run of back-to-back periods a faculty member may teach. */
  maxContinuous: number;
  /** When true, half days never run past the half-day end time. */
  halfDaysStrict: boolean;
  weekMode: "single" | "ab";
}

export interface ProjectData {
  faculty: Faculty[];
  sections: Section[];
  subjects: Subject[];
  rooms: Room[];
  prefs: Preferences;
}

export interface Placement {
  id: string;
  subjectId: string;
  sectionIds: string[];
  kind: "lecture" | "lab";
  facultyIds: string[];
  roomIds: string[];
  day: DayKey;
  /** Index of the first period in the day's period list. */
  period: number;
  length: number;
  /** 0 = Week A (or the only week), 1 = Week B. */
  weeks: number[];
}

export interface Issue {
  level: "error" | "warning" | "info";
  message: string;
}

export interface TimetableResult {
  version: 1;
  generatedAt: string;
  seed: number;
  inputHash: string;
  weekCount: number;
  placements: Placement[];
  issues: Issue[];
  /** Weekly teaching hours per faculty id, per week. */
  facultyHours: Record<string, number[]>;
  stats: {
    sessions: number;
    placed: number;
    attempts: number;
    penalty: number;
    ms: number;
  };
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function defaultPreferences(): Preferences {
  return {
    days: { mon: "full", tue: "full", wed: "half", thu: "full", fri: "half", sat: "off", sun: "off" },
    startTime: "09:00",
    fullDayEnd: "16:00",
    halfDayEnd: "13:00",
    periodMinutes: 60,
    breaks: [{ id: "lunch", label: "Lunch", start: "13:00", end: "14:00" }],
    maxContinuous: 3,
    halfDaysStrict: true,
    weekMode: "single",
  };
}

export function emptyProjectData(): ProjectData {
  return { faculty: [], sections: [], subjects: [], rooms: [], prefs: defaultPreferences() };
}

function arr<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

/** Fills in anything missing from saved data so older or partial saves still load. */
export function normalizeProjectData(raw: unknown): ProjectData {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<ProjectData>;
  const d = defaultPreferences();
  const p = (r.prefs ?? {}) as Partial<Preferences>;
  return {
    faculty: arr<Faculty>(r.faculty).map((f) => ({
      id: f.id ?? uid(),
      name: f.name ?? "",
      department: f.department ?? "",
      specialization: f.specialization ?? "",
      maxHours: Number(f.maxHours) || 16,
      unavailable: arr<string>(f.unavailable),
    })),
    sections: arr<Section>(r.sections).map((s) => ({
      id: s.id ?? uid(),
      semester: Number(s.semester) || 1,
      name: s.name ?? "A",
      students: Number(s.students) || 0,
    })),
    subjects: arr<Subject>(r.subjects).map((s) => ({
      id: s.id ?? uid(),
      code: s.code ?? "",
      name: s.name ?? "",
      semester: Number(s.semester) || 1,
      sectionIds: arr<string>(s.sectionIds),
      kind: s.kind ?? "core",
      lecturesPerWeek: Number(s.lecturesPerWeek) || 0,
      lecturePeriods: Number(s.lecturePeriods) || 1,
      labsPerWeek: Number(s.labsPerWeek) || 0,
      labPeriods: Number(s.labPeriods) || 2,
      labPattern: s.labPattern ?? "weekly",
      labBatches: Number(s.labBatches) || 1,
      labEquipment: s.labEquipment ?? "",
      facultyIds: arr<string>(s.facultyIds),
    })),
    rooms: arr<Room>(r.rooms).map((m) => ({
      id: m.id ?? uid(),
      name: m.name ?? "",
      type: m.type === "lab" ? "lab" : "classroom",
      capacity: Number(m.capacity) || 0,
      equipment: arr<string>(m.equipment),
      unavailable: arr<string>(m.unavailable),
    })),
    prefs: {
      days: { ...d.days, ...(p.days ?? {}) },
      startTime: p.startTime ?? d.startTime,
      fullDayEnd: p.fullDayEnd ?? d.fullDayEnd,
      halfDayEnd: p.halfDayEnd ?? d.halfDayEnd,
      periodMinutes: Number(p.periodMinutes) || d.periodMinutes,
      breaks: arr<BreakSlot>(p.breaks ?? d.breaks),
      maxContinuous: Number(p.maxContinuous) || d.maxContinuous,
      halfDaysStrict: p.halfDaysStrict ?? d.halfDaysStrict,
      weekMode: p.weekMode === "ab" ? "ab" : "single",
    },
  };
}

export function sectionLabel(s: Section): string {
  return `Sem ${s.semester} · ${s.name}`;
}

export function subjectSections(subject: Subject, sections: Section[]): Section[] {
  const inSem = sections.filter((s) => s.semester === subject.semester);
  if (subject.sectionIds.length === 0) return inSem;
  return inSem.filter((s) => subject.sectionIds.includes(s.id));
}

export function hashInput(data: ProjectData): string {
  const s = JSON.stringify(data);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${s.length}-${(h >>> 0).toString(36)}`;
}
