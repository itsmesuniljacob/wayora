import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { useThemeColor } from "@/hooks/use-theme-color";

export type DateRange = { start?: Date; end?: Date };

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const sameDay = (a?: Date, b?: Date) => !!a && !!b && a.getTime() === b.getTime();

export function DateRangeCalendar({
  value,
  onChange,
}: {
  value: DateRange;
  onChange: (range: DateRange) => void;
}) {
  const ink = useThemeColor("ink");
  const tertiary = useThemeColor("ink-tertiary");
  const today = startOfDay(new Date());
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));

  const year = month.getFullYear();
  const m = month.getMonth();
  const leading = new Date(year, m, 1).getDay();
  const count = new Date(year, m + 1, 0).getDate();
  const cells: (Date | null)[] = [
    ...Array.from({ length: leading }, () => null),
    ...Array.from({ length: count }, (_, i) => new Date(year, m, i + 1)),
  ];
  const canGoBack = month > new Date(today.getFullYear(), today.getMonth(), 1);
  const title = month.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  const select = (day: Date) => {
    const { start, end } = value;
    if (!start || end || day < start) onChange({ start: day });
    else onChange({ start, end: day });
  };

  return (
    <View className="gap-3">
      <View className="flex-row items-center gap-2.5">
        <SymbolView name="calendar" size={18} tintColor={tertiary} />
        <Text className="text-[15px] font-medium text-ink-tertiary">Select your dates</Text>
      </View>

      <View className="flex-row items-center justify-between">
        <MonthButton
          icon="chevron.left"
          label="Previous month"
          disabled={!canGoBack}
          tint={ink}
          onPress={() => { setMonth(new Date(year, m - 1, 1)); }}
        />
        <Text className="text-[18px] font-bold text-ink">{title}</Text>
        <MonthButton
          icon="chevron.right"
          label="Next month"
          tint={ink}
          onPress={() => { setMonth(new Date(year, m + 1, 1)); }}
        />
      </View>

      <View className="flex-row">
        {WEEKDAYS.map((d, i) => (
          <Text key={i} className="w-[14.2857%] text-center text-[12px] font-semibold text-ink-tertiary">
            {d}
          </Text>
        ))}
      </View>

      <View className="flex-row flex-wrap">
        {cells.map((day, i) => {
          if (!day) return <View key={`blank-${i}`} className="h-[42px] w-[14.2857%]" />;
          const past = day < today;
          const isStart = sameDay(day, value.start);
          const isEnd = sameDay(day, value.end);
          const between = !!value.start && !!value.end && day > value.start && day < value.end;
          const hasRange = !!value.start && !!value.end;

          return (
            <Pressable
              key={day.getDate()}
              accessibilityRole="button"
              accessibilityLabel={day.toDateString()}
              accessibilityState={{ disabled: past, selected: isStart || isEnd }}
              disabled={past}
              onPress={() => { select(day); }}              className="h-[42px] w-[14.2857%] items-center justify-center"
            >
              {between ? <View className="absolute inset-x-0 inset-y-[2px] bg-primary/15" /> : null}
              {isStart && hasRange ? (
                <View className="absolute inset-y-[2px] left-1/2 right-0 bg-primary/15" />
              ) : null}
              {isEnd ? <View className="absolute inset-y-[2px] left-0 right-1/2 bg-primary/15" /> : null}
              <View
                className={`h-[38px] w-[38px] items-center justify-center rounded-full ${
                  isStart || isEnd ? "bg-primary" : ""
                }`}
              >
                <Text
                  className={`text-[16px] ${
                    isStart || isEnd
                      ? "font-bold text-white"
                      : between
                        ? "font-bold text-primary"
                        : past
                          ? "text-ink-tertiary"
                          : "font-semibold text-ink"
                  }`}
                >
                  {day.getDate()}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function MonthButton({
  icon,
  label,
  onPress,
  tint,
  disabled = false,
}: {
  icon: "chevron.left" | "chevron.right";
  label: string;
  onPress: () => void;
  tint: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`h-[34px] w-[34px] items-center justify-center rounded-full bg-surface active:opacity-70 ${
        disabled ? "opacity-40" : ""
      }`}
    >
      <SymbolView name={icon} size={14} weight="semibold" tintColor={tint} />
    </Pressable>
  );
}
