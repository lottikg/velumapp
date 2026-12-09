import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { MusicBar } from "@/components/music/MusicBar";
import { Button } from "@/components/ui/button";
import Downloads from "./Downloads";

/** The downloads, reachable when the server is not. */
export default function Offline() {
  const { t } = useTranslation();
  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-6">
        <header className="flex items-center gap-3">
          <Button asChild variant="ghost">
            <Link to="/">
              <ArrowLeft />
              {t("common.back")}
            </Link>
          </Button>
          <h1 className="text-xl font-semibold">{t("nav.downloads")}</h1>
        </header>
        <Downloads />
      </div>
      <MusicBar />
    </div>
  );
}
