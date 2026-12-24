"use client";

import { useEffect } from "react";
import {
  MESSAGE_EDIT_WINDOW_MS,
  useChatSession,
  type ChatEndReason,
  type ChatMessageItem,
  type ChatPhase,
  type FriendRequestState,
} from "@/components/providers/ChatSessionProvider";

export {
  MESSAGE_EDIT_WINDOW_MS,
  type ChatEndReason,
  type ChatMessageItem,
  type ChatPhase,
  type FriendRequestState,
};

export function useRandomChat(enabled: boolean) {
  const session = useChatSession();
  const { activateChat } = session;

  useEffect(() => {
    if (enabled) {
      activateChat();
    }
  }, [enabled, activateChat]);

  return {
    ...session.socketState,
    phase: session.phase,
    roomId: session.roomId,
    partnerAlias: session.partnerAlias,
    messages: session.messages,
    partnerTyping: session.partnerTyping,
    partnerReconnecting: session.partnerReconnecting,
    friendState: session.friendState,
    friendshipId: session.friendshipId,
    endReason: session.endReason,
    clearedNotice: session.clearedNotice,
    startSearch: session.startSearch,
    sendMessage: session.sendMessage,
    editMessage: session.editMessage,
    markSeenUpTo: session.markSeenUpTo,
    setTyping: session.setTyping,
    skipChat: session.skipChat,
    stopChat: session.stopChat,
    clearHistory: session.clearHistory,
    requestFriend: session.requestFriend,
    renameCurrentFriend: session.renameCurrentFriend,
    blockStranger: session.blockStranger,
    reportStranger: session.reportStranger,
  };
}
