import { defaultPreferences, type ProjectData } from "./types";

/** A small made-up CSE department used to demonstrate the generator. */
export function sampleProjectData(): ProjectData {
  const f = (id: string, name: string, specialization: string, maxHours: number, department = "CSE") => ({
    id,
    name,
    department,
    specialization,
    maxHours,
    unavailable: [] as string[],
  });
  const sub = (
    id: string,
    code: string,
    name: string,
    semester: number,
    lecturesPerWeek: number,
    labsPerWeek: number,
    facultyIds: string[],
    extra: Partial<ProjectData["subjects"][number]> = {},
  ) => ({
    id,
    code,
    name,
    semester,
    sectionIds: [] as string[],
    kind: "core" as const,
    lecturesPerWeek,
    lecturePeriods: 1,
    labsPerWeek,
    labPeriods: 2,
    labPattern: "weekly" as const,
    labBatches: 1,
    labEquipment: "",
    facultyIds,
    ...extra,
  });
  return {
    faculty: [
      f("fa", "Dr. Anitha Rao", "Databases, Data Mining", 16),
      f("fb", "Prof. Bharath Kumar", "Operating Systems, Systems Programming", 16),
      f("fc", "Dr. Chitra Nair", "Computer Networks, Security", 16),
      f("fd", "Prof. Dinesh Shetty", "Artificial Intelligence, Machine Learning", 16),
      f("fe", "Dr. Esha Menon", "Algorithms, Data Structures", 18),
      f("ff", "Prof. Farhan Ali", "Web Technologies, Software Engineering", 18),
      f("fg", "Dr. Gayathri Iyer", "Mathematics, Statistics", 14, "Basic Sciences"),
      { ...f("fh", "Prof. Harish Gowda", "Embedded Systems, IoT", 12, "ECE"), unavailable: ["mon|540", "mon|600"] },
    ],
    sections: [
      { id: "s3a", semester: 3, name: "A", students: 60 },
      { id: "s3b", semester: 3, name: "B", students: 55 },
      { id: "s5a", semester: 5, name: "A", students: 55 },
      { id: "s5b", semester: 5, name: "B", students: 57 },
    ],
    subjects: [
      sub("m3", "21MAT31", "Discrete Mathematics", 3, 4, 0, ["fg"], { kind: "common" }),
      sub("ds", "21CS32", "Data Structures", 3, 4, 1, ["fe", "ff"], { labBatches: 2, labEquipment: "Computers" }),
      sub("co", "21CS33", "Computer Organization", 3, 3, 0, ["fb", "fh"]),
      sub("oop", "21CS34", "Object Oriented Programming", 3, 3, 1, ["ff", "fe"], { labBatches: 2, labEquipment: "Computers" }),
      sub("db", "21CS51", "Database Management Systems", 5, 4, 1, ["fa", "ff", "fd"], { labBatches: 2, labEquipment: "Computers" }),
      sub("os", "21CS52", "Operating Systems", 5, 4, 0, ["fb"]),
      sub("cn", "21CS53", "Computer Networks", 5, 3, 1, ["fc", "fh"], { labBatches: 2, labEquipment: "Networking kit" }),
      sub("ai", "21CS54", "Artificial Intelligence", 5, 3, 0, ["fd", "fa"]),
      sub("oe", "21OE55", "Open Elective: Internet of Things", 5, 2, 0, ["fh", "fd", "fc"], { kind: "elective" }),
    ],
    rooms: [
      { id: "r1", name: "Room 301", type: "classroom", capacity: 65, equipment: [], unavailable: [] },
      { id: "r2", name: "Room 302", type: "classroom", capacity: 60, equipment: [], unavailable: [] },
      { id: "r3", name: "Room 303", type: "classroom", capacity: 60, equipment: [], unavailable: [] },
      { id: "r4", name: "Room 304", type: "classroom", capacity: 60, equipment: [], unavailable: [] },
      { id: "l1", name: "Programming Lab 1", type: "lab", capacity: 32, equipment: ["Computers"], unavailable: [] },
      { id: "l2", name: "Programming Lab 2", type: "lab", capacity: 32, equipment: ["Computers"], unavailable: [] },
      { id: "l3", name: "Networks Lab", type: "lab", capacity: 30, equipment: ["Computers", "Networking kit"], unavailable: [] },
      { id: "l4", name: "Systems Lab", type: "lab", capacity: 30, equipment: ["Computers", "Networking kit"], unavailable: [] },
    ],
    prefs: defaultPreferences(),
  };
}
