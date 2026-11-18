/** Formats a whole-trip amount in the trip's currency, e.g. "$1,240". */
export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${Math.round(amount)} ${currency}`;
  }
}

/** Local Date from a YYYY-MM-DD string (no timezone shift). */
export function fromIsoDate(isoDate: string): Date {
  const [y = 1970, m = 1, d = 1] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** "Mon, Nov 18" for a YYYY-MM-DD date (no timezone shift). */
export function formatDay(isoDate: string): string {
  return fromIsoDate(isoDate).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

/** "Destination, Country" once resolved, else the user's text. */
export function tripPlaceLabel(trip: { destinationName: string | null; country: string | null; input: { destination: string } }) {
  if (!trip.destinationName) return trip.input.destination;
  return trip.country ? `${trip.destinationName}, ${trip.country}` : trip.destinationName;
}
