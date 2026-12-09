import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";

import { useThemeColor } from "@/hooks/use-theme-color";
import { ASSISTANT_MESSAGE_MAX } from "@/shared/assistant";

export function Composer({
  bottomInset,
  busy,
  onSend,
}: {
  bottomInset: number;
  /** While a reply is on its way, typing is allowed but sending isn't. */
  busy: boolean;
  onSend: (text: string) => void;
}) {
  const [text, setText] = useState("");
  const ink = useThemeColor("ink");
  const placeholder = useThemeColor("ink-tertiary");
  const canSend = !busy && text.trim().length > 0;

  const submit = () => {
    if (!canSend) return;
    onSend(text.trim());
    setText("");
  };

  return (
    <View
      className="flex-row items-end gap-[9px] border-t border-ink/5 bg-elevated px-4 pt-2"
      style={{ paddingBottom: bottomInset }}
    >
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="Ask me anything about travel..."
        placeholderTextColor={placeholder}
        accessibilityLabel="Message the assistant"
        multiline
        maxLength={ASSISTANT_MESSAGE_MAX}
        submitBehavior="submit"
        returnKeyType="send"
        onSubmitEditing={submit}
        className="max-h-[120px] min-h-[39px] flex-1 rounded-[20px] border border-ink/5 bg-canvas px-4 pb-[10px] pt-[10px] text-[14px] leading-[18px]"
        style={{ color: ink }}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Send message"
        accessibilityState={{ disabled: !canSend }}
        disabled={!canSend}
        onPress={submit}
        className="active:opacity-80"
      >
        <View
          className={`h-[39px] w-[39px] items-center justify-center rounded-full bg-primary ${
            canSend ? "" : "opacity-50"
          }`}
        >
          <SymbolView name="arrow.up" size={19} weight="semibold" tintColor="white" />
        </View>
      </Pressable>
    </View>
  );
}
