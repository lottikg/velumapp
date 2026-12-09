import type { AudioFormat } from "@/lib/music/format";
import { cn } from "@/lib/utils";

/** Lossless formats stand out. */
export function FormatBadge({ format }: { format: AudioFormat }) {
  return (
    <span
      className={cn(
        "rounded border px-1.5 text-[0.65rem] font-semibold tracking-wide",
        format.lossless ? "border-primary text-primary-hover" : "text-muted-foreground",
      )}
    >
      {format.label}
    </span>
  );
}
