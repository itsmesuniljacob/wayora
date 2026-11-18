export const MAX_PIN_DISTANCE_KM = 50;

type Point = { lat: number; lng: number };

/** Great-circle distance in kilometers (haversine). */
export function distanceKm(a: Point, b: Point): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export const isValidCoordinate = (lat: number, lng: number) =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

/**
 * Keeps an AI-provided pin only if it's a real coordinate within 50 km of the
 * destination; otherwise both values become null (no pin).
 */
export function checkPin(
  pin: { lat: number | null; lng: number | null },
  destination: Point,
): { lat: number | null; lng: number | null } {
  const { lat, lng } = pin;
  if (lat == null || lng == null || !isValidCoordinate(lat, lng)) return { lat: null, lng: null };
  if (distanceKm({ lat, lng }, destination) > MAX_PIN_DISTANCE_KM) return { lat: null, lng: null };
  return { lat, lng };
}
