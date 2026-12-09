import { listen } from "@tauri-apps/api/event";
import { Download, X } from "lucide-react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { useUpdateStore } from "@/lib/store/updateStore";

/** Looks for a new version when the app opens. */
export function useUpdateCheck() {
  useEffect(() => {
    void useUpdateStore.getState().check(true);
    const unlisten = listen<number>("update-progress", (event) =>
      useUpdateStore.setState({ progress: event.payload }),
    );
    return () => void unlisten.then((stop) => stop()).catch(() => {});
  }, []);
}

/** Offers the new version; nothing is installed without a click. */
export function UpdateNotice() {
  const { t } = useTranslation();
  const { version, progress, dismissed, error, install, dismiss } = useUpdateStore();
  if (!version || dismissed) return null;

  return (
    <aside aria-label={t("update.title")} className="flex flex-col gap-2 border-b bg-card px-6 py-2">
      <div className="flex items-center gap-3">
        <Download className="size-4 shrink-0 text-primary-hover" aria-hidden />
        <p role="status" className="min-w-0 flex-1 text-sm">
          {progress === null
            ? t("update.available", { version })
            : t("update.installing", { percent: progress })}
        </p>
        {progress === null && (
          <>
            <Button size="sm" onClick={() => void install()}>
              {t("update.install")}
            </Button>
            <Button size="icon" variant="ghost" aria-label={t("update.later")} onClick={dismiss}>
              <X />
            </Button>
          </>
        )}
      </div>
      {error && <ErrorAlert error={error} onRetry={() => void install()} />}
    </aside>
  );
}
