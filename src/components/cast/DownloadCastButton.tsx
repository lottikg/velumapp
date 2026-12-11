import { Cast } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { usePlayDownloadOnDevice } from "@/hooks/usePlayDownloadOnDevice";
import { castProblem } from "@/lib/cast/download";
import type { Download } from "@/lib/downloads/types";
import { useAuthStore } from "@/lib/store/authStore";
import { useCastStore } from "@/lib/store/castStore";
import { DevicePicker } from "./DevicePicker";

function Inner({ download }: { download: Download }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const playOnDevice = usePlayDownloadOnDevice();
  const problem = castProblem(download);
  const label = problem ? t(`cast.downloadProblem.${problem}`) : t("cast.button");
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label={label}
        title={label}
        disabled={!!problem}
        onClick={() =>
          // Once connected, there is no television to choose.
          useCastStore.getState().device ? playOnDevice(download.id) : setOpen(true)
        }
      >
        <Cast />
      </Button>
      {open && (
        <DevicePicker
          description={download.meta.name}
          onClose={() => setOpen(false)}
          onPick={(device) => {
            useCastStore.getState().connect(device);
            playOnDevice(download.id);
          }}
        />
      )}
    </>
  );
}

/** On a downloaded film: plays it on a television, from the disk. Needs a signed-in session. */
export function DownloadCastButton({ download }: { download: Download }) {
  const signedIn = useAuthStore((s) => s.status === "signedIn");
  return signedIn ? <Inner download={download} /> : null;
}
