// The dates are stored in UTC and shown in the phone's time zone. The UI is in English, so
// the format is fixed and does not follow the phone's language.
const dateFormat = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
});

export const formatDate = (iso: string) => dateFormat.format(new Date(iso));

// Without the year and weekday, for the chart.
const shortFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

export const formatShortDate = (iso: string) => shortFormat.format(new Date(iso));
