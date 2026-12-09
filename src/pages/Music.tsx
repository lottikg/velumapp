import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { LibraryView } from "@/components/media/LibraryView";
import { PagedMedia } from "@/components/media/PagedMedia";
import { Button } from "@/components/ui/button";
import { usePagedQuery } from "@/hooks/useQuery";
import { fetchArtists, fetchPlaylists } from "@/lib/jellyfin/items";

function Artists() {
  const query = usePagedQuery("artists", (context, start, limit) =>
    fetchArtists(context, start, limit),
  );
  return <PagedMedia query={query} />;
}

function Playlists() {
  const query = usePagedQuery("playlists", (context, start, limit) =>
    fetchPlaylists(context, start, limit),
  );
  return <PagedMedia query={query} />;
}

const TABS = ["albums", "artists", "playlists"] as const;

export default function Music() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((name) => name === params.get("tab")) ?? "albums";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2">
        {TABS.map((name) => (
          <Button
            key={name}
            size="sm"
            variant={tab === name ? "default" : "outline"}
            aria-pressed={tab === name}
            onClick={() => setParams(name === "albums" ? {} : { tab: name }, { replace: true })}
          >
            {t(`music.${name}`)}
          </Button>
        ))}
      </div>
      {tab === "albums" && <LibraryView kind="MusicAlbum" />}
      {tab === "artists" && <Artists />}
      {tab === "playlists" && <Playlists />}
    </div>
  );
}
