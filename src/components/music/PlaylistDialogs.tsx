import { ListMusic, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { ErrorAlert } from "@/components/ErrorAlert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useQuery, useSession } from "@/hooks/useQuery";
import { fetchPlaylists } from "@/lib/jellyfin/items";
import { addToPlaylist, createPlaylist, type Added } from "@/lib/jellyfin/playlists";
import { toAppError, type AppError } from "@/lib/utils/errors";
import { Loading } from "@/components/media/States";

/** Runs a change on the server, keeping the dialog open with the error if it fails. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(toAppError(e));
      setBusy(false);
    }
  };
  return { busy, error, run };
}

/** Asks for a playlist's name: to create one or to rename it. */
export function NameDialog({
  title,
  initial = "",
  confirm,
  onSubmit,
  onClose,
}: {
  title: string;
  initial?: string;
  confirm: string;
  onSubmit: (name: string) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial);
  const { busy, error, run } = useAction();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim()) void run(() => onSubmit(name));
  };
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-md" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <Input
            autoFocus
            value={name}
            maxLength={200}
            aria-label={t("playlists.name")}
            placeholder={t("playlists.name")}
            onChange={(event) => setName(event.target.value)}
          />
          {error && <ErrorAlert error={error} />}
          <Button type="submit" disabled={busy || !name.trim()}>
            {confirm}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Chooses a playlist for some tracks, or creates a new one with them. */
export function AddToPlaylistDialog({
  trackIds,
  onDone,
  onClose,
}: {
  trackIds: string[];
  onDone: (name: string, result: Added) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { context } = useSession();
  const query = useQuery("playlists|all", (c) => fetchPlaylists(c, 0, 200));
  const [creating, setCreating] = useState(false);
  const { busy, error, run } = useAction();

  const addTo = (id: string, name: string) =>
    run(async () => {
      onDone(name, await addToPlaylist(context, id, trackIds));
    });

  if (creating) {
    return (
      <NameDialog
        title={t("playlists.new")}
        confirm={t("playlists.create")}
        onClose={() => setCreating(false)}
        onSubmit={async (name) => {
          await createPlaylist(context, name, trackIds);
          onDone(name.trim(), { added: trackIds.length, skipped: 0 });
        }}
      />
    );
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-md" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{t("playlists.addTo")}</DialogTitle>
        </DialogHeader>
        <Button variant="outline" onClick={() => setCreating(true)} disabled={busy}>
          <Plus />
          {t("playlists.new")}
        </Button>
        {error && <ErrorAlert error={error} />}
        {query.error && !query.data && <ErrorAlert error={query.error} onRetry={query.retry} />}
        {query.loading && <Loading />}
        <ul className="flex max-h-[45vh] flex-col overflow-y-auto">
          {query.data?.items.map((playlist) => (
            <li key={playlist.Id}>
              <button
                type="button"
                disabled={busy}
                onClick={() => playlist.Id && void addTo(playlist.Id, playlist.Name ?? "")}
                className="flex w-full items-center gap-3 rounded px-2 py-2 text-left text-sm hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
              >
                <ListMusic className="size-4 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1 truncate">{playlist.Name}</span>
              </button>
            </li>
          ))}
        </ul>
        {query.data?.items.length === 0 && (
          <p className="text-sm text-muted-foreground">{t("playlists.none")}</p>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function DeletePlaylistDialog({
  name,
  onConfirm,
  onClose,
}: {
  name: string;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { busy, error, run } = useAction();
  return (
    <AlertDialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("playlists.deleteTitle", { name })}</AlertDialogTitle>
          <AlertDialogDescription>{t("playlists.deleteBody")}</AlertDialogDescription>
        </AlertDialogHeader>
        {error && <ErrorAlert error={error} />}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            disabled={busy}
            onClick={(event) => {
              // Stays open until the server answers.
              event.preventDefault();
              void run(onConfirm);
            }}
          >
            {t("playlists.delete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
