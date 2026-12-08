import { Check, ChevronsUpDown, Plus, Server as ServerIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuthStore } from "@/lib/store/authStore";
import { selectActiveServer, useServerStore } from "@/lib/store/serverStore";
import { toAppError } from "@/lib/utils/errors";

export function ServerSwitcher({ collapsed = false }: { collapsed?: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const servers = useServerStore((s) => s.servers);
  const active = useServerStore(selectActiveServer);

  const select = (id: string) =>
    useAuthStore
      .getState()
      .switchServer(id)
      .catch((e) => useAuthStore.setState({ status: "error", error: toAppError(e) }));

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="lg"
          className="w-full justify-start gap-3"
          aria-label={t("server.switch")}
          title={active?.name}
        >
          <ServerIcon />
          {!collapsed && (
            <>
              <span className="truncate">{active?.name}</span>
              <ChevronsUpDown className="ml-auto text-muted-foreground" />
            </>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-56">
        {servers.map((server) => (
          <DropdownMenuItem key={server.id} onSelect={() => void select(server.id)}>
            <span className="truncate">{server.name}</span>
            {server.id === active?.id && <Check className="ml-auto" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate("/servers/new")}>
          <Plus />
          {t("server.add")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
