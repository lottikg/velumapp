import { Cast } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { usePlayOnDevice } from "@/hooks/usePlayOnDevice";
import { useCastStore } from "@/lib/store/castStore";
import { DevicePicker } from "./DevicePicker";

/** On a title: chooses a television and plays there. */
export function CastButton({ itemId, title }: { itemId: string; title: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const connected = useCastStore((s) => !!s.device);
  const playOnDevice = usePlayOnDevice();
  // Once connected, "play" already goes to the television.
  if (connected) return null;
  return (
    <>
      <Button size="lg" variant="outline" onClick={() => setOpen(true)}>
        <Cast />
        {t("cast.button")}
      </Button>
      {open && (
        <DevicePicker
          description={title}
          onClose={() => setOpen(false)}
          onPick={(device) => {
            useCastStore.getState().connect(device);
            playOnDevice(itemId);
          }}
        />
      )}
    </>
  );
}
