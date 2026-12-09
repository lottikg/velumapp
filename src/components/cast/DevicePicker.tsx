import { LoaderCircle, RotateCw, Tv } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { discoverDevices, type CastDevice } from "@/lib/cast/commands";
import { toAppError, type AppError } from "@/lib/utils/errors";

export function DevicePicker({
  description,
  onPick,
  onClose,
}: {
  description?: string;
  onPick: (device: CastDevice) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [devices, setDevices] = useState<CastDevice[] | null>(null);
  const [error, setError] = useState<AppError | null>(null);

  const search = useCallback(() => {
    setDevices(null);
    setError(null);
    discoverDevices().then(setDevices, (e) => {
      setDevices([]);
      setError(toAppError(e));
    });
  }, []);
  useEffect(search, [search]);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent {...(description ? {} : { "aria-describedby": undefined })}>
        <DialogHeader>
          <DialogTitle>{t("cast.title")}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {error && <ErrorAlert error={error} />}
        {devices === null ? (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" />
            {t("cast.searching")}
          </p>
        ) : devices.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("cast.none")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {devices.map((device) => (
              <li key={device.id}>
                <Button
                  variant="outline"
                  size="lg"
                  className="w-full justify-start"
                  onClick={() => onPick(device)}
                >
                  <Tv />
                  {device.name}
                  <span className="ml-auto text-xs text-muted-foreground">{device.model}</span>
                </Button>
              </li>
            ))}
          </ul>
        )}
        <Button variant="ghost" className="self-end" disabled={devices === null} onClick={search}>
          <RotateCw />
          {t("cast.again")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
