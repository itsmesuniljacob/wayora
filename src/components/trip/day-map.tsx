import { AppleMaps } from "expo-maps";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";

import { useThemeColor } from "@/hooks/use-theme-color";
import type { TripDayDto } from "@/shared/trip";

const MAP_HEIGHT = 240;

type Pin = { id: string; number: number; title: string; latitude: number; longitude: number };

/** Items with coordinates, numbered by their position in the day (1-based). */
export function dayPins(day: TripDayDto): Pin[] {
  return day.items.flatMap((item, i) =>
    item.lat != null && item.lng != null
      ? [{ id: item.id, number: i + 1, title: item.title, latitude: item.lat, longitude: item.lng }]
      : [],
  );
}

/** Center and zoom that fit every pin, or the destination when there are none. */
function fitCamera(pins: Pin[], fallback: { lat: number; lng: number } | null, widthPts: number) {
  if (!pins.length) {
    return fallback ? { coordinates: { latitude: fallback.lat, longitude: fallback.lng }, zoom: 11 } : undefined;
  }
  const lats = pins.map((p) => p.latitude);
  const lngs = pins.map((p) => p.longitude);
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  // Degrees visible at zoom z ≈ width / (256 · 2^z) · 360. Pad the span by 1.6x.
  const span = Math.max(maxLat - minLat, maxLng - minLng, 0.005) * 1.6;
  const zoom = Math.log2((Math.max(widthPts, 1) * 360) / (256 * span));
  return {
    coordinates: { latitude: (minLat + maxLat) / 2, longitude: (minLng + maxLng) / 2 },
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
  const pins = useMemo(() => dayPins(day), [day]);
  const camera = useMemo(() => fitCamera(pins, destination, width), [pins, destination, width]);

  return (
    <View
      className="overflow-hidden rounded-[22px] border border-ink/5 bg-surface"
      style={{ height: MAP_HEIGHT, boxShadow: "0 4px 16px rgba(16, 24, 64, 0.08)" }}
      onLayout={(e) => { setWidth(e.nativeEvent.layout.width); }}
      accessibilityLabel={`Map of day ${day.dayIndex + 1} with ${pins.length} stops`}
    >
      {width > 0 ? (
        <AppleMaps.View
          // Remount per day so the camera re-fits to that day's pins.
          key={day.id}
          style={{ flex: 1 }}
          cameraPosition={camera}
          annotations={pins.map((pin) => ({
            id: pin.id,
            coordinates: { latitude: pin.latitude, longitude: pin.longitude },
            title: pin.title,
            text: String(pin.number),
            textColor: "#FFFFFF",
            backgroundColor: primary,
          }))}
          onAnnotationClick={(annotation) => {
            if (annotation.id) onPinPress?.(annotation.id);
          }}
          uiSettings={{ myLocationButtonEnabled: false, togglePitchEnabled: false }}
        />
      ) : null}
      <View className="absolute left-3 top-3 rounded-full bg-elevated/95 px-3 py-1.5">
        <Text className="text-[13px] font-bold text-primary">Day {day.dayIndex + 1}</Text>
      </View>
      {pins.length === 0 ? (
        <View className="absolute bottom-3 left-3 right-3 rounded-[12px] bg-elevated/95 px-3 py-2">
          <Text className="text-[13px] text-ink-tertiary">No map pins for this day.</Text>
        </View>
      ) : null}
    </View>
  );
}
