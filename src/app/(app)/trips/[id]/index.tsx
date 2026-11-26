import { Image } from "expo-image";
import { type SFSymbol, SymbolView } from "expo-symbols";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  type ScrollViewInstance,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PrimaryButton } from "@/components/plan/primary-button";
import { DayMap } from "@/components/trip/day-map";
import { DayRow } from "@/components/trip/day-row";
import { TripHero } from "@/components/trip/trip-hero";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useChangeTripCover } from "@/hooks/use-change-trip-cover";
import { useConfirmDeleteTrip } from "@/hooks/use-confirm-delete-trip";
import { useTrip } from "@/hooks/use-trips";
import { ApiRequestError } from "@/lib/api";
import { formatDay, formatMoney, tripPlaceLabel } from "@/lib/format";
import "@/lib/interop";
import type { RecommendationDto, TripDto } from "@/shared/trip";

const genie = require("../../../../../assets/trip/genie.png");

const cardShadow = { boxShadow: "0 4px 16px rgba(16, 24, 64, 0.06)" };

export default function TripDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const trip = useTrip(id);

  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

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
  const router = useRouter();
  const primary = useThemeColor("primary");
  const spinnerGrey = useThemeColor("ink-tertiary");
  const [selectedDayId, setSelectedDayId] = useState(trip.itinerary[0]?.id ?? null);
  const [expandedDayId, setExpandedDayId] = useState<string | null>(null);
  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const pull = usePullToRefresh(refreshing, onRefresh, scrollRef);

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

  const { confirmDelete, deleting } = useConfirmDeleteTrip(onBack);
  const cover = useChangeTripCover(trip.id);

  return (
    <View className="flex-1 bg-canvas">
      <ScrollView
        ref={scrollRef}
        className="flex-1"
        onScroll={pull.onScroll}
        onScrollEndDrag={pull.onScrollEndDrag}
        scrollEventThrottle={16}
        contentInset={{ top: pull.insetTop }}
        contentInsetAdjustmentBehavior="never"
        // Extra room so the last content can scroll clear of the floating genie.
        contentContainerStyle={{ paddingBottom: insets.bottom + 112 }}
        showsVerticalScrollIndicator={false}
      >
        <TripHero
          photo={trip.coverPhoto}
          customCoverUrl={trip.customCoverUrl}
          onChangeCover={() => { void cover.pickAndUpload(); }}
          changingCover={cover.uploading}
          location={tripPlaceLabel(trip)}
          title={title}
          onBack={onBack}
          onDelete={() => { confirmDelete(trip.id, title); }}
          deleting={deleting}
        />

        <View className="px-3.5 pt-2.5">
          <View className="flex-row px-[13px]">
            <Stat icon="calendar" value={`${trip.days} ${trip.days === 1 ? "day" : "days"}`} label="Duration" tint={primary} />
            <Stat icon="person.2" value={String(trip.input.travelers)} label="Travelers" tint={primary} />
            <Stat icon="wallet.bifold" value={money(perPerson)} label={"per person\nBudget"} tint={primary} />
          </View>

          <View className="mt-[22px] gap-0.5 pl-[1px]">
            <Text accessibilityRole="header" className="text-[26px] font-bold leading-[31px] text-ink">
              Itinerary
            </Text>
            <Text className="text-[14px] text-ink-secondary/70">Your day-by-day plan</Text>
          <Text className="text-[13px] font-medium text-ink-tertiary">
            {formatDay(trip.input.startDate)} – {formatDay(trip.input.endDate)}
          </Text>
          </View>

          {selectedDay ? (
            <View className="mt-3.5">
              <DayMap
                day={selectedDay}
                destination={destination}
                onPinPress={(itemId) => {
                  setExpandedDayId(selectedDay.id);
                  setHighlightedItemId(itemId);
                }}
              />
            </View>
          ) : null}

          <View className="mt-[15px] gap-2">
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
        </View>

        <View className="mt-8 gap-7 px-5">
          {trip.summary ? (
            <Section title="Overview">
              <Text className="text-[15px] leading-[21px] text-ink-secondary">{trip.summary}</Text>
            </Section>
          ) : null}

          {hotels.length ? (
            <Section title="Where to stay">
              {hotels.map((rec) => (
                <RecommendationRow
                  key={rec.id}
                  icon="bed.double.fill"
                  name={rec.name}
                  details={[rec.area, rec.priceText, rec.estCost ? `~${money(rec.estCost)}` : null]}
                  description={rec.description}
                />
              ))}
            </Section>
          ) : null}

          {restaurants.length ? (
            <Section title="More places to eat" subtitle="Optional ideas, not included in your trip cost">
              {restaurants.map((rec) => (
                <RecommendationRow
                  key={rec.id}
                  icon="fork.knife"
                  name={rec.name}
                  details={restaurantDetails(rec, trip.input.travelers, money)}
                  description={rec.description}
                />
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

      {pull.showSpinner ? (
        <View className="absolute inset-x-0 items-center" style={{ top: pull.spinnerTop }} pointerEvents="none">
          <ActivityIndicator color={spinnerGrey} accessibilityLabel="Refreshing trip" />
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ask Wayora Genie"
        onPress={() => { router.navigate("/assistant"); }}
        className="absolute right-3 active:opacity-80"
        style={{ bottom: insets.bottom + 12 }}
        hitSlop={6}
      >
        <Image
          source={genie}
          contentFit="contain"
          className="h-[93px] w-[72px]"
          accessibilityIgnoresInvertColors
        />
      </Pressable>
    </View>
  );
}

/** Height of the gap held below the status bar while refreshing. */
const REFRESH_GAP = 36;

/**
 * Pull-to-refresh that leaves the hero photo as is: releasing past the status
 * bar plus REFRESH_GAP refreshes, and while refreshing the page is held down
 * by REFRESH_GAP below the status bar so a spinner can run in that gap.
 * (The native RefreshControl draws its spinner under the status bar here.)
 */
function usePullToRefresh(
  refreshing: boolean,
  onRefresh: () => void,
  scrollRef: RefObject<ScrollViewInstance | null>,
) {
  const insets = useSafeAreaInsets();
  const offsetY = useRef(0);
  const [armed, setArmed] = useState(false);
  const threshold = insets.top + REFRESH_GAP;

  // When the refresh ends, slide the page back up if it's still held down.
  useEffect(() => {
    if (!refreshing && offsetY.current < 0) scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [refreshing, scrollRef]);

  return {
    insetTop: refreshing ? threshold : 0,
    showSpinner: refreshing || armed,
    spinnerTop: insets.top + (REFRESH_GAP - 20) / 2,
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      offsetY.current = e.nativeEvent.contentOffset.y;
      const past = offsetY.current <= -threshold;
      if (past !== armed) setArmed(past);
    },
    onScrollEndDrag: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!refreshing && e.nativeEvent.contentOffset.y <= -threshold) onRefresh();
    },
  };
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
    <View className="flex-1 items-center">
      <View className="mb-[7px] h-[46px] w-[46px] items-center justify-center rounded-full bg-primary/10">
        <SymbolView name={icon} size={22} tintColor={tint} />
      </View>
      <Text className="text-[19px] font-bold text-ink" numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text className="text-center text-[14px] leading-[16px] text-ink-secondary/70">{label}</Text>
    </View>
  );
}

/** A restaurant's area, price level and average price per person (`estCost` is one meal for the group). */
function restaurantDetails(rec: RecommendationDto, travelers: number, money: (n: number) => string) {
  // Some trips have a bare number as the price hint, which would repeat the price.
  const priceLevel = rec.priceText && !/\d/.test(rec.priceText) ? rec.priceText : null;
  const perPerson = rec.estCost ? `~${money(rec.estCost / Math.max(1, travelers))} per person` : null;
  return [rec.area, priceLevel, perPerson];
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <View className="gap-3">
      <View className="gap-0.5">
        <Text accessibilityRole="header" className="text-[22px] font-bold text-ink">
          {title}
        </Text>
        {subtitle ? <Text className="text-[14px] text-ink-secondary/70">{subtitle}</Text> : null}
      </View>
      {children}
    </View>
  );
}

function RecommendationRow({
  icon,
  name,
  details,
  description,
}: {
  icon: SFSymbol;
  name: string;
  /** Shown on one line, spaced apart; empty values are skipped. */
  details: (string | null)[];
  description: string | null;
}) {
  const primary = useThemeColor("primary");
  return (
    <View className="flex-row gap-3 rounded-[18px] border border-ink/5 bg-elevated p-4" style={cardShadow}>
      <View className="h-[38px] w-[38px] items-center justify-center rounded-full bg-primary/10">
        <SymbolView name={icon} size={17} tintColor={primary} />
      </View>
      <View className="flex-1 gap-0.5">
        <Text className="text-[16px] font-semibold text-ink">{name}</Text>
        <Text className="text-[13px] text-ink-tertiary">{details.filter(Boolean).join("  ")}</Text>
        {description ? (
          <Text className="mt-1 text-[14px] leading-[19px] text-ink-secondary">{description}</Text>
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
