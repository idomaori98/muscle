import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  BODY_WEIGHT_KG,
  EXPERIENCE_LEVELS,
  HEIGHT_CM,
  type Profile,
  profileSchema,
} from "@training/shared";
import { type FormEvent, useState } from "react";
import { saveProfile } from "../api.ts";
import { experienceLabels } from "../lib/labels.ts";
import { parseNumber } from "../lib/parse-number.ts";
import { profileKey } from "../lib/profile.ts";
import styles from "./AuthForm.module.css";

// An empty box means "not said" (null). Unreadable text becomes NaN, which fails validation.
const optionalNumber = (text: string) => (text.trim() === "" ? null : parseNumber(text));

interface Props {
  profile: Profile;
  // Without it the form stays in place after a save and says "Saved".
  onSaved?: () => void;
}

function ProfileForm({ profile, onSaved }: Props) {
  const queryClient = useQueryClient();
  const [bodyWeight, setBodyWeight] = useState(profile.bodyWeight?.toString() ?? "");
  const [height, setHeight] = useState(profile.heightCm?.toString() ?? "");
  const [experience, setExperience] = useState<string>(profile.experience ?? "");
  // Field errors appear only after the first try, not while the user is still typing.
  const [submitted, setSubmitted] = useState(false);

  const save = useMutation({
    networkMode: "always",
    mutationFn: saveProfile,
    onSuccess: (saved) => {
      queryClient.setQueryData(profileKey, saved);
      onSaved?.();
    },
  });

  // The same schema the server uses, so both agree on what is valid.
  const parsed = profileSchema.safeParse({
    bodyWeight: optionalNumber(bodyWeight),
    heightCm: optionalNumber(height),
    experience: experience || null,
  });
  const invalid = (field: keyof Profile) =>
    submitted && !parsed.success && parsed.error.issues.some((issue) => issue.path[0] === field);
  const weightInvalid = invalid("bodyWeight");
  const heightInvalid = invalid("heightCm");

  // A change makes "Saved" and an old error message out of date.
  function change(set: (value: string) => void, value: string) {
    set(value);
    if (!save.isPending) save.reset();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (parsed.success && !save.isPending) save.mutate(parsed.data);
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <p className={styles.hint}>Optional. Your coach will use this later.</p>

      <div className={styles.field}>
        <label htmlFor="body-weight">Body weight (kg)</label>
        {/* A text box with a number keyboard: a number input rejects a comma on some phones. */}
        <input
          id="body-weight"
          inputMode="decimal"
          autoComplete="off"
          className={styles.input}
          value={bodyWeight}
          onChange={(event) => change(setBodyWeight, event.target.value)}
          aria-invalid={weightInvalid}
          aria-describedby={weightInvalid ? "body-weight-error" : undefined}
        />
        {weightInvalid && (
          <span id="body-weight-error" className={styles.error}>
            Enter {BODY_WEIGHT_KG.min} to {BODY_WEIGHT_KG.max} kg, with at most two decimals.
          </span>
        )}
      </div>

      <div className={styles.field}>
        <label htmlFor="height">Height (cm)</label>
        <input
          id="height"
          inputMode="numeric"
          autoComplete="off"
          className={styles.input}
          value={height}
          onChange={(event) => change(setHeight, event.target.value)}
          aria-invalid={heightInvalid}
          aria-describedby={heightInvalid ? "height-error" : undefined}
        />
        {heightInvalid && (
          <span id="height-error" className={styles.error}>
            Enter whole centimeters, {HEIGHT_CM.min} to {HEIGHT_CM.max}.
          </span>
        )}
      </div>

      <div className={styles.field}>
        <label htmlFor="experience">Strength training experience</label>
        <select
          id="experience"
          className={styles.input}
          value={experience}
          onChange={(event) => change(setExperience, event.target.value)}
        >
          <option value="">Not set</option>
          {EXPERIENCE_LEVELS.map((level) => (
            <option key={level} value={level}>
              {experienceLabels[level]}
            </option>
          ))}
        </select>
      </div>

      {save.isError && (
        <p role="alert" className={styles.error}>
          Could not save. Check your connection and try again.
        </p>
      )}
      {save.isSuccess && !onSaved && (
        <p role="status" className={styles.hint}>
          Saved.
        </p>
      )}

      <button type="submit" className={styles.submit} disabled={save.isPending}>
        {save.isPending ? "Saving…" : "Save"}
      </button>
    </form>
  );
}

export default ProfileForm;
