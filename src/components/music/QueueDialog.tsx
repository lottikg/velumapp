import { ListMusic, Volume2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuthStore } from "@/lib/store/authStore";
import { useMusicStore } from "@/lib/store/musicStore";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/lib/utils/media";
import { usePlaylistPicker } from "./usePlaylistPicker";

/** The queue in play order: what was heard, what plays and what comes next. */
export function QueueDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { queue, index, jump, remove, clearUpcoming } = useMusicStore();
  const picker = usePlaylistPicker();
  const online = useAuthStore((s) => s.status === "signedIn");

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{t("music.queue")}</DialogTitle>
        </DialogHeader>
        <ol
          className="flex max-h-[55vh] flex-col overflow-y-auto"
          // Opens showing the current track.
          ref={(list) => list?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" })}
        >
          {queue.map((entry, i) => (
            <li key={entry.key} className="flex items-center gap-1">
              <button
                type="button"
                aria-current={i === index || undefined}
                onClick={() => jump(i)}
                className={cn(
                  "flex min-w-0 flex-1 items-center gap-3 rounded px-2 py-1.5 text-left text-sm hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  i < index && "opacity-50",
                )}
              >
                <span className="w-4">
                  {i === index && <Volume2 className="size-4 text-primary-hover" aria-hidden />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate", i === index && "text-primary-hover")}>
                    {entry.name}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">{entry.artist}</span>
                </span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {formatDuration(entry.duration * 10_000_000)}
                </span>
              </button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t("music.remove", { name: entry.name })}
                title={t("music.remove", { name: entry.name })}
                onClick={() => remove(entry.key)}
              >
                <X />
              </Button>
            </li>
          ))}
        </ol>
        <div className="flex justify-end gap-2">
          {online && <Button
            variant="ghost"
            // The queue as it plays, each song once.
            onClick={() => picker.open([...new Set(queue.map((entry) => entry.id))])}
          >
            <ListMusic />
            {t("playlists.saveQueue")}
          </Button>}
          <Button variant="ghost" disabled={index >= queue.length - 1} onClick={clearUpcoming}>
            {t("music.clear")}
          </Button>
        </div>
        {picker.dialog}
      </DialogContent>
    </Dialog>
  );
}
