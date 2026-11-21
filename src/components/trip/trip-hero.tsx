import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import * as WebBrowser from "expo-web-browser";
import { ActivityIndicator, Pressable, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TripPhoto } from "@/components/trip/trip-photo";
import { useThemeColor } from "@/hooks/use-theme-color";
import "@/lib/interop";
import type { Photo } from "@/shared/trip";

/** Hero height as a share of the screen, measured from the top edge (it sits under the status bar). */
const HERO_SCREEN_SHARE = 0.4;

const mapPinFill = require("../../../assets/images/map-pin-fill.svg");
const wave = require("../../../assets/trip/hero-wave.svg");

// Darkens the photo's top (for the buttons) and bottom (for the title).
const scrim = {
  backgroundImage:
    "linear-gradient(180deg, rgba(0,0,0,0.25) 0%, rgba(0,0,0,0) 30%, rgba(0,0,0,0) 45%, rgba(10,16,48,0.55) 100%)",
};

const textShadow = {
  textShadowColor: "rgba(0,0,0,0.35)",
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 6,
};

/** Cover photo with back, change-cover and delete buttons, location, title, the Unsplash credit and a wave edge. */
export function TripHero({
  photo,
  customCoverUrl,
  onChangeCover,
  changingCover = false,
  location,
  title,
  onBack,
  onDelete,
  deleting = false,
}: {
  photo: Photo | null;
  /** The user's own cover (ImageKit); shown instead of `photo`, without the Unsplash credit. */
  customCoverUrl: string | null;
  onChangeCover: () => void;
  /** Shows a spinner in place of the camera button while a new cover uploads. */
  changingCover?: boolean;
  location: string;
  title: string;
  onBack: () => void;
  onDelete: () => void;
  /** Shows a spinner in place of the delete button while the trip is being deleted. */
  deleting?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { width, height: screenHeight } = useWindowDimensions();
  const canvas = useThemeColor("canvas");
  const height = Math.round(screenHeight * HERO_SCREEN_SHARE);

  return (
    <View style={{ height }}>
      <TripPhoto photo={photo} customUrl={customCoverUrl} width={width} height={height} className="absolute inset-0" />
      <View className="absolute inset-0" style={scrim} pointerEvents="none" />

      <View className="flex-row justify-between px-[13px]" style={{ paddingTop: insets.top + 2 }}>
        <CircleButton icon="chevron.left" label="Back" onPress={onBack} />
        <View className="flex-row gap-2.5">
          {changingCover ? (
            <ButtonSpinner label="Uploading cover photo" />
          ) : (
            <CircleButton icon="camera" label="Change cover photo" onPress={onChangeCover} />
          )}
          {deleting ? (
            <ButtonSpinner label="Deleting trip" />
          ) : (
            <CircleButton icon="trash" label="Delete trip" onPress={onDelete} tint="#FF3B30" />
          )}
        </View>
      </View>

      <View className="absolute inset-x-0 bottom-[34px] gap-0.5 px-[19px]">
        <View className="flex-row items-center gap-2">
          <Image source={mapPinFill} tintColor="#FFFFFF" contentFit="contain" className="h-[17px] w-[14px]" />
          <Text className="shrink text-[16px] font-medium text-white" style={textShadow} numberOfLines={1}>
            {location}
          </Text>
          <View className="flex-1" />
          {photo && !customCoverUrl ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`Photo by ${photo.photographer} on Unsplash`}
              onPress={() => WebBrowser.openBrowserAsync(photo.photoUrl)}
              hitSlop={8}
              className="shrink-0"
            >
              <Text className="text-[10px] text-white/75">
                Photo by {photo.photographer} on Unsplash
              </Text>
            </Pressable>
          ) : null}
        </View>
        <Text
          accessibilityRole="header"
          className="text-[28px] font-bold leading-[34px] text-white"
          style={textShadow}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {title}
        </Text>
      </View>

      <Image
        source={wave}
        tintColor={canvas}
        contentFit="fill"
        className="absolute inset-x-0 -bottom-px h-[44px]"
        accessibilityElementsHidden
      />
    </View>
  );
}

function ButtonSpinner({ label }: { label: string }) {
  return (
    <View className="h-[34px] w-[34px] items-center justify-center rounded-full bg-white">
      <ActivityIndicator accessibilityLabel={label} />
    </View>
  );
}

function CircleButton({
  icon,
  label,
  onPress,
  tint = "#060810",
}: {
  icon: "chevron.left" | "trash" | "camera";
  label: string;
  onPress: () => void;
  tint?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="h-[34px] w-[34px] items-center justify-center rounded-full bg-white active:opacity-80"
      style={{ boxShadow: "0 3px 10px rgba(0,0,0,0.15)" }}
    >
      <SymbolView name={icon} size={15} weight="semibold" tintColor={tint} />
    </Pressable>
  );
}
