import { LogOut, UserRound, UserRoundPlus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { CastMenu } from "@/components/cast/CastMenu";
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
import { NAVIGATION } from "./navigation";
import { SearchBox } from "./SearchBox";

export function Header() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const server = useServerStore(selectActiveServer);
  const user = useAuthStore((s) => s.user);
  const section = NAVIGATION.find((item) => item.to === pathname);

  const run = (action: Promise<void>) =>
    action.catch((e) => useAuthStore.setState({ status: "error", error: toAppError(e) }));

  return (
    <header className="flex h-14 shrink-0 items-center gap-4 border-b px-6">
      <h1 className="w-40 truncate text-base font-semibold">{section && t(section.label)}</h1>
      <SearchBox />
      <div className="ml-auto">
        <CastMenu />
      </div>
      {server && user && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="lg">
              <UserRound />
              {user.name}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-52">
            {server.users
              .filter((u) => u.id !== user.id)
              .map((other) => (
                <DropdownMenuItem
                  key={other.id}
                  onSelect={() => void run(useAuthStore.getState().switchUser(server.id, other.id))}
                >
                  <UserRound />
                  {other.name}
                </DropdownMenuItem>
              ))}
            <DropdownMenuItem onSelect={() => navigate("/login")}>
              <UserRoundPlus />
              {t("auth.addUser")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => void run(useAuthStore.getState().logout(server.id, user.id))}
            >
              <LogOut />
              {t("auth.signOut")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </header>
  );
}
