import { useQueryClient } from "@tanstack/react-query";
import { SymbolView } from "expo-symbols";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, useWindowDimensions, View } from "react-native";

import { PrimaryButton } from "@/components/plan/primary-button";
import { TripCoverCard } from "@/components/trips/trip-cover-card";
import { useThemeColor } from "@/hooks/use-theme-color";
import { queryKeys, useTripList } from "@/hooks/use-trips";
import type { TripSummaryDto } from "@/shared/trip";

const GUTTER = 20;

export default function TripsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { width } = useWindowDimensions();
  const primary = useThemeColor("primary");
  const tertiary = useThemeColor("ink-tertiary");
  const list = useTripList();
  const [pulling, setPulling] = useState(false);

  // Native tabs stay mounted: refresh a stale list whenever the tab comes back into view.
  useFocusEffect(
    useCallback(() => {
      void queryClient.refetchQueries({ queryKey: queryKeys.tripList, stale: true });
    }, [queryClient]),
  );

  const refresh = async () => {
    setPulling(true);
    await list.refetch();
    setPulling(false);
  };

  // Completed trips open the detail; pending, generating and failed trips open the status screen.
  const open = (trip: TripSummaryDto) =>
    { router.push(trip.status === "completed" ? `/trips/${trip.id}` : `/trips/${trip.id}/generating`); };

  const header = (
    <View className="flex-row items-center justify-between pb-4 pt-2">
      <Text accessibilityRole="header" className="text-[34px] font-bold text-ink">
        Your Trips
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Plan a trip"
        onPress={() => { router.push("/plan"); }}
        className="h-[44px] w-[44px] items-center justify-center rounded-full bg-primary active:opacity-80"
      >
        <SymbolView name="plus" size={20} weight="semibold" tintColor="#FFFFFF" />
      </Pressable>
    </View>
  );

  let empty;
  if (list.isPending) {
    empty = (
      <View className="items-center pt-24">
        <ActivityIndicator accessibilityLabel="Loading trips" />
      </View>
    );
  } else if (list.isError) {
    empty = (
      <View className="gap-6 pt-24">
        <View className="items-center gap-2">
          <SymbolView name="wifi.exclamationmark" size={36} tintColor={tertiary} />
          <Text className="text-center text-[20px] font-bold text-ink">Couldn’t load your trips</Text>
          <Text className="text-center text-[16px] text-ink-tertiary">Check your connection and try again.</Text>
        </View>
        <PrimaryButton label="Retry" onPress={() => {
            void list.refetch();
          }} />
      </View>
    );
  } else {
    empty = (
      <View className="gap-6 pt-24">
        <View className="items-center gap-2">
          <View className="mb-2 h-[88px] w-[88px] items-center justify-center rounded-full bg-primary/10">
            <SymbolView name="map" size={38} tintColor={primary} />
          </View>
          <Text className="text-center text-[20px] font-bold text-ink">No trips yet</Text>
          <Text className="text-center text-[16px] text-ink-tertiary">
            Tell us where you’re going and we’ll plan it day by day.
          </Text>
        </View>
        <PrimaryButton label="Plan a trip" icon="sparkles" onPress={() => { router.push("/plan"); }} />
      </View>
    );
  }

  return (
    <FlatList
      className="flex-1 bg-canvas"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-4 pb-28"
      contentContainerStyle={{ paddingHorizontal: GUTTER }}
      data={list.data ?? []}
      keyExtractor={(trip) => trip.id}
      ListHeaderComponent={
        <>
          {header}
          {list.isError && list.data ? (
            <Text accessibilityLiveRegion="polite" className="pb-3 text-[14px] text-ink-tertiary">
              You’re seeing saved trips. We couldn’t refresh them.
            </Text>
          ) : null}
        </>
      }
      ListEmptyComponent={empty}
      renderItem={({ item }) => <TripCoverCard trip={item} width={width - GUTTER * 2} onPress={() => { open(item); }} />}
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={refresh} />}
      showsVerticalScrollIndicator={false}
    />
  );
}
