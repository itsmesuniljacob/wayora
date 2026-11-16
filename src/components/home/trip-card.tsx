import { Image, type ImageSource } from "expo-image";
import { SymbolView } from "expo-symbols";
import { Pressable, Text, View } from "react-native";

import { useThemeColor } from "@/hooks/use-theme-color";
import "@/lib/interop";

const mapPin = require("../../../assets/images/map-pin.svg");

export type TripCardData = {
  title: string;
  location: string;
  days: number;
  costPerPerson: number;
  image: ImageSource;
};

export function TripCard({ trip }: { trip: TripCardData }) {
  const primary = useThemeColor("primary");
  const tertiary = useThemeColor("ink-tertiary");

  return (
    <View className="overflow-hidden rounded-[24px] border border-ink/10 bg-elevated">
      <View className="h-[145px]">
        <Image
          source={trip.image}
          contentFit="cover"
          className="absolute inset-0"
          accessibilityIgnoresInvertColors
        />
        <View
          pointerEvents="none"
          className="absolute inset-0"
          style={{
            backgroundImage:
              "linear-gradient(to bottom, rgba(0,0,0,0) 45%, rgba(0,0,0,0.65) 100%)",
          }}
        />
        <View className="absolute right-[10px] top-[10px] flex-row items-center gap-1.5 rounded-full bg-black/45 px-3 py-1.5">
          <SymbolView name="calendar" size={14} tintColor="#FFFFFF" />
          <Text className="text-[14px] font-semibold text-white">
            {trip.days} days
          </Text>
        </View>
        <View className="absolute bottom-3 left-4 gap-0.5">
          <Text className="text-[24px] font-bold text-white">{trip.title}</Text>
          <View className="flex-row items-center gap-1.5">
            <Image source={mapPin} contentFit="contain" tintColor="#FFFFFF" className="h-[16px] w-[13px]" />
            <Text className="text-[15px] text-white">{trip.location}</Text>
          </View>
        </View>
      </View>
      <View className="h-[42px] flex-row items-center">
        <View className="flex-1 flex-row items-center gap-2.5 pl-4">
          <SymbolView name="wallet.bifold" size={18} tintColor={tertiary} />
          <Text className="text-[16px] text-ink-tertiary">
            Est. ${trip.costPerPerson} / person
          </Text>
        </View>
        <View className="h-6 w-px bg-ink/10" />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`View ${trip.title}`}
          className="w-[120px] flex-row items-center justify-center gap-1.5 active:opacity-70"
        >
          <Text className="text-[16px] font-semibold text-primary">View</Text>
          <SymbolView name="arrow.right" size={14} weight="semibold" tintColor={primary} />
        </Pressable>
      </View>
    </View>
  );
}
