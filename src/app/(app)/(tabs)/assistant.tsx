import { useRef } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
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
// How far from the end still counts as "at the bottom" for following a reply.
const NEAR_BOTTOM = 80;

export default function AssistantScreen() {
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);
  const chat = useAssistantChat();
  // Whether to keep the newest content in view. Only the user's own scrolling
  // changes it, so the app's animated scroll can't detach it by accident.
  const followReply = useRef(true);

  const updateFollow = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
    followReply.current =
      contentSize.height - (contentOffset.y + layoutMeasurement.height) < NEAR_BOTTOM;
  };

  // Sending (or retrying) always brings the conversation back to the bottom.
  const send = (text: string) => {
    followReply.current = true;
    chat.send(text);
  };
  const retry = () => {
    followReply.current = true;
    chat.retry();
  };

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
        // Let go while the user is dragging, then follow again only if they stop near the end.
        onScrollBeginDrag={() => {
          followReply.current = false;
        }}
        onScrollEndDrag={updateFollow}
        onMomentumScrollEnd={updateFollow}
        // Follow new messages and streamed text, but not while the user is reading earlier ones.
        onContentSizeChange={() => {
          if (followReply.current) scroll.current?.scrollToEnd({ animated: true });
        }}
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
            onRetry={chat.error.canRetry ? retry : undefined}
          />
        ) : null}
      </ScrollView>
      <Composer
        bottomInset={insets.bottom + COMPOSER_GAP}
        busy={chat.isReplying}
        onSend={send}
      />
    </KeyboardAvoidingView>
  );
}
