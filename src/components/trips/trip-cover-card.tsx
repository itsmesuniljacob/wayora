import { SymbolView } from "expo-symbols";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { TripPhoto } from "@/components/trip/trip-photo";
import { formatMoney } from "@/lib/format";
import "@/lib/interop";
import type { TripSummaryDto } from "@/shared/trip";

const CARD_HEIGHT = 168;
const scrim = { backgroundImage: "linear-gradient(to bottom, rgba(0,0,0,0) 35%, rgba(0,0,0,0.7) 100%)" };
const cardShadow = { boxShadow: "0 6px 20px rgba(16, 24, 64, 0.10)" };

const TIER_LABEL: Record<TripSummaryDto["budgetTier"], string> = {
  budget: "Budget",
  comfort: "Comfort",
  luxury: "Luxury",
};

/** A trip in the Trips list: cover photo, place, facts and total or a status badge. */
export function TripCoverCard({
  trip,
  width,
  onPress,
}: {
  trip: TripSummaryDto;
  width: number;
  onPress: () => void;
}) {
  const place = trip.destinationName
    ? [trip.destinationName, trip.country].filter(Boolean).join(", ")
    : trip.destination;
  const facts = [
    `${trip.days} ${trip.days === 1 ? "day" : "days"}`,
    `${trip.travelers} ${trip.travelers === 1 ? "traveler" : "travelers"}`,
    TIER_LABEL[trip.budgetTier],
  ].join(" · ");
  const inProgress = trip.status === "pending" || trip.status === "generating";
  const total = formatMoney(trip.total, trip.currency);

  const statusLabel = inProgress ? "Generating" : trip.status === "failed" ? "Failed" : `${total} total`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${place}. ${facts}. ${statusLabel}${trip.isFavorite ? ". Favorite" : ""}`}
      accessibilityHint={trip.status === "completed" ? "Opens the trip" : "Shows the trip’s planning status"}
      onPress={onPress}
      className="overflow-hidden rounded-[24px] bg-surface active:opacity-90"
      style={[{ height: CARD_HEIGHT }, cardShadow]}
    >
      <TripPhoto
        photo={trip.coverPhoto}
        customUrl={trip.customCoverUrl}
        width={width}
        height={CARD_HEIGHT}
        className="absolute inset-0"
      />
      <View pointerEvents="none" className="absolute inset-0" style={scrim} />

      {trip.isFavorite ? (
        <View className="absolute left-3 top-3 h-[30px] w-[30px] items-center justify-center rounded-full bg-black/45">
          <SymbolView name="heart.fill" size={14} tintColor="#FFFFFF" />
        </View>
      ) : null}

      {/* Unsplash credit only when its photo is the one shown (not the user's own cover). */}
      {trip.coverPhoto && !trip.customCoverUrl ? (
        <Text className="absolute right-3 top-3 text-[11px] text-white/80" numberOfLines={1}>
          Photo by {trip.coverPhoto.photographer} on Unsplash
        </Text>
      ) : null}

      <View className="absolute inset-x-4 bottom-3 flex-row items-end gap-3">
        <View className="flex-1 gap-0.5">
          <Text className="text-[24px] font-bold text-white" numberOfLines={1}>
            {place}
          </Text>
          <Text className="text-[15px] text-white/90" numberOfLines={1}>
            {facts}
          </Text>
        </View>

        {inProgress ? (
          <View className="flex-row items-center gap-2 rounded-full border border-white/30 bg-black/35 px-3.5 py-2">
            <ActivityIndicator size="small" color="#FFFFFF" />
            <Text className="text-[15px] font-semibold text-white">Generating…</Text>
          </View>
        ) : trip.status === "failed" ? (
          <View className="flex-row items-center gap-1.5 rounded-full border border-white/30 bg-black/45 px-3.5 py-2">
            <SymbolView name="exclamationmark.triangle.fill" size={14} tintColor="#FF6B5E" />
            <Text className="text-[15px] font-semibold text-white">Failed</Text>
          </View>
        ) : (
          <View className="items-end">
            <Text className="text-[22px] font-bold text-white">{total}</Text>
            <Text className="text-[14px] text-white/90">total</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}
