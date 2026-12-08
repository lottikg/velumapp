import { FolderOpen } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { chooseDownloadDir, getDownloadDir } from "@/lib/downloads/commands";

export function DownloadFolder() {
  const { t } = useTranslation();
  const [dir, setDir] = useState("");
  useEffect(() => {
    getDownloadDir().then(setDir, () => {});
  }, []);

  return (
    <section className="flex items-center justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="text-lg font-semibold">{t("downloads.folder")}</h2>
        <p className="truncate text-sm select-text">{dir}</p>
        <p className="text-xs text-muted-foreground">{t("downloads.folderHint")}</p>
      </div>
      <Button variant="outline" onClick={() => void chooseDownloadDir().then(setDir, () => {})}>
        <FolderOpen />
        {t("downloads.changeFolder")}
      </Button>
    </section>
  );
}
