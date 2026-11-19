import { type SFSymbol, SymbolView } from "expo-symbols";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import {
  ActionSheetIOS,
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PrimaryButton } from "@/components/plan/primary-button";
import { DayMap } from "@/components/trip/day-map";
import { DayRow } from "@/components/trip/day-row";
import { TripHero } from "@/components/trip/trip-hero";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useTrip } from "@/hooks/use-trips";
import { ApiRequestError } from "@/lib/api";
import { formatDay, formatMoney, tripPlaceLabel } from "@/lib/format";
import type { RecommendationDto, TripDto } from "@/shared/trip";

const cardShadow = { boxShadow: "0 4px 16px rgba(16, 24, 64, 0.06)" };

export default function TripDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const trip = useTrip(id);

  const back = () => { router.canGoBack() ? router.back() : router.replace("/"); };

  if (trip.data && trip.data.status !== "completed") {
    return <Redirect href={`/trips/${id}/generating`} />;
  }

  if (!trip.data) {
    return (
      <PlainState onBack={back}>
        {trip.isPending ? (
          <ActivityIndicator accessibilityLabel="Loading trip" />
        ) : (
          <View className="w-full gap-6 px-6">
            <Text className="text-center text-[18px] text-ink-tertiary">
              {trip.error instanceof ApiRequestError && trip.error.status === 404
                ? "This trip doesn’t exist anymore."
                : "Couldn’t load your trip. Check your connection and try again."}
            </Text>
            <PrimaryButton label="Retry" onPress={() => {
                void trip.refetch();
              }} />
          </View>
        )}
      </PlainState>
    );
  }

  return (
    <TripContent
      trip={trip.data}
      refreshing={trip.isRefetching}
      onRefresh={() => {
        void trip.refetch();
      }}
      onBack={back}
    />
  );
}

function TripContent({
  trip,
  refreshing,
  onRefresh,
  onBack,
}: {
  trip: TripDto;
  refreshing: boolean;
  onRefresh: () => void;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  const primary = useThemeColor("primary");
  const [selectedDayId, setSelectedDayId] = useState(trip.itinerary[0]?.id ?? null);
  const [expandedDayId, setExpandedDayId] = useState<string | null>(null);
  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(null);

  const money = (n: number) => formatMoney(n, trip.currency);
  const place = trip.destinationName ?? trip.input.destination;
  const title = `${trip.days} ${trip.days === 1 ? "Day" : "Days"} in ${place}`;
  const perPerson = trip.totals.total / Math.max(1, trip.input.travelers);
  const selectedDay = trip.itinerary.find((d) => d.id === selectedDayId) ?? trip.itinerary[0];
  const hotels = trip.recommendations.filter((r) => r.kind === "hotel");
  const restaurants = trip.recommendations.filter((r) => r.kind === "restaurant");
  const destination = trip.lat != null && trip.lng != null ? { lat: trip.lat, lng: trip.lng } : null;

  const toggleDay = (dayId: string) => {
    setSelectedDayId(dayId);
    setHighlightedItemId(null);
    setExpandedDayId((current) => (current === dayId ? null : dayId));
  };

  const showMore = () =>
    { ActionSheetIOS.showActionSheetWithOptions({ options: ["Share trip", "Cancel"], cancelButtonIndex: 1 }, (index) => {
      if (index === 0) void Share.share({ message: shareText(trip, title) });
    }); };

  return (
    <ScrollView
      className="flex-1 bg-canvas"
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#FFFFFF" />}
      showsVerticalScrollIndicator={false}
    >
      <TripHero
        photo={trip.coverPhoto}
        location={tripPlaceLabel(trip)}
        title={title}
        onBack={onBack}
        onMore={showMore}
      />

      <View className="-mt-8 gap-7 rounded-t-[32px] bg-canvas px-5 pt-6">
        <View className="flex-row">
          <Stat icon="calendar" value={`${trip.days} ${trip.days === 1 ? "day" : "days"}`} label="Duration" tint={primary} />
          <Stat icon="person.2" value={String(trip.input.travelers)} label="Travelers" tint={primary} />
          <Stat icon="wallet.bifold" value={money(perPerson)} label={"per person\nBudget"} tint={primary} />
        </View>

        <View className="gap-1">
          <Text accessibilityRole="header" className="text-[28px] font-bold text-ink">
            Itinerary
          </Text>
          <Text className="text-[16px] text-ink-tertiary">
            Your day-by-day plan · {formatDay(trip.input.startDate)} – {formatDay(trip.input.endDate)}
          </Text>
        </View>

        {trip.summary ? <Text className="-mt-3 text-[15px] leading-[21px] text-ink-secondary">{trip.summary}</Text> : null}

        {selectedDay ? (
          <DayMap
            day={selectedDay}
            destination={destination}
            onPinPress={(itemId) => {
              setExpandedDayId(selectedDay.id);
              setHighlightedItemId(itemId);
            }}
          />
        ) : null}

        <View className="-mt-2 gap-3">
          {trip.itinerary.map((day) => (
            <DayRow
              key={day.id}
              day={day}
              expanded={expandedDayId === day.id}
              highlightedItemId={highlightedItemId}
              money={money}
              onToggle={() => { toggleDay(day.id); }}
            />
          ))}
        </View>

        {hotels.length ? (
          <Section title="Where to stay">
            {hotels.map((rec) => (
              <RecommendationRow key={rec.id} rec={rec} icon="bed.double.fill" money={money} />
            ))}
          </Section>
        ) : null}

        {restaurants.length ? (
          <Section title="Where to eat">
            {restaurants.map((rec) => (
              <RecommendationRow key={rec.id} rec={rec} icon="fork.knife" money={money} />
            ))}
          </Section>
        ) : null}

        <Section title="Estimated expenses">
          <View className="gap-3 rounded-[20px] border border-ink/5 bg-elevated p-4" style={cardShadow}>
            <CostRow label="Activities" value={money(trip.totals.activities)} />
            <CostRow label="Hotels" value={money(trip.totals.hotels)} />
            <CostRow label="Food" value={money(trip.totals.food)} />
            <CostRow label="Transport" value={money(trip.totals.transport)} />
            <View className="h-px bg-ink/10" />
            <CostRow label="Total" value={money(trip.totals.total)} strong />
            <CostRow label="Per person" value={money(perPerson)} />
          </View>
        </Section>

        <Text className="text-center text-[13px] leading-[18px] text-ink-tertiary">
          Plans, prices and locations are AI-generated estimates. Check opening hours and prices before you go.
        </Text>
      </View>
    </ScrollView>
  );
}

/** Plain-text summary for the share sheet. */
function shareText(trip: TripDto, title: string): string {
  const lines = [`${title} (${tripPlaceLabel(trip)})`, `${formatDay(trip.input.startDate)} – ${formatDay(trip.input.endDate)}`, ""];
  for (const day of trip.itinerary) {
    lines.push(`Day ${day.dayIndex + 1}: ${day.title}`);
    for (const item of day.items) lines.push(`  ${item.time ? `${item.time} ` : ""}${item.title}`);
    lines.push("");
  }
  lines.push(`Estimated total: ${formatMoney(trip.totals.total, trip.currency)}`, "Planned with Wayora");
  return lines.join("\n");
}

function PlainState({ onBack, children }: { onBack: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const ink = useThemeColor("ink");
  return (
    <View className="flex-1 bg-canvas">
      <View className="px-5 pb-2" style={{ paddingTop: insets.top + 6 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={onBack}
          className="h-[36px] w-[36px] items-center justify-center rounded-full bg-surface active:opacity-70"
        >
          <SymbolView name="chevron.left" size={16} weight="semibold" tintColor={ink} />
        </Pressable>
      </View>
      <View className="flex-1 items-center justify-center pb-16">{children}</View>
    </View>
  );
}

function Stat({ icon, value, label, tint }: { icon: SFSymbol; value: string; label: string; tint: string }) {
  return (
    <View className="flex-1 items-center gap-1.5">
      <View className="mb-1 h-[58px] w-[58px] items-center justify-center rounded-full bg-primary/10">
        <SymbolView name={icon} size={26} tintColor={tint} />
      </View>
      <Text className="text-[20px] font-bold text-ink" numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text className="text-center text-[14px] leading-[17px] text-ink-tertiary">{label}</Text>
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-3">
      <Text accessibilityRole="header" className="text-[22px] font-bold text-ink">
        {title}
      </Text>
      {children}
    </View>
  );
}

function RecommendationRow({
  rec,
  icon,
  money,
}: {
  rec: RecommendationDto;
  icon: SFSymbol;
  money: (n: number) => string;
}) {
  const primary = useThemeColor("primary");
  return (
    <View className="flex-row gap-3 rounded-[18px] border border-ink/5 bg-elevated p-4" style={cardShadow}>
      <View className="h-[38px] w-[38px] items-center justify-center rounded-full bg-primary/10">
        <SymbolView name={icon} size={17} tintColor={primary} />
      </View>
      <View className="flex-1 gap-0.5">
        <Text className="text-[16px] font-semibold text-ink">{rec.name}</Text>
        <Text className="text-[13px] text-ink-tertiary">
          {[rec.area, rec.priceText, rec.estCost ? `~${money(rec.estCost)}` : null].filter(Boolean).join(" · ")}
        </Text>
        {rec.description ? (
          <Text className="mt-1 text-[14px] leading-[19px] text-ink-secondary">{rec.description}</Text>
        ) : null}
      </View>
    </View>
  );
}

function CostRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <View className="flex-row justify-between">
      <Text className={`text-[15px] ${strong ? "font-bold text-ink" : "text-ink-tertiary"}`}>{label}</Text>
      <Text className={`text-[15px] ${strong ? "font-bold text-ink" : "font-medium text-ink"}`}>{value}</Text>
    </View>
  );
}
