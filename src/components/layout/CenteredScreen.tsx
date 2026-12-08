import type { ReactNode } from "react";
import { LanguageSelect } from "@/components/LanguageSelect";
import { PageTransition } from "./PageTransition";

/** Full-window layout for the screens shown outside a session. */
export function CenteredScreen({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="flex justify-end p-3">
        <LanguageSelect />
      </div>
      <PageTransition className="m-auto flex w-full max-w-md flex-col gap-6 px-6 pb-12">
        {children}
      </PageTransition>
    </div>
  );
}
