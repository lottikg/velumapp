import { useTranslation } from "react-i18next";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  /** Downloads that would be left behind; `null` while counting. */
  downloads: number | null;
  /** What happens to kept files, which differs for servers and users. */
  keptHint: string;
  confirmLabel: string;
  onConfirm: (deleteFiles: boolean) => void;
}

/** Confirms a removal, asking about downloaded files when there are any. */
export function RemoveAccountDialog(props: Props) {
  const { t } = useTranslation();
  const { downloads } = props;
  return (
    <AlertDialog open={props.open} onOpenChange={(open) => !open && props.onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{props.title}</AlertDialogTitle>
          <AlertDialogDescription>
            {props.description}
            {!!downloads && (
              <span className="mt-2 block text-foreground">
                {t("downloads.removeQuestion", { count: downloads })} {props.keptHint}
              </span>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-wrap">
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          {downloads ? (
            <>
              <AlertDialogAction variant="outline" onClick={() => props.onConfirm(false)}>
                {t("downloads.keepFiles")}
              </AlertDialogAction>
              <AlertDialogAction variant="destructive" onClick={() => props.onConfirm(true)}>
                {t("downloads.deleteFiles")}
              </AlertDialogAction>
            </>
          ) : (
            // Disabled until counted, so files are never left without asking.
            <AlertDialogAction disabled={downloads === null} onClick={() => props.onConfirm(false)}>
              {props.confirmLabel}
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
