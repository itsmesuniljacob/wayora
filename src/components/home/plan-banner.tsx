import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { Pressable, Text, View } from "react-native";

import { useThemeColor } from "@/hooks/use-theme-color";
import "@/lib/interop";

const globe = require("../../../assets/home/globe.svg");

export function PlanBanner({ onPress }: { onPress?: () => void }) {
  const primary = useThemeColor("primary");

  return (
    <View
      className="h-[165px] overflow-hidden rounded-[24px]"
      style={{
        backgroundImage: "linear-gradient(120deg, #0A84FF 0%, #0062F0 100%)",
      }}
    >
      <Image
        source={globe}
        contentFit="contain"
        contentPosition="right"
        className="absolute bottom-0 right-0 top-0 w-[145px]"
        accessibilityIgnoresInvertColors
      />
      <View className="flex-1 justify-center gap-1.5 pl-[18px]">
        <View className="flex-row items-center gap-1.5">
          <SymbolView name="sparkles" size={16} tintColor="#FFFFFF" />
          <Text className="text-[15px] font-semibold text-white">
            AI Trip Planner
          </Text>
        </View>
        <Text className="text-[24px] font-bold text-white">
          Plan your next trip
        </Text>
        <Text className="w-[225px] text-[13.5px] leading-[19px] text-white">
          Tell us where and when — we’ll build the perfect itinerary for you.
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Get started"
          onPress={onPress}
          className="mt-2 h-[34px] flex-row items-center gap-1.5 self-start rounded-full bg-white px-4 active:opacity-80"
        >
          <Text className="text-[15px] font-semibold" style={{ color: primary }}>
            Get started
          </Text>
          <SymbolView name="arrow.right" size={13} weight="semibold" tintColor={primary} />
        </Pressable>
      </View>
    </View>
  );
}
