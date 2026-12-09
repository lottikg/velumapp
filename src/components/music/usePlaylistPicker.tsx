import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AddToPlaylistDialog } from "./PlaylistDialogs";

const NOTICE_MS = 3000;

/** "Add to playlist" for any list of tracks; render `dialog` once. */
export function usePlaylistPicker() {
  const { t } = useTranslation();
  const [ids, setIds] = useState<string[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  return {
    open: (trackIds: string[]) => trackIds.length > 0 && setIds(trackIds),
    dialog: (
      <>
        {ids && (
          <AddToPlaylistDialog
            trackIds={ids}
            onClose={() => setIds(null)}
            onDone={(name, { added, skipped }) => {
              setNotice(
                added === 0
                  ? t("playlists.allThere", { count: skipped, name })
                  : [
                      t("playlists.added", { count: added, name }),
                      skipped > 0 && t("playlists.skipped", { count: skipped }),
                    ]
                      .filter(Boolean)
                      .join(" "),
              );
              setIds(null);
            }}
          />
        )}
        {notice && (
          <div
            role="status"
            className="fixed right-4 bottom-24 z-50 flex items-center gap-2 rounded-lg border bg-card px-4 py-3 text-sm shadow-lg"
          >
            <Check className="size-4 text-primary-hover" aria-hidden />
            {notice}
          </div>
        )}
      </>
    ),
  };
}
