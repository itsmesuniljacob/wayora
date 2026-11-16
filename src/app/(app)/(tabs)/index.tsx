import { useAuth, useUser } from "@clerk/expo";
import { Pressable, Text, View } from "react-native";

export default function HomeScreen() {
  const { signOut } = useAuth();
  const { user } = useUser();
  const name = user?.firstName ?? user?.username;

  return (
    <View className="flex-1 justify-center gap-8 bg-white px-6 dark:bg-black">
      <View className="gap-3">
        <Text
          accessibilityRole="header"
          className="text-[34px] font-bold text-black dark:text-white"
        >
          {name ? `Welcome, ${name} 👋` : "Welcome 👋"}
        </Text>
        <Text className="text-[18px] leading-[26px] text-black/70 dark:text-white/70">
          You&apos;re signed in. Let&apos;s plan your next adventure.
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Sign out"
        onPress={() => signOut()}
        className="self-start rounded-full bg-black px-6 py-3 active:opacity-80 dark:bg-white"
      >
        <Text className="text-[16px] font-medium text-white dark:text-black">
          Sign out
        </Text>
      </Pressable>
    </View>
  );
}
