/** Formats a whole-trip amount in the trip's currency, e.g. "$1,240". */
export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${Math.round(amount)} ${currency}`;
  }
}

/** "Mon, Nov 18" for a YYYY-MM-DD date (no timezone shift). */
export function formatDay(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

/** "Destination, Country" once resolved, else the user's text. */
export function tripPlaceLabel(trip: { destinationName: string | null; country: string | null; input: { destination: string } }) {
  if (!trip.destinationName) return trip.input.destination;
  return trip.country ? `${trip.destinationName}, ${trip.country}` : trip.destinationName;
}
