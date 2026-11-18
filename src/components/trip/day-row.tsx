import { type SFSymbol, SymbolView } from "expo-symbols";
import * as WebBrowser from "expo-web-browser";
import { Pressable, Text, View } from "react-native";

import { TripPhoto } from "@/components/trip/trip-photo";
import { useThemeColor } from "@/hooks/use-theme-color";
import { formatDay } from "@/lib/format";
import type { ItemCategory, TripDayDto } from "@/shared/trip";

const CATEGORY_ICON: Record<ItemCategory, SFSymbol> = {
  sight: "building.columns",
  food: "fork.knife",
  activity: "figure.walk",
  transport: "tram.fill",
  other: "mappin",
};

const THUMB = { width: 104, height: 84 };
const cardShadow = { boxShadow: "0 4px 16px rgba(16, 24, 64, 0.06)" };

/** Collapsible day card: photo, "Day N", title, stop summary; expands to the timeline. */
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
  const tertiary = useThemeColor("ink-tertiary");
  const stops = day.items.filter((item) => item.category !== "transport");
  const preview = stops
    .slice(0, 3)
    .map((item) => item.title)
    .join(", ");

  return (
    <View className="overflow-hidden rounded-[20px] border border-ink/5 bg-elevated" style={cardShadow}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`Day ${day.dayIndex + 1}, ${day.title}, ${stops.length} stops`}
        onPress={onToggle}
        className="flex-row items-center active:opacity-80"
      >
        <TripPhoto photo={day.photo} {...THUMB} className="h-[84px] w-[104px]" />
        <View className="ml-3 rounded-full bg-primary/10 px-2.5 py-1">
          <Text className="text-[14px] font-bold text-primary">Day {day.dayIndex + 1}</Text>
        </View>
        <View className="flex-1 gap-0.5 px-3 py-2">
          <Text className="text-[15px] font-bold text-ink" numberOfLines={1}>
            {day.title}
          </Text>
          <Text className="text-[13px] text-ink-tertiary" numberOfLines={1}>
            {stops.length} {stops.length === 1 ? "stop" : "stops"}
            {preview ? ` · ${preview}` : ""}
          </Text>
        </View>
        <View className="pr-4">
          <SymbolView name={expanded ? "chevron.up" : "chevron.down"} size={14} weight="semibold" tintColor={tertiary} />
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
      <Text className="text-[13px] font-semibold text-ink-tertiary">{formatDay(day.date)}</Text>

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

      {day.photo ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => day.photo && WebBrowser.openBrowserAsync(day.photo.photoUrl)}
          className="self-start"
        >
          <Text className="text-[11px] text-ink-tertiary">Photo by {day.photo.photographer} on Unsplash</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
