import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { isActive, useCastStore } from "@/lib/store/castStore";
import { useMusicStore, type QueueTrack } from "@/lib/store/musicStore";
import { useUiStore } from "@/lib/store/uiStore";

/**
 * Starting music from a page. If a film is playing on the connected television
 * it asks before replacing it; render `dialog` for that.
 */
export function useMusicActions() {
  const { t } = useTranslation();
  const device = useCastStore((s) => s.device);
  const film = useCastStore((s) => (s.media && isActive(s.status) ? s.media.title : null));
  const [blocked, setBlocked] = useState<(() => void) | null>(null);

  // A film playing on the television would be replaced by the music.
  const guard = (action: () => void) => (film ? setBlocked(() => action) : action());
  const start = (shuffle: boolean | null, tracks: QueueTrack[], index?: number) =>
    guard(() => {
      if (shuffle !== null) useUiStore.setState({ musicShuffle: shuffle });
      useMusicStore.getState().play(tracks, index);
    });

  const dialog = (
    <Dialog open={!!blocked} onOpenChange={(open) => !open && setBlocked(null)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("music.replaceTitle")}</DialogTitle>
          <DialogDescription>
            {t("music.replaceBody", { name: device?.name ?? "", title: film ?? "" })}
          </DialogDescription>
        </DialogHeader>
        <Button
          onClick={() => {
            blocked?.();
            setBlocked(null);
          }}
        >
          {t("music.replace")}
        </Button>
      </DialogContent>
    </Dialog>
  );

  return {
    /** Plays from a clicked track, respecting the shuffle setting. */
    playFrom: (tracks: QueueTrack[], index: number) => start(null, tracks, index),
    playAll: (tracks: QueueTrack[]) => start(false, tracks, 0),
    shuffleAll: (tracks: QueueTrack[]) => start(true, tracks),
    playNext: (tracks: QueueTrack[]) => guard(() => useMusicStore.getState().playNext(tracks)),
    enqueue: (tracks: QueueTrack[]) => guard(() => useMusicStore.getState().enqueue(tracks)),
    dialog,
  };
}
