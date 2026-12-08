import { useTranslation } from "react-i18next";
import { DownloadItem } from "@/components/download/DownloadItem";
import { Empty } from "@/components/media/States";
import { useDownloads } from "@/hooks/useDownloads";
import type { Download } from "@/lib/downloads/types";

function Section({ title, items }: { title: string; items: Download[] }) {
  if (!items.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      <ul className="flex flex-col gap-2">
        {items.map((download) => (
          <DownloadItem key={download.id} download={download} />
        ))}
      </ul>
    </section>
  );
}

export default function Downloads() {
  const { t } = useTranslation();
  const downloads = useDownloads();
  if (!downloads.length) return <Empty message={t("downloads.empty")} />;
  return (
    <div className="flex max-w-4xl flex-col gap-8">
      <Section
        title={t("downloads.queue")}
        items={downloads.filter((d) => d.status !== "completed")}
      />
      <Section
        title={t("downloads.ready")}
        items={downloads
          .filter((d) => d.status === "completed")
          .sort((a, b) => a.meta.name.localeCompare(b.meta.name))
          .sort((a, b) => (a.meta.seriesName ?? "").localeCompare(b.meta.seriesName ?? ""))
          .sort((a, b) => (a.meta.season ?? 0) - (b.meta.season ?? 0) || (a.meta.episode ?? 0) - (b.meta.episode ?? 0))}
      />
    </div>
  );
}
