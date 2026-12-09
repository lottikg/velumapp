import { getVersion } from "@tauri-apps/api/app";
import { RotateCw } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { useUpdateStore } from "@/lib/store/updateStore";

const REPOSITORY = "github.com/lottikg/velumapp";

export function About() {
  const { t } = useTranslation();
  const [current, setCurrent] = useState("");
  const { version, checking, upToDate, progress, error, check, install } = useUpdateStore();

  useEffect(() => {
    getVersion().then(setCurrent, () => {});
  }, []);

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t("update.about")}</h2>
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm">
          Velum {current}
          {upToDate && <span className="text-muted-foreground"> · {t("update.upToDate")}</span>}
        </p>
        {version ? (
          <Button disabled={progress !== null} onClick={() => void install()}>
            {progress === null
              ? `${t("update.install")} (${version})`
              : t("update.installing", { percent: progress })}
          </Button>
        ) : (
          <Button variant="outline" disabled={checking} onClick={() => void check()}>
            <RotateCw className={checking ? "animate-spin" : undefined} />
            {t("update.check")}
          </Button>
        )}
      </div>
      {error && <ErrorAlert error={error} />}
      <p className="text-xs text-muted-foreground">
        {t("update.notice")} {REPOSITORY}
      </p>
    </section>
  );
}
