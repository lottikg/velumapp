import { useTranslation } from "react-i18next";
import { DownloadItem } from "@/components/download/DownloadItem";
import { useMusicActions } from "@/components/music/useMusicActions";
import { Empty } from "@/components/media/States";
import { useDownloads } from "@/hooks/useDownloads";
import { useSyncProgress } from "@/hooks/useSyncProgress";
import { compareDownloads, compareSongs } from "@/lib/downloads/format";
import type { Download } from "@/lib/downloads/types";
import { localTrack } from "@/lib/music/download";

function Section({
  title,
  items,
  onPlay,
}: {
  title: string;
  items: Download[];
  onPlay?: (index: number) => void;
}) {
  if (!items.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      <ul className="flex flex-col gap-2">
        {items.map((download, index) => (
          <DownloadItem
            key={download.id}
            download={download}
            onPlay={onPlay && (() => onPlay(index))}
          />
        ))}
      </ul>
    </section>
  );
}

export default function Downloads() {
  const { t } = useTranslation();
  const downloads = useDownloads();
  const music = useMusicActions();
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
      <Section
        title={t("music.offlineTitle")}
        items={songs}
        onPlay={(index) => music.playFrom(songs.map(localTrack), index)}
      />
      {music.dialog}
    </div>
  );
}
