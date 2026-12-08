import { UserRound, X } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { RemoveAccountDialog } from "@/components/download/RemoveAccountDialog";
import { ErrorAlert } from "@/components/ErrorAlert";
import { CenteredScreen } from "@/components/layout/CenteredScreen";
import { ServerSwitcher } from "@/components/server/ServerSwitcher";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { countDownloads, releaseDownloads } from "@/lib/downloads/commands";
import { probeServer } from "@/lib/jellyfin/commands";
import { useAuthStore } from "@/lib/store/authStore";
import { selectActiveServer, useServerStore } from "@/lib/store/serverStore";
import { cn } from "@/lib/utils";
import { toAppError, type AppError } from "@/lib/utils/errors";
import type { Server } from "@/types";

type Health = { version: string } | { error: AppError } | null;

function useServerHealth(server: Server) {
  const [health, setHealth] = useState<Health>(null);
  const [attempt, setAttempt] = useState(0);
  const { url, allowInvalidCerts } = server;

  useEffect(() => {
    let cancelled = false;
    setHealth(null);
    probeServer(url, allowInvalidCerts)
      .then(({ version }) => !cancelled && setHealth({ version }))
      .catch((e) => !cancelled && setHealth({ error: toAppError(e) }));
    return () => {
      cancelled = true;
    };
  }, [url, allowInvalidCerts, attempt]);

  return { health, retry: useCallback(() => setAttempt((n) => n + 1), []) };
}

function LoginForm({ server }: { server: Server }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const sessionExpired = useAuthStore((s) => s.sessionExpired);
  const signedInAs = useAuthStore((s) => s.user);
  const { health, retry } = useServerHealth(server);
  const expiredUser = server.users.find((u) => u.id === server.activeUserId);
  const [username, setUsername] = useState(sessionExpired ? (expiredUser?.name ?? "") : "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);

  const run = async (action: () => Promise<void>, goHome = true) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      if (goHome) navigate("/");
    } catch (e) {
      setError(toAppError(e));
    } finally {
      setBusy(false);
    }
  };

  const [forgetting, setForgetting] = useState<{
    id: string;
    name: string;
    downloads: number;
  } | null>(null);
  const forget = (userId: string, deleteFiles: boolean) =>
    run(async () => {
      await releaseDownloads(server.id, deleteFiles, userId);
      await useAuthStore.getState().logout(server.id, userId, true);
    }, false);
  // Only asks when there is something to decide.
  const askForget = (user: { id: string; name: string }) =>
    run(async () => {
      const downloads = await countDownloads(server.id, user.id);
      if (downloads) setForgetting({ id: user.id, name: user.name, downloads });
      else await useAuthStore.getState().logout(server.id, user.id, true);
    }, false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(() => useAuthStore.getState().login(server.id, username, password));
  };

  return (
    <>
      <div className="text-center">
        <h1 className="text-2xl font-semibold">{t("auth.title")}</h1>
        <p className="mt-1 truncate text-muted-foreground">{server.url}</p>
        <p role="status" className="mt-2 flex items-center justify-center gap-2 text-sm">
          <span
            className={cn(
              "size-2 rounded-full",
              !health ? "bg-muted-foreground" : "error" in health ? "bg-destructive" : "bg-emerald-400",
            )}
          />
          {!health
            ? t("server.checking")
            : "error" in health
              ? t("server.offline")
              : t("server.online", { version: health.version })}
        </p>
      </div>

      {sessionExpired && (
        <Alert>
          <AlertDescription>{t("auth.expired")}</AlertDescription>
        </Alert>
      )}
      {health && "error" in health && <ErrorAlert error={health.error} onRetry={retry} />}

      {server.users.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">{t("auth.savedUsers")}</p>
          {server.users.map((user) => (
            <div key={user.id} className="flex gap-2">
              <Button
                variant="outline"
                size="lg"
                className="flex-1 justify-start"
                disabled={busy}
                onClick={() =>
                  user.hasSession
                    ? void run(() => useAuthStore.getState().switchUser(server.id, user.id))
                    : setUsername(user.name)
                }
              >
                <UserRound />
                {user.name}
                {!user.hasSession && (
                  <span className="ml-auto text-xs text-muted-foreground">
                    {t("auth.signedOut")}
                  </span>
                )}
              </Button>
              <Button
                variant="ghost"
                size="icon-lg"
                disabled={busy}
                aria-label={`${t("auth.forget")}: ${user.name}`}
                title={t("auth.forget")}
                onClick={() => void askForget(user)}
              >
                <X />
              </Button>
            </div>
          ))}
        </div>
      )}

      <RemoveAccountDialog
        open={!!forgetting}
        onClose={() => setForgetting(null)}
        title={t("auth.forgetTitle", { name: forgetting?.name })}
        downloads={forgetting?.downloads ?? null}
        keptHint={t("downloads.keptUser")}
        confirmLabel={t("auth.forget")}
        onConfirm={(deleteFiles) => forgetting && void forget(forgetting.id, deleteFiles)}
      />

      <Card>
        <CardContent>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="username">{t("auth.username")}</Label>
              <Input
                id="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                autoFocus
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="password">{t("auth.password")}</Label>
              {/* Not required: Jellyfin allows users without a password. */}
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>
            {error && <ErrorAlert error={error} />}
            <Button type="submit" size="lg" disabled={busy || !username.trim()}>
              {busy ? t("auth.submitting") : t("auth.submit")}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <ServerSwitcher />
        </div>
        {signedInAs && (
          <Button variant="ghost" onClick={() => navigate("/")}>
            {t("common.back")}
          </Button>
        )}
      </div>
    </>
  );
}

export default function Login() {
  const server = useServerStore(selectActiveServer);
  if (!server) return null;
  return (
    <CenteredScreen>
      {/* Keyed so form state never carries over to another server. */}
      <LoginForm key={server.id} server={server} />
    </CenteredScreen>
  );
}
