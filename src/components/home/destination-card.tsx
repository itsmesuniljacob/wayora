import { Image, type ImageSource } from "expo-image";
import { SymbolView } from "expo-symbols";
import { Pressable, Text, View } from "react-native";

import "@/lib/interop";

const mapPin = require("../../../assets/images/map-pin.svg");

export type DestinationData = {
  name: string;
  country: string;
  rating: number;
  image: ImageSource;
};

export function DestinationCard({ destination }: { destination: DestinationData }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${destination.name}, ${destination.country}, rated ${destination.rating}`}
      className="h-[141px] w-[130px] overflow-hidden rounded-[20px] active:opacity-90"
    >
      <Image
        source={destination.image}
        contentFit="cover"
        className="absolute inset-0"
        accessibilityIgnoresInvertColors
      />
      <View
        pointerEvents="none"
        className="absolute inset-0"
        style={{
          backgroundImage:
            "linear-gradient(to bottom, rgba(0,0,0,0) 50%, rgba(0,0,0,0.65) 100%)",
        }}
      />
      <View className="absolute right-2 top-2 flex-row items-center gap-1 rounded-full bg-black/45 px-2 py-1">
        <SymbolView name="star.fill" size={12} tintColor="#FFB020" />
        <Text className="text-[13px] font-semibold text-white">
          {destination.rating.toFixed(1)}
        </Text>
      </View>
      <View className="absolute bottom-2.5 left-3 gap-0.5">
        <Text className="text-[17px] font-bold text-white">{destination.name}</Text>
        <View className="flex-row items-center gap-1">
          <Image source={mapPin} contentFit="contain" tintColor="#FFFFFF" className="h-[13px] w-[10px]" />
          <Text className="text-[12px] text-white">{destination.country}</Text>
        </View>
      </View>
    </Pressable>
  );
}
