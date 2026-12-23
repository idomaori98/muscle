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
