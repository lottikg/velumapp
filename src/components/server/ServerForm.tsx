import { CircleCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { probeServer } from "@/lib/jellyfin/commands";
import { useAuthStore } from "@/lib/store/authStore";
import { toAppError, type AppError } from "@/lib/utils/errors";
import type { Server, ServerInfo } from "@/types";

interface Props {
  /** Absent when adding a new server. */
  server?: Server;
  submitLabel: string;
  onSaved?: () => void;
}

export function ServerForm({ server, submitLabel, onSaved }: Props) {
  const { t } = useTranslation();
  const saveServer = useAuthStore((s) => s.saveServer);
  const [url, setUrl] = useState(server?.url ?? "");
  const [name, setName] = useState(server?.name ?? "");
  const [allowInvalidCerts, setAllowInvalidCerts] = useState(server?.allowInvalidCerts ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const [info, setInfo] = useState<ServerInfo | null>(null);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await action();
    } catch (e) {
      setError(toAppError(e));
    } finally {
      setBusy(false);
    }
  };

  const test = () => run(async () => setInfo(await probeServer(url, allowInvalidCerts)));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await saveServer({ id: server?.id, name, url, allowInvalidCerts });
      onSaved?.();
    });
  };

  const edit = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setError(null);
    setInfo(null);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="server-url">{t("server.url")}</Label>
        <Input
          id="server-url"
          value={url}
          onChange={(e) => edit(setUrl)(e.target.value)}
          placeholder="https://jellyfin.example.com"
          spellCheck={false}
          autoCapitalize="none"
          required
          autoFocus
        />
        <p className="text-xs text-muted-foreground">{t("server.urlHint")}</p>
        {url.trim().toLowerCase().startsWith("http://") && (
          <p className="text-xs text-destructive">{t("server.httpWarning")}</p>
        )}
        {server && url !== server.url && server.users.length > 0 && (
          <p className="text-xs text-destructive">{t("server.editUrlWarning")}</p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="server-name">{t("server.name")}</Label>
        <Input id="server-name" value={name} onChange={(e) => setName(e.target.value)} />
        <p className="text-xs text-muted-foreground">{t("server.nameHint")}</p>
      </div>

      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <Label htmlFor="server-certs">{t("server.allowInvalidCerts")}</Label>
          <p className="text-xs text-muted-foreground">{t("server.allowInvalidCertsHint")}</p>
        </div>
        <Switch
          id="server-certs"
          checked={allowInvalidCerts}
          onCheckedChange={edit(setAllowInvalidCerts)}
        />
      </div>

      {error && <ErrorAlert error={error} />}
      {info && (
        <p role="status" className="flex items-center gap-2 text-sm text-emerald-400">
          <CircleCheck className="size-4" />
          {t("server.testOk", { name: info.serverName, version: info.version })}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" disabled={busy || !url.trim()} onClick={test}>
          {t("server.test")}
        </Button>
        <Button type="submit" disabled={busy || !url.trim()}>
          {busy ? t("common.loading") : submitLabel}
        </Button>
      </div>
    </form>
  );
}
