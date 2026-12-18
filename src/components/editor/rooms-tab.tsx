import { Clock, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { uid, type Room, type RoomType } from "@/lib/timetable/types";

import { AvailabilityGrid, NumberInput, SectionHeader, type EditorProps } from "./shared";

export function RoomsTab({ data, update }: EditorProps) {
  const patch = (id: string, p: Partial<Room>) =>
    update((d) => ({ ...d, rooms: d.rooms.map((r) => (r.id === id ? { ...r, ...p } : r)) }));
  const add = (type: RoomType) =>
    update((d) => {
      const n = d.rooms.filter((r) => r.type === type).length + 1;
      return {
        ...d,
        rooms: [
          ...d.rooms,
          {
            id: uid(),
            name: type === "lab" ? `Lab ${n}` : `Room ${n}`,
            type,
            capacity: type === "lab" ? 30 : 60,
            equipment: [],
            unavailable: [],
          },
        ],
      };
    });

  const group = (type: RoomType, title: string, text: string) => {
    const list = data.rooms.filter((r) => r.type === type);
    return (
      <div className="rounded-xl border bg-card p-4">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            <h3 className="text-lg font-semibold">
              {title} <span className="font-mono text-sm font-normal text-muted-foreground">({list.length})</span>
            </h3>
            <p className="text-sm text-muted-foreground">{text}</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => add(type)}>
            <Plus /> Add {type === "lab" ? "laboratory" : "classroom"}
          </Button>
        </div>
        {list.length > 0 && (
          <div className="mt-4 grid gap-2">
            <div
              className={`hidden gap-2 text-xs text-muted-foreground sm:grid ${type === "lab" ? "sm:grid-cols-[minmax(0,1.2fr)_6rem_minmax(0,1.5fr)_auto_auto]" : "sm:grid-cols-[minmax(0,1fr)_6rem_auto_auto]"}`}
            >
              <span>Name</span>
              <span>Capacity</span>
              {type === "lab" && <span>Equipment (comma separated)</span>}
              <span className="w-9" />
              <span className="w-9" />
            </div>
            {list.map((r) => (
              <div
                key={r.id}
                className={`grid grid-cols-[minmax(0,1fr)_6rem] gap-2 ${type === "lab" ? "sm:grid-cols-[minmax(0,1.2fr)_6rem_minmax(0,1.5fr)_auto_auto]" : "sm:grid-cols-[minmax(0,1fr)_6rem_auto_auto]"}`}
              >
                <Input aria-label="Room name" value={r.name} onChange={(e) => patch(r.id, { name: e.target.value })} />
                <NumberInput aria-label={`Capacity of ${r.name}`} value={r.capacity} min={1} max={1000} onChange={(n) => patch(r.id, { capacity: n })} />
                {type === "lab" && (
                  <Input
                    aria-label={`Equipment in ${r.name}`}
                    className="col-span-2 sm:col-span-1"
                    placeholder="Computers, Networking kit"
                    defaultValue={r.equipment.join(", ")}
                    onBlur={(e) =>
                      patch(r.id, {
                        equipment: e.target.value
                          .split(",")
                          .map((x) => x.trim())
                          .filter(Boolean),
                      })
                    }
                  />
                )}
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant={r.unavailable.length > 0 ? "secondary" : "ghost"}
                      size="icon"
                      aria-label={`Availability of ${r.name}`}
                      title="When is this room available?"
                    >
                      <Clock />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto max-w-[90vw]" align="end">
                    <p className="mb-2 text-sm font-medium">{r.name} availability</p>
                    <AvailabilityGrid prefs={data.prefs} value={r.unavailable} onChange={(u) => patch(r.id, { unavailable: u })} />
                  </PopoverContent>
                </Popover>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground hover:text-destructive"
                  aria-label={`Remove ${r.name}`}
                  onClick={() => update((d) => ({ ...d, rooms: d.rooms.filter((x) => x.id !== r.id) }))}
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div>
      <SectionHeader title="Rooms" text="Classrooms and laboratories, how many students each holds and when each can be used." />
      <div className="grid gap-4">
        {group("classroom", "Classrooms", "Lectures are placed in a classroom large enough for the section.")}
        {group("lab", "Laboratories", "Lab sessions go to a lab that fits the batch and has the equipment the subject needs.")}
      </div>
    </div>
  );
}
