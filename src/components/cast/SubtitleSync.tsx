import { Minus, Plus, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { isLoaded, stepOffset } from "@/lib/cast/subtitleSync";
import { useUiStore, type CastKind } from "@/lib/store/uiStore";

/** Waits for the clicking to stop when applying means loading the video again. */
const APPLY_AFTER_MS = 1200;

/**
 * `loaded` are the time shifts the device already has: moving among them takes effect at once,
 * past them the video loads again.
 */
export function SubtitleSync({
  kind,
  loaded,
  onApply,
}: {
  kind: CastKind;
  loaded: number[];
  onApply: (offset: number) => void;
}) {
  const { t, i18n } = useTranslation();
  const saved = useUiStore((s) => s.castSubtitleOffset[kind]);
  const [value, setValue] = useState(saved);

  useEffect(() => {
    if (value === saved) return;
    const timer = setTimeout(
      () => {
        useUiStore.getState().setCastSubtitleOffset(kind, value);
        onApply(value);
      },
      isLoaded(loaded, value) ? 0 : APPLY_AFTER_MS,
    );
    return () => clearTimeout(timer);
  }, [value]);

  const shown = value.toLocaleString(i18n.language, {
    minimumFractionDigits: 1,
    signDisplay: "exceptZero",
  });

  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">{t("cast.sync")}</span>
      <Button variant="ghost" size="icon" aria-label={t("cast.earlier")} title={t("cast.earlier")} onClick={() => setValue((v) => stepOffset(v, -1))}>
        <Minus />
      </Button>
      <output className="w-14 text-center tabular-nums">{shown} s</output>
      <Button variant="ghost" size="icon" aria-label={t("cast.later")} title={t("cast.later")} onClick={() => setValue((v) => stepOffset(v, 1))}>
        <Plus />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t("cast.resetSync")}
        title={t("cast.resetSync")}
        disabled={value === 0}
        onClick={() => setValue(0)}
      >
        <RotateCcw />
      </Button>
    </div>
  );
}
