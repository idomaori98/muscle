// Text from an input box to a number. A comma is accepted as the decimal mark (many
// phone keyboards show one). Empty or unreadable text becomes NaN, which fails validation.
export function parseNumber(text: string): number {
  const clean = text.trim().replace(",", ".");
  return clean === "" ? Number.NaN : Number(clean);
}
