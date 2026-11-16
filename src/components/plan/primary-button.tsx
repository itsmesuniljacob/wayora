import { SymbolView } from "expo-symbols";
import { Pressable, Text } from "react-native";

export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  icon,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  icon?: "sparkles";
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`h-[48px] flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-85 ${
        disabled ? "opacity-40" : ""
      }`}
    >
      {icon ? <SymbolView name={icon} size={20} tintColor="#FFFFFF" /> : null}
      <Text className="text-[18px] font-bold text-white">{label}</Text>
    </Pressable>
  );
}
