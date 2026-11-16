import { SymbolView } from "expo-symbols";
import { Pressable, Text, View } from "react-native";

import { useThemeColor } from "@/hooks/use-theme-color";

export function SectionHeader({
  title,
  actionLabel,
  onActionPress,
}: {
  title: string;
  actionLabel?: string;
  onActionPress?: () => void;
}) {
  const primary = useThemeColor("primary");

  return (
    <View className="flex-row items-center justify-between">
      <Text accessibilityRole="header" className="text-[22px] font-bold text-ink">
        {title}
      </Text>
      {actionLabel ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          onPress={onActionPress}
          className="flex-row items-center gap-1 active:opacity-70"
        >
          <Text className="text-[16px] font-semibold text-primary">
            {actionLabel}
          </Text>
          <SymbolView name="arrow.right" size={14} weight="semibold" tintColor={primary} />
        </Pressable>
      ) : null}
    </View>
  );
}
