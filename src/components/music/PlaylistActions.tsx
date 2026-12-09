import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/useQuery";
import { deletePlaylist, renamePlaylist } from "@/lib/jellyfin/playlists";
import { DeletePlaylistDialog, NameDialog } from "./PlaylistDialogs";

/** Rename and delete, on a playlist's page. */
export function PlaylistActions({ id, name }: { id: string; name: string }) {
  const { t } = useTranslation();
  const { context } = useSession();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<"rename" | "delete" | null>(null);
  const close = () => setDialog(null);
  return (
    <div className="flex gap-2">
      <Button variant="outline" onClick={() => setDialog("rename")}>
        <Pencil />
        {t("playlists.rename")}
      </Button>
      <Button variant="outline" onClick={() => setDialog("delete")}>
        <Trash2 />
        {t("playlists.delete")}
      </Button>
      {dialog === "rename" && (
        <NameDialog
          title={t("playlists.rename")}
          initial={name}
          confirm={t("common.save")}
          onClose={close}
          onSubmit={async (next) => {
            await renamePlaylist(context, id, next);
            close();
          }}
        />
      )}
      {dialog === "delete" && (
        <DeletePlaylistDialog
          name={name}
          onClose={close}
          onConfirm={async () => {
            await deletePlaylist(context, id);
            navigate("/music?tab=playlists", { replace: true });
          }}
        />
      )}
    </div>
  );
}
