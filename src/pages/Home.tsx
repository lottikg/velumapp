import { useTranslation } from "react-i18next";
import { MediaRow } from "@/components/media/MediaGrid";
import { Empty, QueryState } from "@/components/media/States";
import { useQuery } from "@/hooks/useQuery";
import { fetchLatest, fetchResume } from "@/lib/jellyfin/items";
import { useAuthStore } from "@/lib/store/authStore";

export default function Home() {
  const { t } = useTranslation();
  const name = useAuthStore((s) => s.user?.name);
  const resume = useQuery("home|resume", fetchResume);
  const latest = useQuery("home|latest", fetchLatest);
  const empty = resume.data?.length === 0 && latest.data?.length === 0;

  return (
    <div className="flex flex-col gap-8">
      <h2 className="text-2xl font-semibold">{t("home.greeting", { name })}</h2>
      <QueryState query={resume}>
        {(items) => <MediaRow title={t("home.continueWatching")} items={items} />}
      </QueryState>
      <QueryState query={latest}>
        {(items) => <MediaRow title={t("home.recentlyAdded")} items={items} />}
      </QueryState>
      {empty && <Empty message={t("home.empty")} />}
    </div>
  );
}
