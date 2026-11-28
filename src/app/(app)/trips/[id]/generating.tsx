import * as Sentry from "@sentry/react-native";
import { SymbolView } from "expo-symbols";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PrimaryButton } from "@/components/plan/primary-button";
import { PlanningProgress, STEP_INDEX } from "@/components/trip/planning-progress";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useConfirmDeleteTrip } from "@/hooks/use-confirm-delete-trip";
import { useTrip } from "@/hooks/use-trips";
import { ApiRequestError } from "@/lib/api";
import { tripPlaceLabel } from "@/lib/format";

export default function GeneratingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const ink = useThemeColor("ink");
  const trip = useTrip(id, { poll: true });
  // After deleting, return to where the user came from (usually the trips list).
  const { confirmDelete, deleting } = useConfirmDeleteTrip(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/trips");
  });

  const status = trip.data?.status;
  useEffect(() => {
    if (status === "completed") router.replace(`/trips/${id}`);
  }, [status, id, router]);

  // The step shows how far planning got. Logged when this screen sees the failure.
  const progressStep = trip.data?.progressStep;
  useEffect(() => {
    if (status === "failed") {
      Sentry.logger.error("Trip generation failed", { trip_id: id, progress_step: progressStep });
    }
  }, [status, progressStep, id]);

  // The progress view matches the design edge to edge, without the close button.
  const inProgress = !!trip.data && trip.data.status !== "failed";

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  return (
    <View className="flex-1 bg-elevated" style={{ paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 16) }}>
      {inProgress ? null : (
        <View className="h-[52px] justify-center px-5">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={leave}
            className="h-[36px] w-[36px] items-center justify-center rounded-full bg-surface active:opacity-70"
          >
            <SymbolView name="xmark" size={14} weight="semibold" tintColor={ink} />
          </Pressable>
        </View>
      )}

      {trip.isPending ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator accessibilityLabel="Loading" />
        </View>
      ) : !trip.data ? (
        <LoadError
          notFound={trip.error instanceof ApiRequestError && trip.error.status === 404}
          onRetry={() => {
            void trip.refetch();
          }}
          onHome={() => { router.replace("/"); }}
        />
      ) : trip.data.status === "failed" ? (
        <Failed
          message={trip.data.error ?? "Something went wrong while planning your trip."}
          onTryAgain={() =>
            { router.replace({ pathname: "/plan", params: { prefill: JSON.stringify(trip.data.input) } }); }
          }
          onHome={() => { router.replace("/"); }}
          onDelete={() => { confirmDelete(trip.data.id, `${trip.data.days} ${trip.data.days === 1 ? "day" : "days"} in ${tripPlaceLabel(trip.data)}`); }}
          deleting={deleting}
        />
      ) : (
        <PlanningProgress
          title={`${trip.data.days} ${trip.data.days === 1 ? "day" : "days"} in ${tripPlaceLabel(trip.data)}`}
          stepIndex={STEP_INDEX[trip.data.progressStep]}
          offline={trip.isError}
        />
      )}
    </View>
  );
}

function Failed({
  message,
  onTryAgain,
  onHome,
  onDelete,
  deleting,
}: {
  message: string;
  onTryAgain: () => void;
  onHome: () => void;
  onDelete: () => void;
  deleting: boolean;
}) {
  const error = useThemeColor("error");
  return (
    <View className="flex-1 justify-center gap-8 px-6 pb-16">
      <View className="items-center gap-4">
        <View className="h-[96px] w-[96px] items-center justify-center rounded-full bg-error/10">
          <SymbolView name="exclamationmark.triangle.fill" size={40} tintColor={error} />
        </View>
        <Text accessibilityRole="header" className="text-center text-[26px] font-bold text-ink">
          We couldn’t plan this trip
        </Text>
        <Text className="text-center text-[16px] leading-[22px] text-ink-tertiary">{message}</Text>
        <Text className="text-center text-[14px] text-ink-tertiary">This didn’t count toward your daily limit.</Text>
      </View>
      <View className="gap-3">
        <PrimaryButton label="Try again" onPress={onTryAgain} />
        <Pressable accessibilityRole="button" onPress={onHome} className="h-[44px] items-center justify-center active:opacity-70">
          <Text className="text-[16px] font-semibold text-primary">Back to Home</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Delete trip"
          accessibilityState={{ disabled: deleting }}
          disabled={deleting}
          onPress={onDelete}
          className="h-[44px] flex-row items-center justify-center gap-2 active:opacity-70"
        >
          {deleting ? (
            <ActivityIndicator accessibilityLabel="Deleting trip" />
          ) : (
            <>
              <SymbolView name="trash" size={15} weight="semibold" tintColor={error} />
              <Text className="text-[16px] font-semibold text-error">Delete trip</Text>
            </>
          )}
        </Pressable>
      </View>
    </View>
  );
}

function LoadError({ notFound, onRetry, onHome }: { notFound: boolean; onRetry: () => void; onHome: () => void }) {
  return (
    <View className="flex-1 justify-center gap-6 px-6 pb-16">
      <View className="items-center gap-2">
        <Text accessibilityRole="header" className="text-center text-[22px] font-bold text-ink">
          {notFound ? "Trip not found" : "Couldn’t load your trip"}
        </Text>
        <Text className="text-center text-[16px] text-ink-tertiary">
          {notFound ? "It may have been deleted." : "Check your connection and try again."}
        </Text>
      </View>
      {notFound ? (
        <PrimaryButton label="Back to Home" onPress={onHome} />
      ) : (
        <PrimaryButton label="Retry" onPress={onRetry} />
      )}
    </View>
  );
}
