# Faculty Timetable Allocator

Automatic faculty and academic timetable allocation using constraint-based scheduling.

Enter a department's faculty, sections, subjects, rooms and weekly preferences once; the scheduler assigns teachers, rooms and time slots with no faculty, section or room clashes.

## Run locally

```
bun install
bun run dev
bun run test
```

The scheduling engine lives in `src/lib/timetable/`.
