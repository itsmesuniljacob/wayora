import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BottomBar } from "@/components/plan/bottom-bar";
import { ChoicePill } from "@/components/plan/choice-pill";
import { type DateRange, DateRangeCalendar, startOfDay } from "@/components/plan/date-range-calendar";
import { PrimaryButton } from "@/components/plan/primary-button";
import { useThemeColor } from "@/hooks/use-theme-color";
import "@/lib/interop";

const mapPin = require("../../../../assets/images/map-pin.svg");

const BUDGETS = ["Budget", "Comfort", "Luxury"] as const;
const PACES = ["Relaxed", "Balanced", "Fast-paced"] as const;
const INTERESTS = [
  "Adventure",
  "Beaches",
  "Food & drink",
  "Culture",
  "Nature",
  "Nightlife",
  "Shopping",
  "History",
  "Relaxation",
  "Road trips",
] as const;

const cardShadow = { boxShadow: "0 4px 16px rgba(16, 24, 64, 0.06)" };

export default function PlanDetailsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const ink = useThemeColor("ink");
  const tertiary = useThemeColor("ink-tertiary");

  const [destination, setDestination] = useState("");
  const [dates, setDates] = useState<DateRange>(() => ({ start: startOfDay(new Date()) }));
  const [budget, setBudget] = useState<(typeof BUDGETS)[number]>("Comfort");
  const [travelers, setTravelers] = useState(2);
  const [interests, setInterests] = useState<string[]>([]);
  const [pace, setPace] = useState<(typeof PACES)[number]>("Balanced");

  const toggleInterest = (interest: string) =>
    setInterests((current) =>
      current.includes(interest) ? current.filter((i) => i !== interest) : [...current, interest],
    );

  const canGenerate = destination.trim().length > 0 && !!dates.start && !!dates.end;

  return (
    <View className="flex-1 bg-canvas">
      <View
        className="flex-row items-center justify-center px-5 pb-3"
        style={{ paddingTop: insets.top + 6 }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => router.back()}
          className="absolute bottom-3 left-5 h-[36px] w-[36px] items-center justify-center rounded-full bg-surface active:opacity-70"
        >
          <SymbolView name="chevron.left" size={16} weight="semibold" tintColor={ink} />
        </Pressable>
        <Text accessibilityRole="header" className="text-[22px] font-bold text-ink">
          Plan a trip
        </Text>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-7 px-5 pb-8 pt-2"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View className="flex-row items-start gap-3">
          <View className="h-[42px] w-[42px] items-center justify-center rounded-full bg-primary">
            <SymbolView name="sparkles" size={20} tintColor="#FFFFFF" />
          </View>
          <View
            className="flex-1 gap-1 rounded-[20px] border border-ink/5 bg-elevated px-4 py-3.5"
            style={cardShadow}
          >
            <Text className="text-[16px] font-bold text-ink">Hi! I’m your AI travel assistant.</Text>
            <Text className="text-[14px] leading-[19px] text-ink-tertiary">
              Tell me a few details and I’ll craft a day-by-day itinerary.
            </Text>
          </View>
        </View>

        <Section title="Where to?">
          <View
            className="h-[50px] flex-row items-center gap-3 rounded-[18px] border border-ink/5 bg-elevated px-4"
            style={cardShadow}
          >
            <Image source={mapPin} contentFit="contain" tintColor={ink} className="h-[18px] w-[15px]" />
            <TextInput
              value={destination}
              onChangeText={setDestination}
              placeholder="e.g. Tokyo, Japan"
              placeholderTextColor={tertiary}
              accessibilityLabel="Destination"
              className="flex-1 text-[17px] text-ink"
            />
          </View>
        </Section>

        <Section title="When?">
          <View className="rounded-[22px] border border-ink/5 bg-elevated p-4" style={cardShadow}>
            <DateRangeCalendar value={dates} onChange={setDates} />
          </View>
        </Section>

        <Section title="Budget (per person)">
          <View className="flex-row gap-2.5">
            {BUDGETS.map((b) => (
              <ChoicePill key={b} label={b} grow selected={budget === b} onPress={() => setBudget(b)} />
            ))}
          </View>
        </Section>

        <Section title="Travelers">
          <View
            className="h-[54px] flex-row items-center gap-3 rounded-[18px] border border-ink/5 bg-elevated pl-4 pr-2"
            style={cardShadow}
          >
            <SymbolView name="person.2" size={20} tintColor={ink} />
            <Text className="flex-1 text-[17px] font-semibold text-ink">
              {travelers} {travelers === 1 ? "traveler" : "travelers"}
            </Text>
            <StepperButton
              icon="minus"
              label="Remove traveler"
              tint={ink}
              disabled={travelers <= 1}
              onPress={() => setTravelers((t) => Math.max(1, t - 1))}
            />
            <StepperButton
              icon="plus"
              label="Add traveler"
              tint={ink}
              disabled={travelers >= 12}
              onPress={() => setTravelers((t) => Math.min(12, t + 1))}
            />
          </View>
        </Section>

        <Section title="Interests">
          <View className="flex-row flex-wrap gap-2.5">
            {INTERESTS.map((i) => (
              <ChoicePill
                key={i}
                label={i}
                selected={interests.includes(i)}
                onPress={() => toggleInterest(i)}
              />
            ))}
          </View>
        </Section>

        <Section title="Travel pace">
          <View className="flex-row gap-2.5">
            {PACES.map((p) => (
              <ChoicePill key={p} label={p} grow selected={pace === p} onPress={() => setPace(p)} />
            ))}
          </View>
        </Section>
      </ScrollView>

      <BottomBar>
        <PrimaryButton
          label="Generate My Trip"
          icon="sparkles"
          disabled={!canGenerate}
          // Wired up in the generation step.
          onPress={() => {}}
        />
      </BottomBar>
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-3">
      <Text accessibilityRole="header" className="text-[20px] font-bold text-ink">
        {title}
      </Text>
      {children}
    </View>
  );
}

function StepperButton({
  icon,
  label,
  onPress,
  tint,
  disabled,
}: {
  icon: "minus" | "plus";
  label: string;
  onPress: () => void;
  tint: string;
  disabled: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`h-[38px] w-[38px] items-center justify-center rounded-full bg-surface active:opacity-70 ${
        disabled ? "opacity-40" : ""
      }`}
    >
      <SymbolView name={icon} size={15} weight="semibold" tintColor={tint} />
    </Pressable>
  );
}
