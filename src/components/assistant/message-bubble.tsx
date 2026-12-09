import { SymbolView } from "expo-symbols";
import { type ReactNode, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { useThemeColor } from "@/hooks/use-theme-color";

export function AssistantBubble({ children }: { children: ReactNode }) {
  return (
    <View className="self-start rounded-[20px] bg-canvas px-[15px] py-[11px]">
      {children}
    </View>
  );
}

export function AssistantText({ children }: { children: ReactNode }) {
  return (
    <Text selectable className="text-[14px] leading-[19px] text-ink">
      {children}
    </Text>
  );
}

export function UserBubble({ text }: { text: string }) {
  return (
    // 18 keeps a one-line message a pill without turning longer ones into ovals.
    <View className="max-w-[85%] self-end rounded-[18px] bg-primary px-[14px] py-[8px]">
      <Text selectable className="text-[14px] leading-[19px] text-white">
        {text}
      </Text>
    </View>
  );
}

/** The reply as it streams in, followed by a blinking cursor. */
export function StreamingBubble({ text }: { text: string }) {
  const [cursorOn, setCursorOn] = useState(true);

  useEffect(() => {
    const timer = setInterval(() => setCursorOn((on) => !on), 500);
    return () => clearInterval(timer);
  }, []);

  return (
    <View
      className="self-start rounded-[20px] bg-canvas px-[15px] py-[11px]"
      accessible
      accessibilityLabel={text ? text : "The assistant is replying"}
    >
      <Text className="text-[14px] leading-[19px] text-ink">
        {text}
        <Text className={cursorOn ? "text-primary" : "text-transparent"}>▍</Text>
      </Text>
    </View>
  );
}

export function ErrorNotice({
  message,
  offline,
  onRetry,
}: {
  message: string;
  offline: boolean;
  onRetry?: () => void;
}) {
  const error = useThemeColor("error");

  return (
    <View className="flex-row items-center gap-2.5 self-stretch rounded-[16px] border border-error/20 bg-error/5 px-3.5 py-2.5">
      <SymbolView name={offline ? "wifi.slash" : "exclamationmark.circle"} size={17} tintColor={error} />
      <Text accessibilityRole="alert" className="flex-1 text-[13px] leading-[17px] text-ink">
        {message}
      </Text>
      {onRetry ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Try sending again"
          onPress={onRetry}
          hitSlop={8}
          className="active:opacity-70"
        >
          <Text className="text-[13px] font-semibold text-primary">Try again</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
