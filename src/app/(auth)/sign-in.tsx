import { GlassView } from "expo-glass-effect";
import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useSocialAuth } from "@/hooks/use-social-auth";
import "@/lib/interop";

const bgImage = require("../../../assets/images/auth-bg.png");
const planeIcon = require("../../../assets/images/plane.svg");
const googleIcon = require("../../../assets/images/google-g.svg");

type AuthButtonProps = {
  label: string;
  tintColor?: string;
  textClassName: string;
  icon: ReactNode;
  loading?: boolean;
  disabled?: boolean;
  onPress: () => void;
};

function AuthButton({
  label,
  tintColor,
  textClassName,
  icon,
  loading,
  disabled,
  onPress,
}: AuthButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      disabled={disabled}
      onPress={onPress}
      className="h-[54px] active:opacity-80"
    >
      <GlassView
        glassEffectStyle="regular"
        tintColor={tintColor}
        className="h-full flex-row items-center justify-center gap-3 overflow-hidden rounded-full"
      >
        {loading ? <ActivityIndicator color={tintColor ? undefined : "#fff"} /> : icon}
        <Text className={`text-[16px] font-medium ${textClassName}`}>
          {label}
        </Text>
      </GlassView>
    </Pressable>
  );
}

export default function AuthScreen() {
  const insets = useSafeAreaInsets();
  const { signIn, pending } = useSocialAuth();

  return (
    <View className="flex-1 bg-[#0B1020]">
      <Image
        source={bgImage}
        contentFit="cover"
        contentPosition="top"
        className="absolute inset-0"
        accessibilityIgnoresInvertColors
      />
      <View
        pointerEvents="none"
        className="absolute inset-0"
        style={{
          backgroundImage:
            "linear-gradient(to bottom, rgba(11,16,32,0) 55%, rgba(11,16,32,0.55) 80%, rgba(11,16,32,0.92) 100%)",
        }}
      />

      <View className="items-center" style={{ paddingTop: insets.top + 49 }}>
        <View className="items-center">
          <Image
            source={planeIcon}
            contentFit="contain"
            className="absolute -top-[22px] right-[10px] h-[30px] w-[38px]"
          />
          <Text
            accessibilityRole="header"
            className="text-[52px] font-bold tracking-tight text-white"
          >
            Wayora
          </Text>
        </View>
        <Text className="mt-2.5 text-center text-[20px] leading-[24px] text-white">
          {"Plan your perfect trip\nin seconds."}
        </Text>
      </View>

      <View
        className="absolute inset-x-0 bottom-0 px-[30px]"
        style={{ paddingBottom: insets.bottom + 14 }}
      >
        <View className="gap-3">
          <AuthButton
            label="Continue with Apple"
            tintColor="rgba(10,12,24,0.85)"
            textClassName="text-white"
            icon={<SymbolView name="apple.logo" size={24} tintColor="#FFFFFF" />}
            loading={pending === "apple"}
            disabled={pending !== null}
            onPress={() => {
              void signIn("apple");
            }}
          />
          <AuthButton
            label="Continue with Google"
            tintColor="rgba(255,255,255,0.92)"
            textClassName="text-[#0B1020]"
            icon={<Image source={googleIcon} className="h-6 w-6" />}
            loading={pending === "google"}
            disabled={pending !== null}
            onPress={() => {
              void signIn("google");
            }}
          />
        </View>
        <Text className="mt-[30px] text-center text-[11px] leading-[15px] text-white/90">
          By continuing, you agree to our{"\n"}
          <Text className="text-link-blue underline">Terms of Service</Text> and{" "}
          <Text className="text-link-blue underline">Privacy Policy.</Text>
        </Text>
      </View>
    </View>
  );
}
