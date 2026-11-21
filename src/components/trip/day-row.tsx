import { type SFSymbol, SymbolView } from "expo-symbols";
import { Pressable, Text, View } from "react-native";

import { useThemeColor } from "@/hooks/use-theme-color";
import { formatDay, fromIsoDate } from "@/lib/format";
import type { ItemCategory, TripDayDto } from "@/shared/trip";

const CATEGORY_ICON: Record<ItemCategory, SFSymbol> = {
  sight: "building.columns",
  food: "fork.knife",
  activity: "figure.walk",
  transport: "tram.fill",
  other: "mappin",
};

/** "Thu 26" for the day badge. */
const badgeDate = (isoDate: string) => {
  const d = fromIsoDate(isoDate);
  return `${d.toLocaleDateString(undefined, { weekday: "short" })} ${d.getDate()}`;
};

/** Collapsible day card: "Day N" + date badge, title, stop summary; expands to the timeline. */
export function DayRow({
  day,
  expanded,
  highlightedItemId,
  money,
  onToggle,
}: {
  day: TripDayDto;
  expanded: boolean;
  highlightedItemId: string | null;
  money: (n: number) => string;
  onToggle: () => void;
}) {
  const ink = useThemeColor("ink");
  const stops = day.items.filter((item) => item.category !== "transport");
  const preview = stops
    .slice(0, 3)
    .map((item) => item.title)
    .join(", ");

  return (
    <View className="overflow-hidden rounded-[14px] border border-primary-deep/5 bg-primary-deep/[0.06]">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`Day ${day.dayIndex + 1}, ${formatDay(day.date)}, ${day.title}, ${stops.length} stops`}
        onPress={onToggle}
        className="min-h-[64px] flex-row items-center py-2 pl-2 active:opacity-80"
      >
        <View
          className="h-[48px] min-w-[56px] items-center justify-center rounded-[12px] bg-primary px-2"
          style={{ boxShadow: "0 2px 6px rgba(10, 132, 255, 0.25)" }}
        >
          <Text className="text-[14px] font-bold text-white">Day {day.dayIndex + 1}</Text>
          <Text className="text-[11px] font-medium text-white/85">{badgeDate(day.date)}</Text>
        </View>
        <View className="flex-1 gap-0.5 pl-3 pr-2">
          <Text className="text-[14px] font-bold text-ink" numberOfLines={1}>
            {day.title}
          </Text>
          <Text className="text-[12px] text-ink-secondary/70" numberOfLines={1}>
            {stops.length} {stops.length === 1 ? "stop" : "stops"}
            {preview ? `  •  ${preview}` : ""}
          </Text>
        </View>
        <View className="pr-3.5">
          <SymbolView name={expanded ? "chevron.up" : "chevron.down"} size={13} weight="semibold" tintColor={ink} />
        </View>
      </Pressable>

      {expanded ? <DayTimeline day={day} highlightedItemId={highlightedItemId} money={money} /> : null}
    </View>
  );
}

function DayTimeline({
  day,
  highlightedItemId,
  money,
}: {
  day: TripDayDto;
  highlightedItemId: string | null;
  money: (n: number) => string;
}) {
  const primary = useThemeColor("primary");
  return (
    <View className="gap-3 border-t border-ink/5 px-4 pb-4 pt-3.5">
      {day.items.map((item, i) => {
        const highlighted = item.id === highlightedItemId;
        return (
          <View
            key={item.id}
            className={`flex-row gap-3 rounded-[14px] ${highlighted ? "-mx-2 bg-primary/10 px-2 py-1.5" : ""}`}
          >
            <View className="items-center gap-1">
              <View className="h-[28px] w-[28px] items-center justify-center rounded-full bg-primary">
                <Text className="text-[13px] font-bold text-white">{i + 1}</Text>
              </View>
              <SymbolView name={CATEGORY_ICON[item.category]} size={13} tintColor={primary} />
            </View>
            <View className="flex-1 gap-0.5">
              <View className="flex-row items-baseline gap-2">
                {item.time ? <Text className="text-[13px] font-semibold text-ink-tertiary">{item.time}</Text> : null}
                <Text className="flex-1 text-[15px] font-semibold text-ink">{item.title}</Text>
                {item.estCost ? <Text className="text-[14px] text-ink-secondary">{money(item.estCost)}</Text> : null}
              </View>
              {item.description ? (
                <Text className="text-[14px] leading-[19px] text-ink-tertiary">{item.description}</Text>
              ) : null}
            </View>
          </View>
        );
      })}

      <View className="flex-row justify-between border-t border-ink/5 pt-2.5">
        <Text className="text-[14px] text-ink-tertiary">Day total</Text>
        <Text className="text-[14px] font-semibold text-ink">{money(day.total)}</Text>
      </View>
    </View>
  );
}
