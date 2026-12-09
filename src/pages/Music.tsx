import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router";
import { NameDialog } from "@/components/music/PlaylistDialogs";
import { LibraryView } from "@/components/media/LibraryView";
import { PagedMedia } from "@/components/media/PagedMedia";
import { Button } from "@/components/ui/button";
import { usePagedQuery, useSession } from "@/hooks/useQuery";
import { createPlaylist } from "@/lib/jellyfin/playlists";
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
  const { t } = useTranslation();
  const { context } = useSession();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <Button className="self-start" variant="outline" onClick={() => setCreating(true)}>
        <Plus />
        {t("playlists.new")}
      </Button>
      <PagedMedia query={query} />
      {creating && (
        <NameDialog
          title={t("playlists.new")}
          confirm={t("playlists.create")}
          onClose={() => setCreating(false)}
          onSubmit={async (name) => {
            const id = await createPlaylist(context, name);
            if (id) navigate(`/item/${id}`);
            else setCreating(false);
          }}
        />
      )}
    </div>
  );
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
