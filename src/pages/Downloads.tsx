import { useTranslation } from "react-i18next";
import { DownloadItem } from "@/components/download/DownloadItem";
import { SongAlbums } from "@/components/download/SongAlbums";
import { Empty } from "@/components/media/States";
import { useDownloads } from "@/hooks/useDownloads";
import { useSyncProgress } from "@/hooks/useSyncProgress";
import { compareDownloads, compareSongs } from "@/lib/downloads/format";
import type { Download } from "@/lib/downloads/types";
import { groupAlbums } from "@/lib/downloads/albums";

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
  // Does nothing without a session.
  useSyncProgress();
  const songs = downloads
    .filter((d) => d.status === "completed" && d.music)
    .sort(compareSongs);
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
          .filter((d) => d.status === "completed" && !d.music)
          .sort((a, b) => compareDownloads(a.meta, b.meta))}
      />
      <SongAlbums albums={groupAlbums(songs)} />
    </div>
  );
}
