import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { useUiStore } from "@/lib/store/uiStore";
import { detectLanguage } from "./languages";
import en from "./locales/en.json";
import ptBR from "./locales/pt-BR.json";

const resolve = () => useUiStore.getState().language ?? detectLanguage(navigator.language);

i18n.on("languageChanged", (language) => {
  document.documentElement.lang = language;
});

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, "pt-BR": { translation: ptBR } },
  lng: resolve(),
  fallbackLng: "en",
  interpolation: { escapeValue: false }, // React already escapes.
});

useUiStore.subscribe(() => {
  if (i18n.language !== resolve()) void i18n.changeLanguage(resolve());
});

export default i18n;
