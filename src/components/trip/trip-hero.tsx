import { SymbolView } from "expo-symbols";
import * as WebBrowser from "expo-web-browser";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TripPhoto } from "@/components/trip/trip-photo";
import type { Photo } from "@/shared/trip";

export const HERO_HEIGHT = 340;

// Darkens the photo's top (for the buttons) and bottom (for the title).
const scrim = {
  backgroundImage:
    "linear-gradient(180deg, rgba(0,0,0,0.35) 0%, rgba(0,0,0,0) 30%, rgba(0,0,0,0) 45%, rgba(0,0,0,0.6) 100%)",
};

const textShadow = {
  textShadowColor: "rgba(0,0,0,0.4)",
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 6,
};

/** Cover photo with back/more buttons, location, title and the Unsplash credit. */
export function TripHero({
  photo,
  location,
  title,
  onBack,
  onMore,
}: {
  photo: Photo | null;
  location: string;
  title: string;
  onBack: () => void;
  onMore: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  return (
    <View style={{ height: HERO_HEIGHT + insets.top }}>
      <TripPhoto photo={photo} width={width} height={HERO_HEIGHT + insets.top} className="absolute inset-0" />
      <View className="absolute inset-0" style={scrim} pointerEvents="none" />

      <View className="flex-row justify-between px-5" style={{ paddingTop: insets.top + 8 }}>
        <CircleButton icon="chevron.left" label="Back" onPress={onBack} />
        <CircleButton icon="ellipsis" label="More options" onPress={onMore} />
      </View>

      {/* Bottom padding leaves room for the content sheet's rounded top. */}
      <View className="absolute inset-x-0 bottom-0 gap-1 px-6 pb-12">
        <View className="flex-row items-center gap-1.5">
          <SymbolView name="mappin.circle.fill" size={18} tintColor="#FFFFFF" />
          <Text className="text-[17px] font-medium text-white" style={textShadow}>
            {location}
          </Text>
        </View>
        <Text
          accessibilityRole="header"
          className="text-[34px] font-bold leading-[40px] text-white"
          style={textShadow}
          numberOfLines={2}
        >
          {title}
        </Text>
        {photo ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Photo by ${photo.photographer} on Unsplash`}
            onPress={() => WebBrowser.openBrowserAsync(photo.photoUrl)}
            hitSlop={8}
            className="self-start"
          >
            <Text className="text-[11px] text-white/80">
              Photo by {photo.photographer} on Unsplash
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function CircleButton({
  icon,
  label,
  onPress,
}: {
  icon: "chevron.left" | "ellipsis";
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="h-[44px] w-[44px] items-center justify-center rounded-full bg-white active:opacity-80"
      style={{ boxShadow: "0 4px 12px rgba(0,0,0,0.18)" }}
    >
      <SymbolView name={icon} size={18} weight="semibold" tintColor="#060810" />
    </Pressable>
  );
}
