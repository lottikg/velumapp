import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { LibraryView } from "@/components/media/LibraryView";
import { PagedMedia } from "@/components/media/PagedMedia";
import { Button } from "@/components/ui/button";
import { usePagedQuery } from "@/hooks/useQuery";
import { fetchArtists } from "@/lib/jellyfin/items";

function Artists() {
  const query = usePagedQuery("artists", (context, start, limit) =>
    fetchArtists(context, start, limit),
  );
  return <PagedMedia query={query} />;
}

export default function Music() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "artists" ? "artists" : "albums";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2">
        {(["albums", "artists"] as const).map((name) => (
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
      {tab === "albums" ? <LibraryView kind="MusicAlbum" /> : <Artists />}
    </div>
  );
}
