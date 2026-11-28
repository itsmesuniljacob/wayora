import * as Sentry from "@sentry/react-native";
import { Image, type ImageRef } from "expo-image";
import { AppleMaps } from "expo-maps";
import { SymbolView } from "expo-symbols";
import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { useThemeColor } from "@/hooks/use-theme-color";
import type { TripDayDto } from "@/shared/trip";

const MAP_HEIGHT = 180;

type Pin = { id: string; number: number; title: string; latitude: number; longitude: number };

/** Items with coordinates, numbered by their position in the day (1-based). */
export function dayPins(day: TripDayDto): Pin[] {
  return day.items.flatMap((item, i) =>
    item.lat != null && item.lng != null
      ? [{ id: item.id, number: i + 1, title: item.title, latitude: item.lat, longitude: item.lng }]
      : [],
  );
}

/** Numbered circle pin (design/trip-detail-screen-design.png), as an SVG data URI. */
function pinSvg(n: number, color: string) {
  // The map draws the icon at a fixed ~42pt, so the circle is drawn small inside a padded canvas.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="15" fill="${color}" stroke="#FFFFFF" stroke-width="3"/><text x="32" y="37.5" text-anchor="middle" font-family="-apple-system, Helvetica" font-weight="700" font-size="${n > 9 ? 13 : 16}" fill="#FFFFFF">${n}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Loads one pin image per number, keyed by a comma-separated list of numbers.
 * Empty until loaded; pins use text labels meanwhile.
 */
function usePinIcons(numbersKey: string, color: string) {
  const [icons, setIcons] = useState<Record<number, ImageRef>>({});
  useEffect(() => {
    let cancelled = false;
    const numbers = numbersKey ? numbersKey.split(",").map(Number) : [];
    void Promise.all(
      numbers.map(async (n) => [n, await Image.loadAsync(pinSvg(n, color), { maxWidth: 64, maxHeight: 64 })] as const),
    )
      .then((entries) => {
        if (!cancelled) setIcons(Object.fromEntries(entries));
      })
      .catch(() => {
        // Keep the text-label fallback.
        Sentry.logger.warn("Map pin icons failed to load", { pin_count: numbers.length });
      });
    return () => {
      cancelled = true;
    };
  }, [numbersKey, color]);
  return icons;
}

/** Center and zoom that fit every pin in a `widthPts` × `heightPts` map, or the destination when there are none. */
function fitCamera(pins: Pin[], fallback: { lat: number; lng: number } | null, widthPts: number, heightPts: number) {
  if (!pins.length) {
    return fallback ? { coordinates: { latitude: fallback.lat, longitude: fallback.lng }, zoom: 11 } : undefined;
  }
  const lats = pins.map((p) => p.latitude);
  const lngs = pins.map((p) => p.longitude);
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const centerLat = (minLat + maxLat) / 2;
  // Degrees visible at zoom z ≈ points / (256 · 2^z) · 360. Latitude degrees are
  // stretched by 1/cos(lat) on a Mercator map. Pad both spans by 1.6x.
  const lngSpan = Math.max(maxLng - minLng, 0.005) * 1.6;
  const latSpan = (Math.max(maxLat - minLat, 0.005) * 1.6) / Math.cos((centerLat * Math.PI) / 180);
  const zoomFor = (points: number, span: number) => Math.log2((Math.max(points, 1) * 360) / (256 * span));
  // expo-maps shows ~1.75x more area than this formula predicts (measured in the
  // simulator), so zoom in by log2(1.75) to make the pins fill the padded span.
  const zoom = Math.min(zoomFor(widthPts, lngSpan), zoomFor(heightPts, latSpan)) + Math.log2(1.75);
  return {
    coordinates: { latitude: centerLat, longitude: (minLng + maxLng) / 2 },
    zoom: Math.min(15, Math.max(3, zoom)),
  };
}

/**
 * Apple Map for one day with numbered pins matching the item list.
 * No location permission: the user's position is never shown.
 */
export function DayMap({
  day,
  destination,
  onPinPress,
}: {
  day: TripDayDto;
  destination: { lat: number; lng: number } | null;
  onPinPress?: (itemId: string) => void;
}) {
  const primary = useThemeColor("primary");
  const [width, setWidth] = useState(0);
  // Bumped by the recenter button to remount the map at the fitted camera.
  const [recenterKey, setRecenterKey] = useState(0);
  const pins = useMemo(() => dayPins(day), [day]);
  const icons = usePinIcons(pins.map((p) => p.number).join(","), primary);
  const camera = useMemo(() => fitCamera(pins, destination, width, MAP_HEIGHT), [pins, destination, width]);

  // Session Replay's default masks miss maps, and this one shows where the user is going.
  return (
    <Sentry.Mask>
      <View
        className="overflow-hidden rounded-[14px] border border-ink/5 bg-surface"
        style={{ height: MAP_HEIGHT, boxShadow: "0 4px 16px rgba(16, 24, 64, 0.08)" }}
        onLayout={(e) => { setWidth(e.nativeEvent.layout.width); }}
        accessibilityLabel={`Map of day ${day.dayIndex + 1} with ${pins.length} stops`}
      >
        {width > 0 ? (
          <AppleMaps.View
            // Remount per day (and on recenter) so the camera re-fits to the pins.
            key={`${day.id}-${recenterKey}`}
            style={{ flex: 1 }}
            cameraPosition={camera}
            annotations={pins.map((pin) => ({
              id: pin.id,
              coordinates: { latitude: pin.latitude, longitude: pin.longitude },
              title: pin.title,
              ...(icons[pin.number]
                ? { icon: icons[pin.number], backgroundColor: "transparent" }
                : { text: String(pin.number), textColor: "#FFFFFF", backgroundColor: primary }),
            }))}
            onAnnotationClick={(annotation) => {
              if (annotation.id) onPinPress?.(annotation.id);
            }}
            uiSettings={{ myLocationButtonEnabled: false, togglePitchEnabled: false }}
          />
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Recenter map"
          onPress={() => { setRecenterKey((k) => k + 1); }}
          className="absolute right-2.5 top-2.5 h-[36px] w-[36px] items-center justify-center rounded-full bg-elevated active:opacity-80"
          style={{ boxShadow: "0 3px 10px rgba(16, 24, 64, 0.15)" }}
        >
          <SymbolView name="location" size={17} weight="medium" tintColor={primary} />
        </Pressable>
        {pins.length === 0 ? (
          <View className="absolute bottom-3 left-3 right-3 rounded-[12px] bg-elevated/95 px-3 py-2">
            <Text className="text-[13px] text-ink-tertiary">No map pins for this day.</Text>
          </View>
        ) : null}
      </View>
    </Sentry.Mask>
  );
}
