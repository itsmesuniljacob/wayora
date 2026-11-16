import { Text, View } from "react-native";

export function PlaceholderScreen({ title }: { title: string }) {
  return (
    <View className="flex-1 items-center justify-center bg-canvas">
      <Text accessibilityRole="header" className="text-title text-ink">
        {title}
      </Text>
    </View>
  );
}
