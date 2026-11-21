import { type SFSymbol, SymbolView } from "expo-symbols";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PrimaryButton } from "@/components/plan/primary-button";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useConfirmDeleteTrip } from "@/hooks/use-confirm-delete-trip";
import { useTrip } from "@/hooks/use-trips";
import { ApiRequestError } from "@/lib/api";
import { tripPlaceLabel } from "@/lib/format";
import type { ProgressStep } from "@/shared/trip";

type Step = { label: string; icon: SFSymbol; tips: string[] };
type StepIndex = 0 | 1 | 2;

const STEPS: [Step, Step, Step] = [
  {
    label: "Discovering places",
    icon: "magnifyingglass",
    tips: ["Scouting the best neighborhoods…", "Finding places that match your interests…", "Checking hotels and restaurants…"],
  },
  {
    label: "Organizing itinerary",
    icon: "map",
    tips: ["Planning each day’s route…", "Balancing sights, food and downtime…", "Estimating costs…"],
  },
  {
    label: "Finalizing recommendations",
    icon: "sparkles",
    tips: ["Adding the finishing touches…", "Almost there…"],
  },
];

const STEP_INDEX: Record<ProgressStep, StepIndex> = {
  queued: 0,
  resolving_destination: 0,
  planning_trip: 0,
  building_days: 1,
  finalizing: 2,
};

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

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  return (
    <View className="flex-1 bg-elevated" style={{ paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 16) }}>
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
        <Progress
          title={`${trip.data.days} ${trip.data.days === 1 ? "day" : "days"} in ${tripPlaceLabel(trip.data)}`}
          stepIndex={STEP_INDEX[trip.data.progressStep]}
          offline={trip.isError}
        />
      )}
    </View>
  );
}

function Progress({ title, stepIndex, offline }: { title: string; stepIndex: StepIndex; offline: boolean }) {
  const primary = useThemeColor("primary");
  const tertiary = useThemeColor("ink-tertiary");

  return (
    <View className="flex-1 items-center justify-center gap-10 px-6 pb-16">
      <View className="h-[180px] w-[180px] items-center justify-center rounded-full bg-primary/10">
        <View className="h-[120px] w-[120px] items-center justify-center rounded-full bg-primary/15">
          <SymbolView name="globe.americas.fill" size={64} tintColor={primary} />
        </View>
      </View>

      <View className="items-center gap-2">
        <Text accessibilityRole="header" className="text-center text-[30px] font-bold text-ink">
          Planning your trip
        </Text>
        <Text className="text-center text-[18px] text-ink-tertiary">{title}</Text>
      </View>

      <View
        className="w-full flex-row items-start justify-center"
        accessible
        accessibilityLabel={`Step ${stepIndex + 1} of ${STEPS.length}: ${STEPS[stepIndex].label}`}
      >
        {STEPS.map((step, i) => {
          const done = i < stepIndex;
          const active = i === stepIndex;
          return (
            <View key={step.label} className="flex-1 items-center gap-2.5">
              <View className="w-full flex-row items-center">
                <View className={`h-[2px] flex-1 ${i === 0 ? "" : i <= stepIndex ? "bg-primary" : "bg-ink/10"}`} />
                <View
                  className={`h-[64px] w-[64px] items-center justify-center rounded-full ${
                    active ? "bg-primary" : done ? "bg-primary/15" : "border border-ink/10 bg-surface"
                  }`}
                >
                  <SymbolView
                    name={done ? "checkmark" : step.icon}
                    size={26}
                    weight={done ? "bold" : "regular"}
                    tintColor={active ? "#FFFFFF" : done ? primary : tertiary}
                  />
                </View>
                <View
                  className={`h-[2px] flex-1 ${i === STEPS.length - 1 ? "" : i < stepIndex ? "bg-primary" : "bg-ink/10"}`}
                />
              </View>
              <Text
                className={`px-1 text-center text-[14px] leading-[18px] ${
                  active ? "font-semibold text-ink" : "text-ink-tertiary"
                }`}
              >
                {step.label}
              </Text>
            </View>
          );
        })}
      </View>

      <View className="items-center gap-3">
        {offline ? (
          <Text className="text-center text-[17px] font-medium text-primary">Waiting for a connection…</Text>
        ) : (
          // Keyed by step so the rotation restarts at that step's first tip.
          <RotatingTip key={stepIndex} tips={STEPS[stepIndex].tips} />
        )}
        <Text className="text-center text-[14px] leading-[19px] text-ink-tertiary">
          You can leave this screen. We’ll keep planning, and your trip will be in Trips when it’s ready.
        </Text>
      </View>
    </View>
  );
}

function RotatingTip({ tips }: { tips: string[] }) {
  const [tip, setTip] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => { setTip((t) => (t + 1) % tips.length); }, 3500);
    return () => { clearInterval(timer); };
  }, [tips]);

  return (
    <Text accessibilityLiveRegion="polite" className="text-center text-[17px] font-medium text-primary">
      {tips.at(tip)}
    </Text>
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
