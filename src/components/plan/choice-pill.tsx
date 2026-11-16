import { Pressable, Text } from "react-native";

export function ChoicePill({
  label,
  selected,
  onPress,
  grow = false,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  grow?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      className={`h-[36px] items-center justify-center rounded-full border px-4 active:opacity-80 ${
        grow ? "flex-1" : ""
      } ${selected ? "border-primary bg-primary" : "border-ink/10 bg-elevated"}`}
    >
      <Text
        className={`text-[15px] font-medium ${
          selected ? "font-semibold text-white" : "text-ink-secondary/80"
        }`}
      >
        {label}
      </Text>
    </Pressable>
  );
}
