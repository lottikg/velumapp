import { describe, expect, it } from "vitest";
import { ERROR_KINDS } from "@/lib/utils/errors";
import { detectLanguage } from "./languages";
import en from "./locales/en.json";
import ptBR from "./locales/pt-BR.json";

const flatten = (value: object, prefix = ""): [string, string][] =>
  Object.entries(value).flatMap(([key, v]) =>
    typeof v === "string" ? [[prefix + key, v]] : flatten(v, `${prefix}${key}.`),
  );

const placeholders = (text: string) => (text.match(/{{\w+}}/g) ?? []).sort();

describe("translations", () => {
  it("have the same keys and placeholders in every language", () => {
    const shape = (locale: object) =>
      flatten(locale).map(([key, text]) => [key, placeholders(text)]);
    expect(shape(ptBR)).toEqual(shape(en));
  });

  it("cover every error kind", () => {
    expect(Object.keys(en.errors).sort()).toEqual([...ERROR_KINDS].sort());
  });

  it("pick Portuguese for any Portuguese locale", () => {
    expect(detectLanguage("pt-PT")).toBe("pt-BR");
    expect(detectLanguage("fr-FR")).toBe("en");
  });
});
