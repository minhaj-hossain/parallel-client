"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  clearConversationMessages,
  deleteConversation,
  getMessages,
  listConversations,
  markConversationDisconnected,
  markOutgoingMessagesSeen,
  saveMessage,
  updateLocalMessage,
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

interface ServerFriendMessageEditedPayload {
  friendshipId: string;
  messageId: string;
  text: string;
  editedAt: string;
  filtered?: boolean;
}

interface ServerFriendSeenPayload {
  friendshipId: string;
  messageId: string;
  seenAt: string;
}

interface ServerFriendTypingPayload {
  friendshipId: string;
  isTyping: boolean;
}

interface ServerFriendRemovedPayload {
  friendshipId: string;
  removedBy: "you" | "other";
}

const SEND_TIMEOUT_MS = 5000;
const PRESENCE_POLL_MS = 60_000;
const TYPING_STOP_DELAY_MS = 2000;
const TYPING_THROTTLE_MS = 1500;
const TYPING_HIDE_DEBOUNCE_MS = 150;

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
  const [typingByFriendship, setTypingByFriendship] = useState<Record<string, boolean>>({});

  const activeFriendIdRef = useRef<string | null>(null);
  const friendsRef = useRef<LocalConversation[]>([]);
  const sendTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const typingStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingEmitRef = useRef<number>(0);
  const lastEmittedSeenByFriendRef = useRef<Map<string, string>>(new Map());
  const partnerTypingHideTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );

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

  const stopTypingEmitter = useCallback(
    (explicitFriendshipId?: string | null) => {
      if (typingStopTimerRef.current) {
        clearTimeout(typingStopTimerRef.current);
        typingStopTimerRef.current = null;
      }
      const targetFid = explicitFriendshipId ?? activeFriendIdRef.current;
      if (socket && targetFid && lastTypingEmitRef.current > 0) {
        socket.emit("friend:typing", { friendshipId: targetFid, isTyping: false });
      }
      lastTypingEmitRef.current = 0;
    },
    [socket]
  );

  useEffect(() => {
    const hideTimers = partnerTypingHideTimersRef.current;
    return () => {
      clearAllSendTimers();
      if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
      for (const timer of hideTimers.values()) clearTimeout(timer);
      hideTimers.clear();
    };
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

  // Emit authorized presence check for loaded friends (skip already-disconnected friends)
  const requestPresence = useCallback(() => {
    if (!socket || !sessionReady) return;
    const ids = friendsRef.current
      .filter((f) => !f.disconnected)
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
  const selectFriend = useCallback(
    async (friendshipId: string | null) => {
      if (activeFriendIdRef.current && activeFriendIdRef.current !== friendshipId) {
        stopTypingEmitter(activeFriendIdRef.current);
      }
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
            editedAt: m.editedAt,
            seenAt: m.seenAt,
            filtered: m.filtered,
          }))
        );
      } catch {
        setMessages([]);
      }
    },
    [stopTypingEmitter]
  );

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
        const hideTimer = partnerTypingHideTimersRef.current.get(payload.friendshipId);
        if (hideTimer) {
          clearTimeout(hideTimer);
          partnerTypingHideTimersRef.current.delete(payload.friendshipId);
        }
        setTypingByFriendship((prev) => {
          if (!prev[payload.friendshipId]) return prev;
          return { ...prev, [payload.friendshipId]: false };
        });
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

    const handleFriendMessageEdited = (payload: ServerFriendMessageEditedPayload) => {
      const editedAtMs = Date.parse(payload.editedAt) || Date.now();
      if (activeFriendIdRef.current === payload.friendshipId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === payload.messageId
              ? {
                  ...m,
                  text: payload.text,
                  editedAt: editedAtMs,
                  ...(payload.filtered ? { filtered: true } : {}),
                }
              : m
          )
        );
      }
      updateLocalMessage(payload.messageId, {
        text: payload.text,
        editedAt: editedAtMs,
        filtered: payload.filtered,
      }).catch(() => {
        // Non-fatal if IndexedDB is blocked
      });
    };

    const handleFriendSeen = (payload: ServerFriendSeenPayload) => {
      const seenAtMs = Date.parse(payload.seenAt) || Date.now();
      if (activeFriendIdRef.current === payload.friendshipId) {
        const updatedIds: string[] = [];
        setMessages((prev) => {
          const targetIndex = prev.findIndex((m) => m.id === payload.messageId);
          if (targetIndex === -1) return prev;
          let changed = false;
          const next = prev.map((m, idx) => {
            if (idx <= targetIndex && m.sender === "me" && !m.seenAt) {
              changed = true;
              updatedIds.push(m.id);
              return { ...m, seenAt: seenAtMs };
            }
            return m;
          });
          return changed ? next : prev;
        });
        if (updatedIds.length > 0) {
          void markOutgoingMessagesSeen(payload.friendshipId, updatedIds, seenAtMs).catch(() => {
            // Non-fatal if IndexedDB is blocked
          });
        }
      } else {
        void markOutgoingMessagesSeen(payload.friendshipId, [payload.messageId], seenAtMs).catch(
          () => {
            // Non-fatal if IndexedDB is blocked
          }
        );
      }
    };

    const handleFriendTyping = (payload: ServerFriendTypingPayload) => {
      const existingTimer = partnerTypingHideTimersRef.current.get(payload.friendshipId);
      if (existingTimer) {
        clearTimeout(existingTimer);
        partnerTypingHideTimersRef.current.delete(payload.friendshipId);
      }
      if (payload.isTyping) {
        setTypingByFriendship((prev) => ({
          ...prev,
          [payload.friendshipId]: true,
        }));
      } else {
        const timer = setTimeout(() => {
          partnerTypingHideTimersRef.current.delete(payload.friendshipId);
          setTypingByFriendship((prev) => ({
            ...prev,
            [payload.friendshipId]: false,
          }));
        }, TYPING_HIDE_DEBOUNCE_MS);
        partnerTypingHideTimersRef.current.set(payload.friendshipId, timer);
      }
    };

    const handleFriendRemoved = (payload: ServerFriendRemovedPayload) => {
      const fid = payload?.friendshipId;
      if (!fid) return;

      setOnlineByFriendship((prev) => {
        if (!(fid in prev)) return prev;
        const next = { ...prev };
        delete next[fid];
        return next;
      });
      setTypingByFriendship((prev) => {
        if (!prev[fid]) return prev;
        const next = { ...prev };
        delete next[fid];
        return next;
      });
      setUnreadByFriendship((prev) => {
        if (!prev[fid]) return prev;
        const next = { ...prev };
        delete next[fid];
        return next;
      });

      if (payload.removedBy === "you") {
        void deleteConversation(fid).catch(() => {
          // Non-fatal if IndexedDB is blocked
        });
        setFriends((prev) => prev.filter((f) => (f.friendshipId ?? f.id) !== fid));
        if (activeFriendIdRef.current === fid) {
          setActiveFriendId(null);
          setMessages([]);
        }
      } else {
        // Keep the other person's local history read-only instead of silently deleting it
        void markConversationDisconnected(fid).catch(() => {
          // Non-fatal if IndexedDB is blocked
        });
        setFriends((prev) =>
          prev.map((f) =>
            (f.friendshipId ?? f.id) === fid ? { ...f, disconnected: true } : f
          )
        );
      }
    };

    socket.on("friend:presence", handlePresence);
    socket.on("friend:message", handleFriendMessage);
    socket.on("friend:message:failed", handleFriendMessageFailed);
    socket.on("friend:message:edited", handleFriendMessageEdited);
    socket.on("friend:seen", handleFriendSeen);
    socket.on("friend:typing", handleFriendTyping);
    socket.on("friend:removed", handleFriendRemoved);

    return () => {
      socket.off("friend:presence", handlePresence);
      socket.off("friend:message", handleFriendMessage);
      socket.off("friend:message:failed", handleFriendMessageFailed);
      socket.off("friend:message:edited", handleFriendMessageEdited);
      socket.off("friend:seen", handleFriendSeen);
      socket.off("friend:typing", handleFriendTyping);
      socket.off("friend:removed", handleFriendRemoved);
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
      stopTypingEmitter(fid);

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
    [socket, sessionReady, stopTypingEmitter]
  );

  const editMessage = useCallback(
    (messageId: string, rawText: string) => {
      const text = rawText.trim().slice(0, 1000);
      const fid = activeFriendIdRef.current;
      if (!text || !messageId || !fid || !socket || !sessionReady) return;
      socket.emit("friend:message:edit", { friendshipId: fid, messageId, text });
    },
    [socket, sessionReady]
  );

  const markSeenUpTo = useCallback(
    (messageId: string) => {
      const fid = activeFriendIdRef.current;
      if (!messageId || !fid || !socket || !sessionReady) return;
      if (lastEmittedSeenByFriendRef.current.get(fid) === messageId) return;
      lastEmittedSeenByFriendRef.current.set(fid, messageId);
      socket.emit("friend:seen", { friendshipId: fid, messageId });
    },
    [socket, sessionReady]
  );

  const setTyping = useCallback(
    (isTyping: boolean) => {
      const fid = activeFriendIdRef.current;
      if (!socket || !sessionReady || !fid) return;

      if (!isTyping) {
        stopTypingEmitter(fid);
        return;
      }

      const now = Date.now();
      if (now - lastTypingEmitRef.current > TYPING_THROTTLE_MS) {
        lastTypingEmitRef.current = now;
        socket.emit("friend:typing", { friendshipId: fid, isTyping: true });
      }

      if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = setTimeout(() => {
        socket.emit("friend:typing", { friendshipId: fid, isTyping: false });
        lastTypingEmitRef.current = 0;
        typingStopTimerRef.current = null;
      }, TYPING_STOP_DELAY_MS);
    },
    [socket, sessionReady, stopTypingEmitter]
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

  const clearFriendChat = useCallback(async (friendshipId: string) => {
    await clearConversationMessages(friendshipId);
    setFriends((prev) =>
      prev.map((f) =>
        (f.friendshipId ?? f.id) === friendshipId
          ? { ...f, lastMessagePreview: undefined }
          : f
      )
    );
    if (activeFriendIdRef.current === friendshipId) {
      setMessages([]);
    }
  }, []);

  const removeDisconnectedFriend = useCallback(async (friendshipId: string) => {
    await deleteConversation(friendshipId);
    setFriends((prev) => prev.filter((f) => (f.friendshipId ?? f.id) !== friendshipId));
    if (activeFriendIdRef.current === friendshipId) {
      setActiveFriendId(null);
      setMessages([]);
    }
  }, []);

  const unfriend = useCallback(
    (friendshipId: string): boolean => {
      if (!socket || !sessionReady || !friendshipId) return false;
      stopTypingEmitter(friendshipId);
      socket.emit("friend:unfriend", { friendshipId });
      return true;
    },
    [socket, sessionReady, stopTypingEmitter]
  );

  const blockFriend = useCallback(
    (friendshipId: string): boolean => {
      if (!socket || !sessionReady || !friendshipId) return false;
      stopTypingEmitter(friendshipId);
      socket.emit("friend:block", { friendshipId });
      return true;
    },
    [socket, sessionReady, stopTypingEmitter]
  );

  const reportFriend = useCallback(
    (friendshipId: string, reason: string): boolean => {
      const trimmed = reason.trim().slice(0, 300);
      if (!socket || !sessionReady || !friendshipId || !trimmed) return false;
      stopTypingEmitter(friendshipId);
      socket.emit("friend:report", { friendshipId, reason: trimmed });
      return true;
    },
    [socket, sessionReady, stopTypingEmitter]
  );

  return {
    ...socketState,
    activeRandomChat: session.phase === "chatting",
    friends,
    loaded,
    activeFriendId,
    messages,
    onlineByFriendship,
    unreadByFriendship,
    typingByFriendship,
    selectFriend,
    sendMessage,
    editMessage,
    markSeenUpTo,
    setTyping,
    renameFriend,
    clearFriendChat,
    removeDisconnectedFriend,
    unfriend,
    blockFriend,
    reportFriend,
    requestPresence,
  };
}
