export const LANGUAGES = [
  { code: "pt-BR", label: "Português (Brasil)" },
  { code: "en", label: "English" },
] as const;

export type Language = (typeof LANGUAGES)[number]["code"];

export const detectLanguage = (preferred: string): Language =>
  preferred.toLowerCase().startsWith("pt") ? "pt-BR" : "en";
