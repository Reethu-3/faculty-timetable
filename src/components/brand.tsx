import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn("grid size-7 grid-cols-2 gap-0.5 rounded-md bg-primary p-1.5", className)} aria-hidden="true">
      <span className="rounded-[2px] bg-marigold" />
      <span className="rounded-[2px] bg-primary-foreground/90" />
      <span className="rounded-[2px] bg-primary-foreground/90" />
      <span className="rounded-[2px] bg-primary-foreground/45" />
    </span>
  );
}

export function Brand() {
  return (
    <span className="flex items-center gap-2">
      <BrandMark />
      <span className="font-display text-lg font-semibold tracking-tight text-foreground">Faculty Timetable Allocator</span>
    </span>
  );
}
