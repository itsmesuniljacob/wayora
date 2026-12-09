import { useRef } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  ScrollView,
  type ScrollViewInstance,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AssistantHeader } from "@/components/assistant/assistant-header";
import { Composer } from "@/components/assistant/composer";
import {
  AssistantBubble,
  AssistantText,
  ErrorNotice,
  StreamingBubble,
  UserBubble,
} from "@/components/assistant/message-bubble";
import { useAssistantChat } from "@/hooks/use-assistant-chat";

const COMPOSER_GAP = 12;

export default function AssistantScreen() {
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);
  const chat = useAssistantChat();

  const confirmClear = () => {
    if (chat.messages.length === 0) return;
    Alert.alert("Clear conversation?", "This removes all messages in this chat.", [
      { text: "Cancel", style: "cancel" },
      { text: "Clear", style: "destructive", onPress: chat.clear },
    ]);
  };

  return (
    <KeyboardAvoidingView
      behavior="padding"
      // Inside native tabs the bottom inset includes the tab bar, which the
      // keyboard covers, so don't pad for it twice.
      keyboardVerticalOffset={insets.bottom}
      className="flex-1 bg-elevated"
      style={{ paddingTop: insets.top }}
    >
      <AssistantHeader onClear={confirmClear} />
      <ScrollView
        ref={scroll}
        className="flex-1"
        contentContainerClassName="gap-3 px-4 pb-4 pt-[15px]"
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        // Keep the newest message (or the typing bubble) in view.
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
      >
        <View className="pr-[8px]">
          <AssistantBubble>
            <AssistantText>
              Hi! I’m your travel companion. Ask me where to go, when to visit, what
              to pack, or anything else about planning your next trip.
            </AssistantText>
          </AssistantBubble>
        </View>
        {chat.messages.map((message) =>
          message.role === "user" ? (
            <UserBubble key={message.id} text={message.content} />
          ) : (
            <AssistantBubble key={message.id}>
              <AssistantText>{message.content}</AssistantText>
            </AssistantBubble>
          ),
        )}
        {chat.streamingText !== null ? <StreamingBubble text={chat.streamingText} /> : null}
        {chat.error ? (
          <ErrorNotice
            message={chat.error.message}
            offline={chat.error.offline}
            onRetry={chat.error.canRetry ? chat.retry : undefined}
          />
        ) : null}
      </ScrollView>
      <Composer
        bottomInset={insets.bottom + COMPOSER_GAP}
        busy={chat.isReplying}
        onSend={chat.send}
      />
    </KeyboardAvoidingView>
  );
}
