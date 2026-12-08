import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useUiStore } from "@/lib/store/uiStore";
import {
  DEFAULT_SUBTITLE_STYLE,
  resolveStyle,
  SUBTITLE_OPTIONS,
  textCss,
  type SubtitleStyle,
} from "@/lib/utils/subtitleStyle";

const KEYS = Object.keys(SUBTITLE_OPTIONS) as (keyof SubtitleStyle)[];

/** Subtitle appearance with a live preview; used in settings and the player. */
export function SubtitleStyleForm() {
  const { t } = useTranslation();
  const style = resolveStyle(useUiStore((s) => s.subtitleStyle));
  const setStyle = useUiStore((s) => s.setSubtitleStyle);

  return (
    <div className="flex flex-col gap-3">
      {/* A light-to-dark backdrop shows how legible each choice is. */}
      <div className="flex h-28 items-center justify-center rounded-lg bg-gradient-to-r from-slate-300 via-slate-600 to-black">
        <span
          className="rounded px-2 text-center leading-snug font-medium"
          style={textCss(style, "0.3rem")}
        >
          {t("subtitleStyle.preview")}
        </span>
      </div>
      {KEYS.map((key) => (
        <div key={key} className="flex items-center justify-between gap-3">
          <span id={`subtitle-${key}`} className="text-sm">
            {t(`subtitleStyle.${key}`)}
          </span>
          <div role="group" aria-labelledby={`subtitle-${key}`} className="flex flex-wrap justify-end gap-1">
            {SUBTITLE_OPTIONS[key].map((value) => (
              <Button
                key={value}
                type="button"
                size="sm"
                variant={style[key] === value ? "default" : "outline"}
                aria-pressed={style[key] === value}
                onClick={() => setStyle({ ...style, [key]: value })}
              >
                {t(`subtitleStyle.values.${value}`)}
              </Button>
            ))}
          </div>
        </div>
      ))}
      <Button
        type="button"
        variant="ghost"
        className="self-end"
        onClick={() => setStyle(DEFAULT_SUBTITLE_STYLE)}
      >
        {t("subtitleStyle.reset")}
      </Button>
    </div>
  );
}
