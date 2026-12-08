import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Navigate, useNavigate, useParams } from "react-router";
import { MediaDetail } from "@/components/media/MediaDetail";
import { QueryState } from "@/components/media/States";
import { Button } from "@/components/ui/button";
import { useQuery } from "@/hooks/useQuery";
import { fetchItem } from "@/lib/jellyfin/items";

export default function Item() {
  const { id = "" } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const query = useQuery(`item|${id}`, (context) => fetchItem(context, id));

  return (
    <div className="flex flex-col gap-3">
      <Button variant="ghost" className="self-start" onClick={() => navigate(-1)}>
        <ArrowLeft />
        {t("common.back")}
      </Button>
      <QueryState query={query}>
        {(item) =>
          // A season is shown as its series with that season selected.
          item.Type === "Season" && item.SeriesId ? (
            <Navigate to={`/item/${item.SeriesId}?season=${item.Id}`} replace />
          ) : (
            <MediaDetail item={item} />
          )
        }
      </QueryState>
    </div>
  );
}
