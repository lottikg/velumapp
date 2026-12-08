import { Server as ServerIcon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ErrorAlert } from "@/components/ErrorAlert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useAuthStore } from "@/lib/store/authStore";
import { toAppError, type AppError } from "@/lib/utils/errors";
import type { Server } from "@/types";
import { ServerForm } from "./ServerForm";

export function ServerCard({ server, active }: { server: Server; active: boolean }) {
  const { t } = useTranslation();
  const { switchServer, removeServer } = useAuthStore.getState();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const attempt = (action: Promise<void>) => {
    setError(null);
    action.catch((e) => setError(toAppError(e)));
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

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" size="sm">
                {t("common.remove")}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {t("server.removeTitle", { name: server.name })}
                </AlertDialogTitle>
                <AlertDialogDescription>{t("server.removeDescription")}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
                <AlertDialogAction onClick={() => attempt(removeServer(server.id))}>
                  {t("common.remove")}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
        {error && <ErrorAlert error={error} />}
      </CardContent>
    </Card>
  );
}
