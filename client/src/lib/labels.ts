import type { Experience } from "@training/shared";

export const experienceLabels: Record<Experience, string> = {
  under_1_year: "Under 1 year",
  "1_to_3_years": "1 to 3 years",
  "3_to_5_years": "3 to 5 years",
  over_5_years: "Over 5 years",
};

// Words that need more than "replace _ with a space and capitalize".
const overrides: Record<string, string> = {
  ez_bar: "EZ bar",
};

// "upper_back" -> "Upper back". The database keeps the raw value; this is for display.
export function formatLabel(value: string): string {
  const override = overrides[value];
  if (override) return override;
  const text = value.replaceAll("_", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
