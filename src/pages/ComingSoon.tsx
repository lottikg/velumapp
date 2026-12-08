import { useTranslation } from "react-i18next";

export default function ComingSoon() {
  const { t } = useTranslation();
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1 text-center">
      <p className="text-lg font-medium">{t("comingSoon.title")}</p>
      <p className="text-muted-foreground">{t("comingSoon.description")}</p>
    </div>
  );
}
