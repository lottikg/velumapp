import { Check, Download as DownloadIcon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { useDownloads } from "@/hooks/useDownloads";
import { DownloadDialog } from "./DownloadDialog";

/** Offers what is still missing; links to the list once everything is there. */
export function DownloadButton({
  itemIds,
  title,
  label,
  size = "lg",
}: {
  itemIds: string[];
  title: string;
  label?: string;
  size?: "sm" | "lg";
}) {
  const { t } = useTranslation();
  const downloads = useDownloads();
  const [pending, setPending] = useState<string[] | null>(null);
  const missing = itemIds.filter((id) => !downloads.some((d) => d.itemId === id));

  if (missing.length === 0 && itemIds.length > 0) {
    const finished = itemIds.every((id) =>
      downloads.some((d) => d.itemId === id && d.status === "completed"),
    );
    return (
      <Button asChild size={size} variant="outline">
        <Link to="/downloads">
          {finished ? <Check /> : <DownloadIcon />}
          {t(finished ? "downloads.downloaded" : "downloads.inQueue")}
        </Link>
      </Button>
    );
  }

  return (
    <>
      <Button
        size={size}
        variant="outline"
        disabled={!itemIds.length}
        onClick={() => setPending(missing)}
      >
        <DownloadIcon />
        {label ?? t("detail.download")}
      </Button>
      {pending && (
        <DownloadDialog itemIds={pending} title={title} onClose={() => setPending(null)} />
      )}
    </>
  );
}
