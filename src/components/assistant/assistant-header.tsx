import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { Pressable, Text, View } from "react-native";

import { useThemeColor } from "@/hooks/use-theme-color";
import "@/lib/interop";

const genie = require("../../../assets/trip/genie.png");

export function AssistantHeader({ onClear }: { onClear?: () => void }) {
  const ink = useThemeColor("ink");

  return (
    <View className="flex-row items-center gap-3 border-b border-ink/5 px-4 pb-2 pt-2">
      <Image
        source={genie}
        contentFit="contain"
        className="h-[56px] w-[44px]"
        accessibilityIgnoresInvertColors
        accessible={false}
      />
      <View className="flex-1">
        <Text accessibilityRole="header" className="text-[19px] font-bold text-ink">
          Assistant
        </Text>
        <Text className="text-[13px] text-ink/70">Your AI travel companion</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Clear conversation"
        onPress={onClear}
        className="active:opacity-70"
      >
        <View className="h-[38px] w-[38px] items-center justify-center rounded-full bg-canvas">
          <SymbolView name="trash" size={18} tintColor={ink} />
        </View>
      </Pressable>
    </View>
  );
}
