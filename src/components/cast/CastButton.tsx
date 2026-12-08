import { Cast, LoaderCircle, RotateCw, Tv } from "lucide-react";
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
import { useSession } from "@/hooks/useQuery";
import { discoverDevices, type CastDevice } from "@/lib/cast/commands";
import { startCast } from "@/lib/cast/start";
import { toAppError, type AppError } from "@/lib/utils/errors";

function DeviceDialog({
  itemId,
  title,
  onClose,
}: {
  itemId: string;
  title: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { context, serverId } = useSession();
  const [devices, setDevices] = useState<CastDevice[] | null>(null);
  const [starting, setStarting] = useState<string | null>(null);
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

  const start = async (deviceId: string) => {
    setStarting(deviceId);
    setError(null);
    try {
      await startCast(context, serverId, deviceId, itemId);
      onClose();
    } catch (e) {
      setError(toAppError(e));
      setStarting(null);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("cast.title")}</DialogTitle>
          <DialogDescription>{title}</DialogDescription>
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
                  disabled={starting !== null}
                  onClick={() => void start(device.id)}
                >
                  {starting === device.id ? <LoaderCircle className="animate-spin" /> : <Tv />}
                  {device.name}
                  <span className="ml-auto text-xs text-muted-foreground">{device.model}</span>
                </Button>
              </li>
            ))}
          </ul>
        )}
        <Button
          variant="ghost"
          className="self-end"
          disabled={devices === null || starting !== null}
          onClick={search}
        >
          <RotateCw />
          {t("cast.again")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

export function CastButton({ itemId, title }: { itemId: string; title: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="lg" variant="outline" onClick={() => setOpen(true)}>
        <Cast />
        {t("cast.button")}
      </Button>
      {open && <DeviceDialog itemId={itemId} title={title} onClose={() => setOpen(false)} />}
    </>
  );
}
