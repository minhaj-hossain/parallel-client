"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  deleteConversation,
  getMessages,
  listConversations,
  saveMessage,
  upsertConversation,
  type LocalConversation,
} from "@/lib/db-local";
import { useChatSession } from "@/components/providers/ChatSessionProvider";
import type { ChatMessageItem } from "./useRandomChat";

interface ServerFriendMessagePayload {
  friendshipId: string;
  id: string;
  tempId: string;
  sender: "me" | "friend";
  text: string;
  sentAt: string;
  delivered?: boolean;
  filtered?: boolean;
}

interface ServerFriendMessageFailedPayload {
  friendshipId: string;
  tempId: string;
  reason?: string;
}

interface ServerFriendPresencePayload {
  online: Record<string, boolean>;
}

const SEND_TIMEOUT_MS = 5000;
const PRESENCE_POLL_MS = 60_000;

function makeTempId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `fm-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function useFriends() {
  const session = useChatSession();
  const { activateFriends, socketState } = session;
  const { socket, sessionReady } = socketState;

  useEffect(() => {
    activateFriends();
  }, [activateFriends]);

  const [friends, setFriends] = useState<LocalConversation[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [activeFriendId, setActiveFriendId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [onlineByFriendship, setOnlineByFriendship] = useState<Record<string, boolean>>({});
  const [unreadByFriendship, setUnreadByFriendship] = useState<Record<string, number>>({});

  const activeFriendIdRef = useRef<string | null>(null);
  const friendsRef = useRef<LocalConversation[]>([]);
  const sendTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => {
    activeFriendIdRef.current = activeFriendId;
  }, [activeFriendId]);

  useEffect(() => {
    friendsRef.current = friends;
  }, [friends]);

  const clearSendTimer = useCallback((tempId?: string) => {
    if (!tempId) return;
    const timer = sendTimersRef.current.get(tempId);
    if (timer) {
      clearTimeout(timer);
      sendTimersRef.current.delete(tempId);
    }
  }, []);

  const clearAllSendTimers = useCallback(() => {
    for (const timer of sendTimersRef.current.values()) {
      clearTimeout(timer);
    }
    sendTimersRef.current.clear();
  }, []);

  useEffect(() => {
    return clearAllSendTimers;
  }, [clearAllSendTimers]);

  // Initial load of mutual friends from IndexedDB
  useEffect(() => {
    let cancelled = false;
    listConversations("friend")
      .then((items) => {
        if (cancelled) return;
        setFriends(items);
        setLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Emit authorized presence check for loaded friends
  const requestPresence = useCallback(() => {
    if (!socket || !sessionReady) return;
    const ids = friendsRef.current
      .map((f) => f.friendshipId ?? f.id)
      .filter(Boolean);
    if (ids.length === 0) return;
    socket.emit("friend:presence", { friendshipIds: ids.slice(0, 50) });
  }, [socket, sessionReady]);

  useEffect(() => {
    if (!sessionReady || !socket || friends.length === 0) return;
    requestPresence();
    const timer = setInterval(requestPresence, PRESENCE_POLL_MS);
    return () => clearInterval(timer);
  }, [sessionReady, socket, friends.length, requestPresence]);

  // Load local messages when switching active friend
  const selectFriend = useCallback(async (friendshipId: string | null) => {
    setActiveFriendId(friendshipId);
    if (!friendshipId) {
      setMessages([]);
      return;
    }

    setUnreadByFriendship((prev) => {
      if (!prev[friendshipId]) return prev;
      const next = { ...prev };
      delete next[friendshipId];
      return next;
    });

    try {
      const localItems = await getMessages(friendshipId);
      setMessages(
        localItems.map((m) => ({
          id: m.id,
          sender: m.sender,
          text: m.text,
          sentAt: m.sentAt,
          filtered: m.filtered,
        }))
      );
    } catch {
      setMessages([]);
    }
  }, []);

  // Listen to real-time friend events
  useEffect(() => {
    if (!socket) return;

    const handlePresence = (payload: ServerFriendPresencePayload) => {
      setOnlineByFriendship((prev) => ({ ...prev, ...payload.online }));
    };

    const handleFriendMessage = (payload: ServerFriendMessagePayload) => {
      clearSendTimer(payload.tempId);
      const sentAtMs = Date.parse(payload.sentAt) || Date.now();
      const mappedSender: "me" | "stranger" =
        payload.sender === "me" ? "me" : "stranger";

      const confirmed: ChatMessageItem = {
        id: payload.id,
        tempId: payload.tempId,
        sender: mappedSender,
        text: payload.text,
        sentAt: sentAtMs,
        pending: false,
        undelivered: payload.sender === "me" && payload.delivered === false,
        filtered: payload.filtered,
      };

      if (payload.sender === "me" && payload.delivered === false) {
        setOnlineByFriendship((prev) => ({
          ...prev,
          [payload.friendshipId]: false,
        }));
      }

      // Update active thread if open, otherwise track unread badge count
      if (activeFriendIdRef.current === payload.friendshipId) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === payload.id)) return prev;
          const tempIdx = prev.findIndex(
            (m) => m.tempId && m.tempId === payload.tempId
          );
          if (tempIdx !== -1) {
            const next = [...prev];
            next[tempIdx] = confirmed;
            return next;
          }
          return [...prev, confirmed];
        });
      } else if (payload.sender === "friend") {
        setUnreadByFriendship((prev) => ({
          ...prev,
          [payload.friendshipId]: (prev[payload.friendshipId] ?? 0) + 1,
        }));
      }

      // Persist in IndexedDB (never stored on server)
      const existing = friendsRef.current.find(
        (f) => (f.friendshipId ?? f.id) === payload.friendshipId
      );
      const alias = existing?.alias ?? "Friend";
      saveMessage(
        {
          id: payload.id,
          conversationId: payload.friendshipId,
          sender: mappedSender,
          text: payload.text,
          sentAt: sentAtMs,
          filtered: payload.filtered,
        },
        {
          type: "friend",
          alias,
          friendshipId: payload.friendshipId,
        }
      ).catch(() => {
        // Non-fatal if IndexedDB is blocked
      });

      const preview =
        payload.text.length > 80 ? `${payload.text.slice(0, 80)}…` : payload.text;

      setFriends((prev) => {
        const idx = prev.findIndex(
          (f) => (f.friendshipId ?? f.id) === payload.friendshipId
        );
        const updated: LocalConversation =
          idx !== -1
            ? {
                ...prev[idx]!,
                lastMessagePreview: preview,
                updatedAt: Math.max(prev[idx]!.updatedAt, sentAtMs),
              }
            : {
                id: payload.friendshipId,
                type: "friend",
                alias: "Friend",
                friendshipId: payload.friendshipId,
                lastMessagePreview: preview,
                updatedAt: sentAtMs,
              };

        const rest = idx !== -1 ? prev.filter((_, i) => i !== idx) : prev;
        return [updated, ...rest].sort((a, b) => b.updatedAt - a.updatedAt);
      });

      if (payload.sender === "friend") {
        setOnlineByFriendship((prev) => ({
          ...prev,
          [payload.friendshipId]: true,
        }));
      }
    };

    const handleFriendMessageFailed = (payload: ServerFriendMessageFailedPayload) => {
      clearSendTimer(payload.tempId);
      if (activeFriendIdRef.current !== payload.friendshipId) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.tempId === payload.tempId ? { ...m, pending: false, failed: true } : m
        )
      );
    };

    socket.on("friend:presence", handlePresence);
    socket.on("friend:message", handleFriendMessage);
    socket.on("friend:message:failed", handleFriendMessageFailed);

    return () => {
      socket.off("friend:presence", handlePresence);
      socket.off("friend:message", handleFriendMessage);
      socket.off("friend:message:failed", handleFriendMessageFailed);
    };
  }, [socket, clearSendTimer]);

  const sendMessage = useCallback(
    (rawText: string) => {
      const text = rawText.trim().slice(0, 1000);
      const fid = activeFriendIdRef.current;
      if (!text || !fid || !socket || !sessionReady) return;

      const tempId = makeTempId();
      const optimistic: ChatMessageItem = {
        id: tempId,
        tempId,
        sender: "me",
        text,
        sentAt: Date.now(),
        pending: true,
      };

      setMessages((prev) => [...prev, optimistic]);

      const timer = setTimeout(() => {
        sendTimersRef.current.delete(tempId);
        setMessages((prev) =>
          prev.map((m) =>
            m.tempId === tempId && m.pending
              ? { ...m, pending: false, failed: true }
              : m
          )
        );
      }, SEND_TIMEOUT_MS);
      sendTimersRef.current.set(tempId, timer);

      socket.emit("friend:message", { friendshipId: fid, tempId, text });
    },
    [socket, sessionReady]
  );

  const renameFriend = useCallback(async (friendshipId: string, rawAlias: string) => {
    const alias = rawAlias.trim().slice(0, 32);
    if (!alias) return;

    const existing = friendsRef.current.find(
      (f) => (f.friendshipId ?? f.id) === friendshipId
    );
    const updated: LocalConversation = {
      id: friendshipId,
      type: "friend",
      alias,
      friendshipId,
      lastMessagePreview: existing?.lastMessagePreview,
      updatedAt: existing?.updatedAt ?? Date.now(),
    };

    await upsertConversation(updated);
    setFriends((prev) =>
      prev.map((f) => ((f.friendshipId ?? f.id) === friendshipId ? updated : f))
    );
  }, []);

  const deleteFriendChat = useCallback(async (friendshipId: string) => {
    await deleteConversation(friendshipId);
    setFriends((prev) => prev.filter((f) => (f.friendshipId ?? f.id) !== friendshipId));
    if (activeFriendIdRef.current === friendshipId) {
      setActiveFriendId(null);
      setMessages([]);
    }
  }, []);

  return {
    ...socketState,
    activeRandomChat: session.phase === "chatting",
    friends,
    loaded,
    activeFriendId,
    messages,
    onlineByFriendship,
    unreadByFriendship,
    selectFriend,
    sendMessage,
    renameFriend,
    deleteFriendChat,
    requestPresence,
  };
}
