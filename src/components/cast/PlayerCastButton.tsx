import { Cast } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/useQuery";
import type { CastOptions } from "@/lib/cast/prepare";
import { useCastStore } from "@/lib/store/castStore";
import { DevicePicker } from "./DevicePicker";

/** Inside the player: continues on a television from the same point. */
export function PlayerCastButton({
  itemId,
  downloadId,
  current,
  onOpenChange,
}: {
  itemId: string;
  /** Set when the video is a download, played from the disk. */
  downloadId?: string;
  /** Read when the television is chosen, as the video keeps playing. */
  current: () => CastOptions;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { context, serverId } = useSession();
  const [open, setOpen] = useState(false);
  const toggle = (value: boolean) => {
    setOpen(value);
    onOpenChange(value);
  };

  return (
    <>
      <Button
        variant="ghost"
        size="icon-lg"
        aria-label={t("cast.button")}
        title={t("cast.button")}
        onClick={() => toggle(true)}
      >
        <Cast />
      </Button>
      {open && (
        <DevicePicker
          onClose={() => toggle(false)}
          onPick={(device) => {
            const options = current();
            const { connect, play, playDownload } = useCastStore.getState();
            connect(device);
            // Before leaving, so the guard of this route sees it is on its way.
            if (downloadId) void playDownload(context, serverId, downloadId, options);
            else void play(context, serverId, itemId, options);
            navigate("/remote", { replace: true });
          }}
        />
      )}
    </>
  );
}
