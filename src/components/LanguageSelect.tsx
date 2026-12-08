import { Check, Languages } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LANGUAGES } from "@/lib/i18n/languages";
import { useUiStore } from "@/lib/store/uiStore";

export function LanguageSelect() {
  const { t, i18n } = useTranslation();
  const setLanguage = useUiStore((s) => s.setLanguage);
  const current = LANGUAGES.find((l) => l.code === i18n.language);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" aria-label={t("common.language")}>
          <Languages />
          {current?.label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {LANGUAGES.map((language) => (
          <DropdownMenuItem key={language.code} onSelect={() => setLanguage(language.code)}>
            {language.label}
            {language.code === current?.code && <Check className="ml-auto" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
