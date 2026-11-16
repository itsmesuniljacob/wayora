import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { Pressable, Text, View } from "react-native";

import { useThemeColor } from "@/hooks/use-theme-color";
import "@/lib/interop";

const planeIcon = require("../../../assets/images/plane.svg");

export function HomeHeader({ name }: { name?: string | null }) {
  const ink = useThemeColor("ink");

  return (
    <View className="gap-1.5 px-6">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <Image
            source={planeIcon}
            contentFit="contain"
            className="h-[26px] w-[32px]"
            accessibilityIgnoresInvertColors
          />
          <Text className="text-[30px] font-bold tracking-tight text-ink">
            Wayora
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Notifications"
          className="active:opacity-70"
        >
          <View className="h-[38px] w-[38px] items-center justify-center rounded-full bg-surface">
            <SymbolView name="bell" size={19} tintColor={ink} />
            <View className="absolute right-[8px] top-[7px] h-[7px] w-[7px] rounded-full bg-error" />
          </View>
        </Pressable>
      </View>
      <Text
        accessibilityRole="header"
        className="mt-1 text-[34px] font-bold leading-[41px] text-ink"
      >
        {name ? `Hi ${name}` : "Hi there"}
      </Text>
      <Text className="text-[17px] text-ink-tertiary">
        Ready for your next adventure?
      </Text>
    </View>
  );
}
