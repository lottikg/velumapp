import { Minus, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import type { CastKind } from "@/lib/store/uiStore";
import { MAX_SUBTITLE_OFFSET, useUiStore } from "@/lib/store/uiStore";

const STEP = 0.5;
/** Waits for the clicking to stop, as applying reloads the video. */
const APPLY_AFTER_MS = 1200;

export function SubtitleSync({ kind, onApply }: { kind: CastKind; onApply: () => void }) {
  const { t, i18n } = useTranslation();
  const saved = useUiStore((s) => s.castSubtitleOffset[kind]);
  const [value, setValue] = useState(saved);

  useEffect(() => {
    if (value === saved) return;
    const timer = setTimeout(() => {
      useUiStore.getState().setCastSubtitleOffset(kind, value);
      onApply();
    }, APPLY_AFTER_MS);
    return () => clearTimeout(timer);
  }, [value]);

  const step = (by: number) =>
    setValue((v) => Math.min(MAX_SUBTITLE_OFFSET, Math.max(-MAX_SUBTITLE_OFFSET, v + by)));
  const shown = value.toLocaleString(i18n.language, {
    minimumFractionDigits: 1,
    signDisplay: "exceptZero",
  });

  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">{t("cast.sync")}</span>
      <Button variant="ghost" size="icon" aria-label={t("cast.earlier")} title={t("cast.earlier")} onClick={() => step(-STEP)}>
        <Minus />
      </Button>
      <output className="w-14 text-center tabular-nums">{shown} s</output>
      <Button variant="ghost" size="icon" aria-label={t("cast.later")} title={t("cast.later")} onClick={() => step(STEP)}>
        <Plus />
      </Button>
    </div>
  );
}
