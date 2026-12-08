import { Server as ServerIcon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { RemoveAccountDialog } from "@/components/download/RemoveAccountDialog";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { countDownloads, releaseDownloads } from "@/lib/downloads/commands";
import { useAuthStore } from "@/lib/store/authStore";
import { toAppError, type AppError } from "@/lib/utils/errors";
import type { Server } from "@/types";
import { ServerForm } from "./ServerForm";

export function ServerCard({ server, active }: { server: Server; active: boolean }) {
  const { t } = useTranslation();
  const { switchServer, removeServer } = useAuthStore.getState();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const attempt = (action: Promise<unknown>) => {
    setError(null);
    action.catch((e) => setError(toAppError(e)));
  };

  const [removing, setRemoving] = useState(false);
  const [downloads, setDownloads] = useState<number | null>(null);
  const askRemoval = () => {
    setDownloads(null);
    setRemoving(true);
    attempt(countDownloads(server.id).then(setDownloads));
  };

  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <ServerIcon className="size-5 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{server.name}</p>
            <p className="truncate text-sm text-muted-foreground select-text">{server.url}</p>
          </div>
          {active ? (
            <span className="rounded-full bg-primary/20 px-2 py-0.5 text-xs">
              {t("server.active")}
            </span>
          ) : (
            <Button size="sm" onClick={() => attempt(switchServer(server.id))}>
              {t("server.use")}
            </Button>
          )}

          <Dialog open={editing} onOpenChange={setEditing}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                {t("common.edit")}
              </Button>
            </DialogTrigger>
            <DialogContent aria-describedby={undefined}>
              <DialogHeader>
                <DialogTitle>{t("server.editTitle")}</DialogTitle>
              </DialogHeader>
              <ServerForm
                server={server}
                submitLabel={t("common.save")}
                onSaved={() => setEditing(false)}
              />
            </DialogContent>
          </Dialog>

          <Button variant="destructive" size="sm" onClick={askRemoval}>
            {t("common.remove")}
          </Button>
          <RemoveAccountDialog
            open={removing}
            onClose={() => setRemoving(false)}
            title={t("server.removeTitle", { name: server.name })}
            description={t("server.removeDescription")}
            downloads={downloads}
            keptHint={t("downloads.keptServer")}
            confirmLabel={t("common.remove")}
            onConfirm={(deleteFiles) =>
              attempt(
                releaseDownloads(server.id, deleteFiles).then(() => removeServer(server.id)),
              )
            }
          />
        </div>
        {error && <ErrorAlert error={error} />}
      </CardContent>
    </Card>
  );
}
