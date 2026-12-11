import { Download as DownloadIcon, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSession } from "@/hooks/useQuery";
import { startDownload } from "@/lib/downloads/commands";
import { formatBytes } from "@/lib/downloads/format";
import {
  byIndex,
  byLanguage,
  estimateSize,
  planDownload,
  toRequest,
  type Plan,
} from "@/lib/downloads/plan";
import { toAppError, type AppError } from "@/lib/utils/errors";

interface Props {
  /** One movie or episode, or all the episodes of a season. */
  itemIds: string[];
  title: string;
  onClose: () => void;
}

/** Shows, before downloading, what will be saved and with which audio. */
export function DownloadDialog({ itemIds, title, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const { context, serverId } = useSession();
  const season = itemIds.length > 1;
  // A track number for one item, a language for a season.
  const [audio, setAudio] = useState<string>();
  // What the converted version is made for: this app's player or the Chromecast.
  const [target, setTarget] = useState<"computer" | "tv">("computer");
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [done, setDone] = useState(0);
  const [error, setError] = useState<AppError | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setPlans(null);
    setError(null);
    setDone(0);
    const choose = season
      ? byLanguage(audio)
      : byIndex(audio === undefined ? undefined : Number(audio));
    void (async () => {
      try {
        const next: Plan[] = [];
        // One at a time, to be gentle with the server.
        for (const id of itemIds) {
          next.push(await planDownload(context, id, choose, target === "tv"));
          if (cancelled) return;
          setDone(next.length);
        }
        setPlans(next);
      } catch (e) {
        if (!cancelled) setError(toAppError(e));
      }
    })();
    return () => {
      cancelled = true;
    };
    // The ids do not change while the dialog is open.
  }, [audio, target, attempt]);

  // Options stay visible while a new choice is being checked.
  const [first, setFirst] = useState<Plan | null>(null);
  useEffect(() => {
    if (plans) setFirst(plans[0]);
  }, [plans]);
  const streams = (first?.playback.source.MediaStreams ?? []).filter((s) => s.Type === "Audio");
  const options = streams.flatMap((s) => {
    const value = season ? s.Language : s.Index != null ? String(s.Index) : null;
    return value ? [{ value, label: s.DisplayTitle ?? value }] : [];
  });
  const unique = options.filter((o, i) => options.findIndex((x) => x.value === o.value) === i);
  const current = first?.playback.audioIndex;
  const selected =
    audio ??
    (season
      ? (streams.find((s) => s.Index === current)?.Language ?? undefined)
      : current != null
        ? String(current)
        : undefined);

  const originals = plans?.filter((p) => p.kind === "original") ?? [];
  const converted = (plans?.length ?? 0) - originals.length;
  const size = originals.reduce((sum, p) => sum + (p.playback.source.Size ?? 0), 0);
  const estimates = (plans ?? []).filter((p) => p.kind === "converted").map(estimateSize);
  // Only when the server said it for every one of them.
  const estimate = estimates.every((e) => e !== null)
    ? estimates.reduce((sum: number, e) => sum + (e ?? 0), 0)
    : 0;

  const confirm = async () => {
    if (!plans) return;
    setSaving(true);
    setError(null);
    try {
      for (const plan of plans) {
        await startDownload(serverId, context.userId, await toRequest(context, plan));
      }
      onClose();
    } catch (e) {
      setError(toAppError(e));
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("downloads.dialogTitle")}</DialogTitle>
          <DialogDescription>{title}</DialogDescription>
        </DialogHeader>

        {unique.length > 1 && (
          <div className="flex flex-col gap-2">
            <Label htmlFor="download-audio">{t("player.audio")}</Label>
            <Select value={selected} onValueChange={setAudio}>
              <SelectTrigger id="download-audio" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {unique.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <Label htmlFor="download-target">{t("downloads.target")}</Label>
          <Select value={target} onValueChange={(v) => setTarget(v as "computer" | "tv")}>
            <SelectTrigger id="download-target" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="computer">{t("downloads.targetComputer")}</SelectItem>
              <SelectItem value="tv">{t("downloads.targetTv")}</SelectItem>
            </SelectContent>
          </Select>
          {target === "tv" && (
            <p className="text-xs text-muted-foreground">{t("downloads.targetTvHint")}</p>
          )}
        </div>

        {error ? (
          <ErrorAlert error={error} onRetry={() => setAttempt((n) => n + 1)} />
        ) : plans ? (
          <ul className="flex flex-col gap-2 text-sm" data-testid="download-summary">
            {originals.length > 0 && (
              <li>
                <strong>{t("downloads.original", { count: originals.length })}</strong>
                {size > 0 && ` · ${formatBytes(size, i18n.language)}`}
                <p className="text-muted-foreground">{t("downloads.originalHint")}</p>
              </li>
            )}
            {converted > 0 && (
              <li>
                <strong>{t("downloads.converted", { count: converted })}</strong>
                <p className="text-muted-foreground">{t("downloads.convertedHint")}</p>
                {estimate > 0 && (
                  <p className="text-muted-foreground">
                    {t("downloads.estimate", { size: formatBytes(estimate, i18n.language) })}
                  </p>
                )}
              </li>
            )}
          </ul>
        ) : (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" />
            {t("downloads.checking")}
            {season && ` ${done}/${itemIds.length}`}
          </p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button disabled={!plans || saving} onClick={() => void confirm()}>
            <DownloadIcon />
            {t("detail.download")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
