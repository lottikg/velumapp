import { LoaderCircle, Play, Shuffle } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/useQuery";
import { fetchArtistTracks } from "@/lib/jellyfin/items";
import { queueTrack } from "@/lib/store/musicStore";
import { toAppError, type AppError } from "@/lib/utils/errors";
import { useMusicActions } from "./useMusicActions";

/** Plays everything by an artist; the tracks are only fetched when asked. */
export function ArtistPlay({ artistId }: { artistId: string }) {
  const { t } = useTranslation();
  const { context } = useSession();
  const music = useMusicActions();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);

  const run = async (shuffle: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const tracks = (await fetchArtistTracks(context, artistId)).map(queueTrack);
      if (shuffle) music.shuffleAll(tracks);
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
        <Button size="lg" disabled={busy} onClick={() => void run(false)}>
          {busy ? <LoaderCircle className="animate-spin" /> : <Play />}
          {t("detail.play")}
        </Button>
        <Button size="lg" variant="outline" disabled={busy} onClick={() => void run(true)}>
          <Shuffle />
          {t("music.shuffle")}
        </Button>
      </div>
      {error && <ErrorAlert error={error} />}
      {music.dialog}
    </div>
  );
}
