import { useQuery } from "@tanstack/react-query";
import { isNewVersionLive } from "../lib/new-version.ts";
import styles from "./UpdateNotice.module.css";

const CHECK_EVERY_MS = 5 * 60 * 1000;

// Says that a newer version of the app was deployed. The page downloads its code once, so an app
// that stays open keeps running the old code against the new server.
function UpdateNotice() {
  const { data: isNew } = useQuery({
    queryKey: ["new-version"],
    queryFn: isNewVersionLive,
    // The development server replaces code by itself, and its page has no built file to compare.
    enabled: import.meta.env.PROD,
    // On opening, on coming back to the app (React Query's default), and also while it stays on screen.
    refetchInterval: CHECK_EVERY_MS,
    // A failed check is not a problem for the user, and the next one comes anyway.
    retry: false,
  });

  return (
    // Always on the page, so a screen reader announces the notice when it appears.
    <div role="status" className={styles.place}>
      {isNew && (
        <div className={styles.notice}>
          <span>A new version is ready.</span>
          {/* A button and not an automatic reload, which could lose a question or an unsaved plan. */}
          <button type="button" className={styles.reload} onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      )}
    </div>
  );
}

export default UpdateNotice;
