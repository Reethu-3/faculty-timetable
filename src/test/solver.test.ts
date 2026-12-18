import { describe, expect, it } from "vitest";

import { sampleProjectData } from "@/lib/timetable/sample";
import { buildGrid } from "@/lib/timetable/slots";
import { generateTimetable } from "@/lib/timetable/solver";
import { defaultPreferences, type ProjectData } from "@/lib/timetable/types";
import { checkTimetable } from "@/lib/timetable/validate";

const types = (data: ProjectData, seed = 1) => {
  const result = generateTimetable(data, seed);
  return { result, clashes: checkTimetable(data, result) };
};

function tiny(): ProjectData {
  return {
    faculty: [
      { id: "a", name: "Faculty A", department: "CSE", specialization: "", maxHours: 16, unavailable: [] },
      { id: "b", name: "Faculty B", department: "CSE", specialization: "", maxHours: 16, unavailable: [] },
    ],
    sections: [
      { id: "s1", semester: 5, name: "A", students: 50 },
      { id: "s2", semester: 5, name: "B", students: 50 },
    ],
    subjects: [
      {
        id: "dbms", code: "DB", name: "DBMS", semester: 5, sectionIds: [], kind: "core",
        lecturesPerWeek: 4, lecturePeriods: 1, labsPerWeek: 0, labPeriods: 2,
        labPattern: "weekly", labBatches: 1, labEquipment: "", facultyIds: ["a"],
      },
      {
        id: "os", code: "OS", name: "OS", semester: 5, sectionIds: [], kind: "core",
        lecturesPerWeek: 4, lecturePeriods: 1, labsPerWeek: 0, labPeriods: 2,
        labPattern: "weekly", labBatches: 1, labEquipment: "", facultyIds: ["b"],
      },
    ],
    rooms: [
      { id: "r1", name: "R1", type: "classroom", capacity: 60, equipment: [], unavailable: [] },
      { id: "r2", name: "R2", type: "classroom", capacity: 60, equipment: [], unavailable: [] },
    ],
    prefs: defaultPreferences(),
  };
}

describe("timetable generator", () => {
  it("schedules the sample department with no clashes and every weekly hour delivered", () => {
    const data = sampleProjectData();
    const { result, clashes } = types(data);
    expect(clashes).toEqual([]);
    expect(result.issues.filter((i) => i.level === "error")).toEqual([]);
  });

  it("only gives a subject to faculty qualified for it", () => {
    const { result } = types(tiny());
    for (const p of result.placements) {
      expect(p.facultyIds).toEqual([p.subjectId === "dbms" ? "a" : "b"]);
    }
  });

  it("never puts a faculty member, a section or a room in two places at once", () => {
    const { clashes } = types(tiny());
    const kinds = clashes.map((c) => c.type);
    expect(kinds).not.toContain("faculty-clash");
    expect(kinds).not.toContain("section-clash");
    expect(kinds).not.toContain("room-clash");
  });

  it("gives every subject its required sessions per week", () => {
    const { result } = types(tiny());
    const count = (sub: string, sec: string) =>
      result.placements.filter((p) => p.subjectId === sub && p.sectionIds.includes(sec)).length;
    expect(count("dbms", "s1")).toBe(4);
    expect(count("dbms", "s2")).toBe(4);
    expect(count("os", "s1")).toBe(4);
  });

  it("never exceeds a faculty member's maximum weekly hours and warns instead", () => {
    const data = tiny();
    data.faculty[0]!.maxHours = 5; // DBMS needs 4 h for each of two sections
    const { result, clashes } = types(data);
    expect(Math.max(...(result.facultyHours["a"] ?? [0]))).toBeLessThanOrEqual(5);
    expect(clashes.map((c) => c.type)).not.toContain("overload");
    expect(result.issues.some((i) => i.level === "error" && i.message.includes("weekly limit"))).toBe(true);
  });

  it("respects faculty availability restrictions", () => {
    const data = tiny();
    const grid = buildGrid(data.prefs);
    data.faculty[0]!.unavailable = grid.periods.flatMap((p) => [`mon|${p.start}`, `tue|${p.start}`]);
    const { result, clashes } = types(data);
    expect(result.placements.filter((p) => p.facultyIds.includes("a") && (p.day === "mon" || p.day === "tue"))).toEqual([]);
    expect(clashes).toEqual([]);
  });

  it("keeps half days to the morning when the preference is compulsory", () => {
    const data = sampleProjectData();
    const grid = buildGrid(data.prefs);
    const { result } = types(data);
    for (const p of result.placements) {
      const day = grid.days.find((d) => d.key === p.day)!;
      if (day.type === "half") expect(grid.periods[p.period + p.length - 1]!.end).toBeLessThanOrEqual(13 * 60);
    }
  });

  it("holds labs in consecutive periods inside a laboratory that fits the batch", () => {
    const data = sampleProjectData();
    const { result } = types(data);
    const labs = result.placements.filter((p) => p.kind === "lab");
    expect(labs.length).toBeGreaterThan(0);
    const grid = buildGrid(data.prefs);
    for (const lab of labs) {
      expect(lab.length).toBe(2);
      expect(grid.periods[lab.period]!.block).toBe(grid.periods[lab.period + 1]!.block);
      expect(lab.roomIds.length).toBe(2);
      for (const id of lab.roomIds) expect(data.rooms.find((r) => r.id === id)!.type).toBe("lab");
    }
  });

  it("runs an open elective for all sections of the semester at the same time", () => {
    const data = sampleProjectData();
    const { result } = types(data);
    const oe = result.placements.filter((p) => p.subjectId === "oe");
    expect(oe.length).toBe(2);
    for (const p of oe) expect(p.sectionIds.sort()).toEqual(["s5a", "s5b"]);
  });

  it("alternates labs between Week A and Week B", () => {
    const data = sampleProjectData();
    data.prefs.weekMode = "ab";
    for (const s of data.subjects) if (s.labsPerWeek > 0) s.labPattern = "alternate";
    const { result, clashes } = types(data);
    expect(clashes).toEqual([]);
    const labs = result.placements.filter((p) => p.kind === "lab");
    expect(labs.every((p) => p.weeks.length === 1)).toBe(true);
    expect(new Set(labs.map((p) => p.weeks[0])).size).toBe(2);
  });

  it("gives the same timetable for the same input", () => {
    const a = generateTimetable(sampleProjectData(), 3).placements;
    const b = generateTimetable(sampleProjectData(), 3).placements;
    expect(a).toEqual(b);
  });

  it("reports what could not be scheduled when the week is too small", () => {
    const data = tiny();
    data.prefs.days = { mon: "half", tue: "off", wed: "off", thu: "off", fri: "off", sat: "off", sun: "off" };
    const { result } = types(data);
    expect(result.issues.some((i) => i.level === "error")).toBe(true);
  });
});
