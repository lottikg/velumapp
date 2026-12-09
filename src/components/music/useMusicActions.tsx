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
import { useCastStore } from "@/lib/store/castStore";
import { useMusicStore, type QueueTrack } from "@/lib/store/musicStore";
import { useUiStore } from "@/lib/store/uiStore";

/**
 * Starting music from a page. While connected to a television it asks to
 * disconnect first; render `dialog` for that.
 */
export function useMusicActions() {
  const { t } = useTranslation();
  const device = useCastStore((s) => s.device);
  const [blocked, setBlocked] = useState<(() => void) | null>(null);

  const guard = (action: () => void) => (device ? setBlocked(() => action) : action());
  const start = (shuffle: boolean | null, tracks: QueueTrack[], index?: number) =>
    guard(() => {
      if (shuffle !== null) useUiStore.setState({ musicShuffle: shuffle });
      useMusicStore.getState().play(tracks, index);
    });

  const dialog = (
    <Dialog open={!!blocked} onOpenChange={(open) => !open && setBlocked(null)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("music.castTitle")}</DialogTitle>
          <DialogDescription>
            {t("music.castBlocked", { name: device?.name ?? "" })}
          </DialogDescription>
        </DialogHeader>
        <Button
          onClick={() => {
            useCastStore.getState().disconnect();
            blocked?.();
            setBlocked(null);
          }}
        >
          {t("cast.watchHere")}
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
