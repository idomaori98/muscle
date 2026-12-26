import { useQuery } from "@tanstack/react-query";
import { fetchProfile } from "../api.ts";
import { profileKey } from "../lib/profile.ts";
import ProfileForm from "./ProfileForm.tsx";
import screen from "./Screen.module.css";

// Loads the saved profile and only then shows the form, so that its boxes can start from
// the saved values (as in the plan editor). Used on Account and after sign-up.
function ProfileSection({ onSaved }: { onSaved?: () => void }) {
  const { data: profile, isError } = useQuery({
    queryKey: profileKey,
    queryFn: fetchProfile,
    // By default a query waits silently while offline. Here it should fail and say so.
    networkMode: "always",
    retry: 1,
  });

  if (profile) return <ProfileForm profile={profile} onSaved={onSaved} />;
  if (isError) return <p role="alert">Could not load your profile. Check your connection.</p>;
  return <p className={screen.muted}>Loading…</p>;
}

export default ProfileSection;
