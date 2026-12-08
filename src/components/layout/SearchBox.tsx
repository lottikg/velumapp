import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useNavigationType, useSearchParams } from "react-router";
import { Input } from "@/components/ui/input";

/** Global search. Typing opens the results page; Esc or Ctrl+K manage focus. */
export function SearchBox() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname, key } = useLocation();
  const navigationType = useNavigationType();
  const [params] = useSearchParams();
  const input = useRef<HTMLInputElement>(null);
  const searching = pathname === "/search";
  const query = searching ? (params.get("q") ?? "") : "";
  const [value, setValue] = useState(query);

  // The field owns its text: the URL updates asynchronously, and feeding it back
  // would move the cursor. It is only read when the user leaves or goes back.
  useEffect(() => {
    if (!searching || navigationType === "POP") setValue(query);
  }, [key]);

  useEffect(() => {
    const focus = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", focus);
    return () => window.removeEventListener("keydown", focus);
  }, []);

  return (
    <div className="relative w-full max-w-md">
      <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={input}
        type="search"
        value={value}
        placeholder={t("search.placeholder")}
        aria-label={t("search.placeholder")}
        className="pl-8"
        onChange={(event) => {
          setValue(event.target.value);
          // One history entry for the whole search, so "back" leaves it.
          navigate(`/search?q=${encodeURIComponent(event.target.value)}`, { replace: searching });
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") event.currentTarget.blur();
        }}
      />
    </div>
  );
}
