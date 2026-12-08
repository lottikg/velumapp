import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/lib/store/authStore";
import { selectActiveServer, useServerStore } from "@/lib/store/serverStore";

/** Library sections arrive in phase 2. */
export default function Home() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const server = useServerStore(selectActiveServer);
  return (
    <section>
      <h2 className="text-2xl font-semibold">{t("home.greeting", { name: user?.name })}</h2>
      <p className="mt-1 text-muted-foreground">
        {t("home.connected", { server: server?.name })}
      </p>
    </section>
  );
}
