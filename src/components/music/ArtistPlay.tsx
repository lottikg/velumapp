import { Download, ListMusic, LoaderCircle, Play, Shuffle } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/useQuery";
import { fetchArtistTracks } from "@/lib/jellyfin/items";
import { queueTrack } from "@/lib/store/musicStore";
import { toAppError, type AppError } from "@/lib/utils/errors";
import { useMusicActions } from "./useMusicActions";
import { usePlaylistPicker } from "./usePlaylistPicker";
import { useTrackDownload } from "./useTrackDownload";

/** Plays everything by an artist; the tracks are only fetched when asked. */
export function ArtistPlay({ artistId }: { artistId: string }) {
  const { t } = useTranslation();
  const { context } = useSession();
  const music = useMusicActions();
  const picker = usePlaylistPicker();
  const download = useTrackDownload();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);

  const run = async (mode: "play" | "shuffle" | "playlist" | "download") => {
    setBusy(true);
    setError(null);
    try {
      const items = await fetchArtistTracks(context, artistId);
      if (mode === "download") {
        download.request(items);
        return;
      }
      if (mode === "playlist") {
        picker.open(items.flatMap((track) => (track.Id ? [track.Id] : [])));
        return;
      }
      const tracks = items.map(queueTrack);
      if (mode === "shuffle") music.shuffleAll(tracks);
      else music.playAll(tracks);
    } catch (e) {
      setError(toAppError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Button size="lg" disabled={busy} onClick={() => void run("play")}>
          {busy ? <LoaderCircle className="animate-spin" /> : <Play />}
          {t("detail.play")}
        </Button>
        <Button size="lg" variant="outline" disabled={busy} onClick={() => void run("shuffle")}>
          <Shuffle />
          {t("music.shuffle")}
        </Button>
        <Button size="lg" variant="outline" disabled={busy} onClick={() => void run("playlist")}>
          <ListMusic />
          {t("playlists.addTo")}
        </Button>
        <Button size="lg" variant="outline" disabled={busy} onClick={() => void run("download")}>
          <Download />
          {t("detail.download")}
        </Button>
      </div>
      {error && <ErrorAlert error={error} />}
      {music.dialog}
      {picker.dialog}
      {download.dialog}
    </div>
  );
}
