import { useAuth } from "@clerk/expo";
import { Pressable, Text, View } from "react-native";

export default function ProfileScreen() {
  const { signOut } = useAuth();

  return (
    <View className="flex-1 items-center justify-center gap-6 bg-canvas">
      <Text accessibilityRole="header" className="text-title text-ink">
        Profile
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Sign out"
        onPress={() => signOut()}
        className="rounded-full bg-ink px-6 py-3 active:opacity-80"
      >
        <Text className="text-body font-medium text-canvas">Sign out</Text>
      </Pressable>
    </View>
  );
}
