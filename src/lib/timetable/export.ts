import { buildGrid, formatTime } from "./slots";
import { DAY_KEYS, DAY_LABELS, sectionLabel, type ProjectData, type TimetableResult } from "./types";

const esc = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Every scheduled session as CSV rows, one row per section. */
export function timetableCsv(data: ProjectData, result: TimetableResult): string {
  const grid = buildGrid(data.prefs);
  const name = <T extends { id: string }>(list: T[], id: string, pick: (t: T) => string) => {
    const hit = list.find((x) => x.id === id);
    return hit ? pick(hit) : "";
  };
  const rows: (string | number)[][] = [
    ["Week", "Day", "Start", "End", "Section", "Subject code", "Subject", "Type", "Faculty", "Room"],
  ];
  const sorted = [...result.placements].sort(
    (a, b) => DAY_KEYS.indexOf(a.day) - DAY_KEYS.indexOf(b.day) || a.period - b.period,
  );
  for (const pl of sorted) {
    const first = grid.periods[pl.period];
    const last = grid.periods[pl.period + pl.length - 1];
    const sub = data.subjects.find((s) => s.id === pl.subjectId);
    const week =
      result.weekCount === 1 ? "Every week" : pl.weeks.length === 2 ? "A and B" : pl.weeks[0] === 0 ? "A" : "B";
    for (const sid of pl.sectionIds) {
      rows.push([
        week,
        DAY_LABELS[pl.day],
        first ? formatTime(first.start) : "",
        last ? formatTime(last.end) : "",
        name(data.sections, sid, sectionLabel),
        sub?.code ?? "",
        sub?.name ?? "",
        pl.kind === "lab" ? "Lab" : "Lecture",
        pl.facultyIds.map((id) => name(data.faculty, id, (f) => f.name)).join("; "),
        pl.roomIds.map((id) => name(data.rooms, id, (r) => r.name)).join("; "),
      ]);
    }
  }
  return rows.map((r) => r.map(esc).join(",")).join("\n");
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
