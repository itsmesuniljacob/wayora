import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { useLocalSearchParams, useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BottomBar } from "@/components/plan/bottom-bar";
import { ChoicePill } from "@/components/plan/choice-pill";
import { type DateRange, DateRangeCalendar, startOfDay } from "@/components/plan/date-range-calendar";
import { PrimaryButton } from "@/components/plan/primary-button";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useCreateTrip, useMe } from "@/hooks/use-trips";
import { ApiRequestError } from "@/lib/api";
import "@/lib/interop";
import {
  type BudgetTier,
  INTERESTS,
  MAX_INTERESTS,
  MAX_NOTES_LENGTH,
  MAX_TRAVELERS,
  type Pace,
  type TravelerType,
  toIsoDate,
  type TripInput,
  tripInputSchema,
  type Usage,
} from "@/shared/trip";

const mapPin = require("../../../../assets/images/map-pin.svg");

const BUDGETS: { value: BudgetTier; label: string }[] = [
  { value: "budget", label: "Budget" },
  { value: "comfort", label: "Comfort" },
  { value: "luxury", label: "Luxury" },
];
const PACES: { value: Pace; label: string }[] = [
  { value: "relaxed", label: "Relaxed" },
  { value: "balanced", label: "Balanced" },
  { value: "fast", label: "Fast-paced" },
];
const TRAVELER_TYPES: { value: TravelerType; label: string }[] = [
  { value: "solo", label: "Solo" },
  { value: "couple", label: "Couple" },
  { value: "family", label: "Family" },
  { value: "friends", label: "Friends" },
];

const cardShadow = { boxShadow: "0 4px 16px rgba(16, 24, 64, 0.06)" };

type FieldErrors = Partial<Record<"destination" | "dates" | "interests" | "notes" | "form", string>>;

/** Local Date from YYYY-MM-DD. */
const fromIsoDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

/** Reads "Use these inputs again" / "Try again" values passed as `?prefill=<json>`. */
function readPrefill(raw: string | undefined): Partial<TripInput> {
  if (!raw) return {};
  try {
    const result = tripInputSchema.safeParse(JSON.parse(raw));
    return result.success ? result.data : {};
  } catch {
    return {};
  }
}

function initialDates(prefill: Partial<TripInput>): DateRange {
  const today = startOfDay(new Date());
  if (prefill.startDate && prefill.endDate) {
    const start = fromIsoDate(prefill.startDate);
    // Past dates can't be reused; keep the default (today) instead.
    if (start >= today) return { start, end: fromIsoDate(prefill.endDate) };
  }
  return { start: today };
}

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

export default function PlanDetailsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const ink = useThemeColor("ink");
  const tertiary = useThemeColor("ink-tertiary");
  const { prefill: prefillParam } = useLocalSearchParams<{ prefill?: string }>();
  const [prefill] = useState(() => readPrefill(prefillParam));

  const [destination, setDestination] = useState(prefill.destination ?? "");
  const [dates, setDates] = useState<DateRange>(() => initialDates(prefill));
  const [budget, setBudget] = useState<BudgetTier>(prefill.budgetTier ?? "comfort");
  const [travelers, setTravelers] = useState(prefill.travelers ?? 2);
  const [travelerType, setTravelerType] = useState<TravelerType>(prefill.travelerType ?? "couple");
  const [interests, setInterests] = useState<string[]>(prefill.interests ?? []);
  const [pace, setPace] = useState<Pace>(prefill.pace ?? "balanced");
  const [notes, setNotes] = useState(prefill.notes ?? "");
  const [errors, setErrors] = useState<FieldErrors>({});

  const me = useMe();
  const createTrip = useCreateTrip();

  const clearError = (key: keyof FieldErrors) =>
    { setErrors((current) => (current[key] || current.form ? { ...current, [key]: undefined, form: undefined } : current)); };

  const toggleInterest = (interest: string) => {
    clearError("interests");
    if (!interests.includes(interest) && interests.length >= MAX_INTERESTS) {
      setErrors((current) => ({ ...current, interests: `Pick up to ${MAX_INTERESTS} interests` }));
      return;
    }
    setInterests((current) =>
      current.includes(interest) ? current.filter((i) => i !== interest) : [...current, interest],
    );
  };

  const changeTravelers = (next: number) => {
    setTravelers(next);
    if (next === 1) setTravelerType("solo");
    else if (travelerType === "solo") setTravelerType(next === 2 ? "couple" : "friends");
  };

  const chooseTravelerType = (type: TravelerType) => {
    setTravelerType(type);
    if (type === "solo") setTravelers(1);
    else if (travelers === 1) setTravelers(2);
  };

  const usage = me.data?.usage;
  const blocked = !!usage && (usage.inFlight || usage.remaining === 0);
  const canGenerate =
    destination.trim().length > 0 && !!dates.start && !!dates.end && !createTrip.isPending && !blocked;

  const submit = () => {
    if (!dates.start || !dates.end) return;
    const result = tripInputSchema.safeParse({
      destination,
      startDate: toIsoDate(dates.start),
      endDate: toIsoDate(dates.end),
      travelers,
      travelerType,
      interests,
      budgetTier: budget,
      pace,
      notes: notes.trim() || undefined,
    });

    if (!result.success) {
      const next: FieldErrors = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0];
        const key: keyof FieldErrors =
          field === "startDate" || field === "endDate"
            ? "dates"
            : field === "destination" || field === "interests" || field === "notes"
              ? field
              : "form";
        next[key] ??= issue.message;
      }
      setErrors(next);
      return;
    }

    setErrors({});
    createTrip.mutate(result.data, {
      onSuccess: ({ tripId }) => router.replace(`/trips/${tripId}/generating`),
      onError: (error) => {
        if (!(error instanceof ApiRequestError) || error.status === 0) {
          Alert.alert("Couldn't reach Wayora", "Check your connection and try again.");
          return;
        }
        const fields = error.body?.fields;
        if (error.status === 422 && fields) {
          setErrors({
            destination: fields.destination,
            dates: fields.startDate ?? fields.endDate,
            interests: fields.interests,
            notes: fields.notes,
            form: Object.keys(fields).length ? undefined : error.message,
          });
          return;
        }
        setErrors({ form: error.message });
      },
    });
  };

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
        automaticallyAdjustKeyboardInsets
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

        <Section title="Where to?" error={errors.destination}>
          <View
            className={`h-[50px] flex-row items-center gap-3 rounded-[18px] border bg-elevated px-4 ${
              errors.destination ? "border-error" : "border-ink/5"
            }`}
            style={cardShadow}
          >
            <Image source={mapPin} contentFit="contain" tintColor={ink} className="h-[18px] w-[15px]" />
            <TextInput
              value={destination}
              onChangeText={(text) => {
                setDestination(text);
                clearError("destination");
              }}
              placeholder="e.g. Tokyo, Japan"
              placeholderTextColor={tertiary}
              accessibilityLabel="Destination"
              maxLength={100}
              returnKeyType="done"
              className="flex-1 text-[17px] text-ink"
            />
          </View>
        </Section>

        <Section title="When?" error={errors.dates}>
          <View className="rounded-[22px] border border-ink/5 bg-elevated p-4" style={cardShadow}>
            <DateRangeCalendar
              value={dates}
              onChange={(range) => {
                setDates(range);
                clearError("dates");
              }}
            />
          </View>
        </Section>

        <Section title="Budget (per person)">
          <View className="flex-row gap-2.5">
            {BUDGETS.map((b) => (
              <ChoicePill
                key={b.value}
                label={b.label}
                grow
                selected={budget === b.value}
                onPress={() => { setBudget(b.value); }}
              />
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
              onPress={() => { changeTravelers(Math.max(1, travelers - 1)); }}
            />
            <StepperButton
              icon="plus"
              label="Add traveler"
              tint={ink}
              disabled={travelers >= MAX_TRAVELERS}
              onPress={() => { changeTravelers(Math.min(MAX_TRAVELERS, travelers + 1)); }}
            />
          </View>
          <View className="flex-row gap-2.5">
            {TRAVELER_TYPES.map((t) => (
              <ChoicePill
                key={t.value}
                label={t.label}
                grow
                selected={travelerType === t.value}
                onPress={() => { chooseTravelerType(t.value); }}
              />
            ))}
          </View>
        </Section>

        <Section title="Interests" hint={`Up to ${MAX_INTERESTS}`} error={errors.interests}>
          <View className="flex-row flex-wrap gap-2.5">
            {INTERESTS.map((i) => (
              <ChoicePill
                key={i}
                label={i}
                selected={interests.includes(i)}
                onPress={() => { toggleInterest(i); }}
              />
            ))}
          </View>
        </Section>

        <Section title="Travel pace">
          <View className="flex-row gap-2.5">
            {PACES.map((p) => (
              <ChoicePill
                key={p.value}
                label={p.label}
                grow
                selected={pace === p.value}
                onPress={() => { setPace(p.value); }}
              />
            ))}
          </View>
        </Section>

        <Section title="Anything else?" hint="Optional" error={errors.notes}>
          <View
            className={`gap-1 rounded-[18px] border bg-elevated px-4 py-3 ${
              errors.notes ? "border-error" : "border-ink/5"
            }`}
            style={cardShadow}
          >
            <TextInput
              value={notes}
              onChangeText={(text) => {
                setNotes(text);
                clearError("notes");
              }}
              placeholder="e.g. vegetarian, traveling with a toddler, no early mornings"
              placeholderTextColor={tertiary}
              accessibilityLabel="Notes for your trip"
              multiline
              maxLength={MAX_NOTES_LENGTH}
              className="min-h-[72px] text-[16px] leading-[21px] text-ink"
              textAlignVertical="top"
            />
            <Text className="self-end text-[12px] text-ink-tertiary">
              {notes.length}/{MAX_NOTES_LENGTH}
            </Text>
          </View>
        </Section>
      </ScrollView>

      <BottomBar>
        <View className="gap-2.5">
          {errors.form ? (
            <Text accessibilityLiveRegion="polite" className="text-center text-[14px] text-error">
              {errors.form}
            </Text>
          ) : (
            <UsageNote usage={usage} />
          )}
          {createTrip.isPending ? (
            <View
              accessibilityLabel="Starting your trip"
              className="h-[48px] flex-row items-center justify-center gap-2 rounded-full bg-primary"
            >
              <ActivityIndicator color="#FFFFFF" />
              <Text className="text-[18px] font-bold text-white">Starting…</Text>
            </View>
          ) : (
            <PrimaryButton label="Generate My Trip" icon="sparkles" disabled={!canGenerate} onPress={submit} />
          )}
        </View>
      </BottomBar>
    </View>
  );
}

function UsageNote({ usage }: { usage: Usage | undefined }) {
  if (!usage) return null;
  let text: string;
  let tone = "text-ink-tertiary";
  if (usage.inFlight) {
    text = "A trip is already being planned. You can start another when it’s done.";
    tone = "text-warning";
  } else if (usage.remaining === 0) {
    text = usage.resetAt
      ? `You’ve used today’s ${usage.limit} trips. Next one available at ${timeOf(usage.resetAt)}.`
      : `You’ve used today’s ${usage.limit} trips.`;
    tone = "text-warning";
  } else {
    text = `${usage.remaining} of ${usage.limit} trips left today`;
  }
  return <Text className={`text-center text-[13px] ${tone}`}>{text}</Text>;
}

function Section({
  title,
  hint,
  error,
  children,
}: {
  title: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <View className="gap-3">
      <View className="flex-row items-baseline justify-between">
        <Text accessibilityRole="header" className="text-[20px] font-bold text-ink">
          {title}
        </Text>
        {hint ? <Text className="text-[13px] text-ink-tertiary">{hint}</Text> : null}
      </View>
      {children}
      {error ? (
        <Text accessibilityLiveRegion="polite" className="-mt-1 text-[14px] text-error">
          {error}
        </Text>
      ) : null}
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
