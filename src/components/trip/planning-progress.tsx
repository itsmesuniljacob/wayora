import { Image } from "expo-image";
import { type SFSymbol, SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useThemeColor } from "@/hooks/use-theme-color";
import type { ProgressStep } from "@/shared/trip";

const illustration = require("../../../assets/trip/planning-illustration.png");

type Step = { label: string; icon: SFSymbol; tips: string[] };
export type StepIndex = 0 | 1 | 2;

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

export const STEP_INDEX: Record<ProgressStep, StepIndex> = {
  queued: 0,
  resolving_destination: 0,
  planning_trip: 0,
  building_days: 1,
  finalizing: 2,
};

export function PlanningProgress({ title, stepIndex, offline }: { title: string; stepIndex: StepIndex; offline: boolean }) {
  const primary = useThemeColor("primary");
  const tertiary = useThemeColor("ink-tertiary");
  const current = STEPS.at(stepIndex) ?? STEPS[0];
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // The illustration starts 14% down the screen, whatever the device's safe area.
  const top = Math.max(16, height * 0.14 - insets.top);

  return (
    <View className="flex-1 items-center" style={{ paddingTop: top }}>
      <FloatingIllustration />

      <View className="mt-[29px] items-center gap-1.5 px-6">
        <Text accessibilityRole="header" className="text-center text-[30px] font-bold text-ink">
          Planning your trip
        </Text>
        <Text className="text-center text-[19px] text-ink-tertiary">{title}</Text>
      </View>

      <View
        className="mt-[45px] flex-row items-start justify-center"
        accessible
        accessibilityLabel={`Step ${stepIndex + 1} of ${STEPS.length}: ${current.label}`}
      >
        {STEPS.map((step, i) => {
          const done = i < stepIndex;
          const active = i === stepIndex;
          return (
            <View key={step.label} className="flex-row items-start">
              {i > 0 ? (
                <View className={`mx-[13px] mt-[26px] h-[2px] w-[26px] ${i <= stepIndex ? "bg-primary" : "bg-ink/[0.06]"}`} />
              ) : null}
              <View className="w-[54px] items-center gap-2">
                {active ? <PulseRing /> : null}
                <View
                  className={`h-[54px] w-[54px] items-center justify-center rounded-full ${
                    active ? "bg-primary" : done ? "bg-primary/15" : "border border-ink/[0.06] bg-canvas"
                  }`}
                >
                  <SymbolView
                    name={done ? "checkmark" : step.icon}
                    size={27}
                    weight={done || active ? "semibold" : "light"}
                    tintColor={active ? "#FFFFFF" : done ? primary : tertiary}
                  />
                </View>
                <Text
                  className={`w-[112px] text-center text-[13px] leading-[18px] ${
                    active ? "font-semibold text-ink" : "text-ink-tertiary"
                  }`}
                >
                  {step.label}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      <View className="mt-[43px] px-6">
        {offline ? (
          <Text className="text-center text-[17px] font-medium text-primary-deep">Waiting for a connection…</Text>
        ) : (
          // Keyed by step so the rotation restarts at that step's first tip.
          <RotatingTip key={stepIndex} tips={current.tips} />
        )}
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

  const text = tips.at(tip);
  return (
    // Keyed by text so each new tip fades in (Reanimated honours Reduce Motion here).
    <Animated.View key={text} entering={FadeIn.duration(400)}>
      <Text accessibilityLiveRegion="polite" className="text-center text-[17px] font-medium text-primary-deep">
        {text}
      </Text>
    </Animated.View>
  );
}

// Gentle bob on the illustration. Transform-only, so it runs on the UI thread.
function FloatingIllustration() {
  const reduceMotion = useReducedMotion();
  const y = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    y.value = withRepeat(withTiming(-6, { duration: 2400, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => { cancelAnimation(y); };
  }, [reduceMotion, y]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));

  return (
    <Animated.View style={[{ width: "90%", aspectRatio: 1672 / 941 }, style]}>
      <Image source={illustration} contentFit="contain" accessible={false} style={{ flex: 1 }} />
    </Animated.View>
  );
}

// Soft ring that grows and fades behind the active step's circle.
function PulseRing() {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    progress.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }), -1, false);
    return () => { cancelAnimation(progress); };
  }, [reduceMotion, progress]);

  const style = useAnimatedStyle(() => ({
    opacity: 0.35 * (1 - progress.value),
    transform: [{ scale: 1 + progress.value * 0.35 }],
  }));

  if (reduceMotion) return null;
  return (
    <Animated.View pointerEvents="none" style={[{ position: "absolute", top: 0, width: 54, height: 54 }, style]}>
      <View className="flex-1 rounded-full bg-primary" />
    </Animated.View>
  );
}
