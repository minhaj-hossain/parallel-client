"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import {
  clearAllLocalChats,
  markOutgoingMessagesSeen,
  saveMessage,
  updateLocalMessage,
  upsertConversation,
} from "@/lib/db-local";
import { useSocket } from "@/hooks/useSocket";

export type ChatPhase = "idle" | "searching" | "chatting" | "ended";
export type ChatEndReason = "stranger_left" | "you_left" | "reported" | "disconnected";
export type FriendRequestState = "none" | "pending_me" | "pending_them" | "mutual";

export const MESSAGE_EDIT_WINDOW_MS = 5 * 60_000;

export interface ChatMessageItem {
  id: string;
  tempId?: string;
  sender: "me" | "stranger" | "system";
  text: string;
  sentAt: number;
  editedAt?: number;
  seenAt?: number;
  pending?: boolean;
  failed?: boolean;
  undelivered?: boolean;
  filtered?: boolean;
}

interface ServerMatchedPayload {
  roomId: string;
  partnerAlias: string;
  isFriend: boolean;
}

interface ServerMessagePayload {
  roomId: string;
  id: string;
  tempId: string;
  sender: "me" | "stranger";
  text: string;
  sentAt: string;
  filtered?: boolean;
}

interface ServerTypingPayload {
  roomId: string;
  isTyping: boolean;
}

interface ServerEndedPayload {
  roomId: string;
  reason: ChatEndReason;
}

interface ServerMessageEditedPayload {
  roomId: string;
  messageId: string;
  text: string;
  editedAt: string;
  filtered?: boolean;
}

interface ServerSeenPayload {
  roomId: string;
  messageId: string;
  seenAt: string;
}

interface ServerMessageFailedPayload {
  roomId: string;
  tempId: string;
  reason?: string;
}

interface ServerPartnerReconnectPayload {
  roomId: string;
  graceMs?: number;
}

interface ServerFriendStatusPayload {
  roomId: string;
  state: "pending_me" | "pending_them" | "mutual";
  friendshipId?: string;
  alias?: string;
}

interface ServerResumeResultPayload {
  resumed: boolean;
  roomId?: string;
}

const TYPING_STOP_DELAY_MS = 2000;
const TYPING_THROTTLE_MS = 1500;
const TYPING_HIDE_DEBOUNCE_MS = 150;
const SEND_TIMEOUT_MS = 5000;
const RESUME_WAIT_MS = 5000;

function formatEndReason(reason: ChatEndReason): string {
  switch (reason) {
    case "you_left":
      return "You ended the chat.";
    case "stranger_left":
      return "Stranger left the chat.";
    case "disconnected":
      return "Stranger disconnected.";
    case "reported":
      return "Chat ended after report.";
  }
}

function makeTempId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `tmp-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export interface ChatSessionContextValue {
  socketState: ReturnType<typeof useSocket>;
  activateChat: () => void;
  activateFriends: () => void;
  phase: ChatPhase;
  roomId: string | null;
  partnerAlias: string;
  messages: ChatMessageItem[];
  partnerTyping: boolean;
  partnerReconnecting: boolean;
  friendState: FriendRequestState;
  friendshipId: string | null;
  endReason: ChatEndReason | null;
  clearedNotice: boolean;
  startSearch: () => void;
  sendMessage: (rawText: string) => void;
  editMessage: (messageId: string, rawText: string) => void;
  markSeenUpTo: (messageId: string) => void;
  setTyping: (isTyping: boolean) => void;
  skipChat: () => void;
  stopChat: () => void;
  clearHistory: () => Promise<void>;
  requestFriend: () => void;
  renameCurrentFriend: (rawAlias: string) => Promise<void>;
  blockStranger: () => void;
  reportStranger: (reason: string) => void;
}

const ChatSessionContext = createContext<ChatSessionContextValue | null>(null);

export function ChatSessionProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [socketMode, setSocketMode] = useState<"chat" | "friends" | null>(() =>
    pathname?.startsWith("/friends") ? "friends" : null
  );
  const [chatActivated, setChatActivated] = useState(false);

  const activeRoomRef = useRef<string | null>(null);
  const getLastRoomId = useCallback(() => activeRoomRef.current, []);

  const socketState = useSocket({
    enabled: socketMode !== null,
    mode: socketMode ?? "friends",
    getLastRoomId,
    notifyIncomingFriendMessages: !pathname?.startsWith("/friends"),
  });
  const { socket, sessionReady, status, lastWarning } = socketState;

  const activateChat = useCallback(() => {
    setChatActivated(true);
    setSocketMode((prev) => (prev === "chat" ? prev : "chat"));
  }, []);

  const activateFriends = useCallback(() => {
    setSocketMode((prev) => prev ?? "friends");
  }, []);

  const [phase, setPhase] = useState<ChatPhase>("idle");
  const [roomId, setRoomId] = useState<string | null>(null);
  const [partnerAlias, setPartnerAlias] = useState<string>("Stranger");
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [partnerTyping, setPartnerTyping] = useState<boolean>(false);
  const [partnerReconnecting, setPartnerReconnecting] = useState<boolean>(false);
  const [friendState, setFriendState] = useState<FriendRequestState>("none");
  const [friendshipId, setFriendshipId] = useState<string | null>(null);
  const [endReason, setEndReason] = useState<ChatEndReason | null>(null);
  const [clearedNotice, setClearedNotice] = useState<boolean>(false);

  const autoJoinedRef = useRef(false);
  const phaseRef = useRef<ChatPhase>("idle");
  const partnerAliasRef = useRef<string>("Stranger");
  const typingStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingEmitRef = useRef<number>(0);
  const sendTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const resumeCheckTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hadConnectedOnceRef = useRef(false);
  const lastEmittedSeenIdRef = useRef<string | null>(null);
  const partnerTypingHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  const clearResumeTimer = useCallback(() => {
    if (resumeCheckTimerRef.current) {
      clearTimeout(resumeCheckTimerRef.current);
      resumeCheckTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    activeRoomRef.current = roomId;
  }, [roomId]);

  useEffect(() => {
    partnerAliasRef.current = partnerAlias;
  }, [partnerAlias]);

  const stopTypingEmitter = useCallback(() => {
    if (typingStopTimerRef.current) {
      clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
    const currentRoom = activeRoomRef.current;
    if (socket && currentRoom) {
      socket.emit("chat:typing", { roomId: currentRoom, isTyping: false });
    }
    lastTypingEmitRef.current = 0;
  }, [socket]);

  const startSearch = useCallback(() => {
    if (!socket || !sessionReady) return;
    stopTypingEmitter();
    clearAllSendTimers();
    clearResumeTimer();
    setMessages([]);
    setPartnerTyping(false);
    setPartnerReconnecting(false);
    setFriendState("none");
    setFriendshipId(null);
    setEndReason(null);
    setRoomId(null);
    setPhase("searching");
    socket.emit("queue:join", { language: "any" });
  }, [socket, sessionReady, stopTypingEmitter, clearAllSendTimers, clearResumeTimer]);

  // Auto-join matchmaking queue only when the user has activated /chat (age-verified)
  useEffect(() => {
    if (!chatActivated || !socket || !sessionReady) return;

    const isReconnect = hadConnectedOnceRef.current;
    hadConnectedOnceRef.current = true;

    if (!autoJoinedRef.current || (phaseRef.current === "searching" && !activeRoomRef.current)) {
      autoJoinedRef.current = true;
      socket.emit("queue:join", { language: "any" });
      return;
    }

    if (isReconnect && phaseRef.current === "chatting" && activeRoomRef.current) {
      const staleRoomId = activeRoomRef.current;
      clearResumeTimer();
      resumeCheckTimerRef.current = setTimeout(() => {
        resumeCheckTimerRef.current = null;
        if (phaseRef.current !== "chatting" || activeRoomRef.current !== staleRoomId) return;

        clearAllSendTimers();
        setPartnerTyping(false);
        setPartnerReconnecting(false);
        setRoomId(null);
        setEndReason("disconnected");
        setPhase("ended");
        setMessages((prev) => [
          ...prev.map((m) => (m.pending ? { ...m, pending: false, failed: true } : m)),
          {
            id: `sys-lost-${staleRoomId}-${Date.now()}`,
            sender: "system",
            text: "Connection lost. This chat has ended.",
            sentAt: Date.now(),
          },
        ]);
      }, RESUME_WAIT_MS);
    }
  }, [chatActivated, sessionReady, socket, clearAllSendTimers, clearResumeTimer]);

  // Exit searching spinner if the server rejects queueing
  useEffect(() => {
    if (!lastWarning?.code) return;
    if (
      lastWarning.code === "ALREADY_IN_CHAT" ||
      lastWarning.code === "SESSION_REQUIRED" ||
      lastWarning.code === "INVALID_QUEUE_PAYLOAD"
    ) {
      if (phaseRef.current === "searching") {
        setPhase("idle");
      }
    }
  }, [lastWarning]);

  // Register real-time chat listeners once on the shared socket
  useEffect(() => {
    if (!socket) return;

    const handleWaiting = () => {
      setPhase("searching");
      setRoomId(null);
      setPartnerTyping(false);
    };

    const handleMatched = (payload: ServerMatchedPayload) => {
      clearResumeTimer();
      const alias = payload.partnerAlias || "Stranger";
      setRoomId(payload.roomId);
      setPartnerAlias(alias);
      setPartnerTyping(false);
      setPartnerReconnecting(false);
      setFriendState("none");
      setFriendshipId(null);
      setEndReason(null);
      lastEmittedSeenIdRef.current = null;
      setPhase("chatting");
      setMessages([
        {
          id: `sys-matched-${payload.roomId}`,
          sender: "system",
          text: `Connected with ${alias}. Say hi!`,
          sentAt: Date.now(),
        },
      ]);

      upsertConversation({
        id: payload.roomId,
        type: "random",
        alias,
        updatedAt: Date.now(),
      }).catch(() => {
        // Non-fatal if IndexedDB is blocked
      });
    };

    const handleResumed = (payload: ServerMatchedPayload) => {
      clearResumeTimer();
      setRoomId(payload.roomId);
      setPartnerAlias(payload.partnerAlias || partnerAliasRef.current || "Stranger");
      setPartnerReconnecting(false);
      setPhase("chatting");
    };

    const handleResumeResult = (payload: ServerResumeResultPayload) => {
      if (payload.resumed) {
        clearResumeTimer();
        return;
      }
      if (phaseRef.current !== "chatting" || !activeRoomRef.current) return;
      const staleRoomId = activeRoomRef.current;
      clearResumeTimer();
      clearAllSendTimers();
      setPartnerTyping(false);
      setPartnerReconnecting(false);
      setRoomId(null);
      setEndReason("disconnected");
      setPhase("ended");
      setMessages((prev) => [
        ...prev.map((m) => (m.pending ? { ...m, pending: false, failed: true } : m)),
        {
          id: `sys-lost-${staleRoomId}-${Date.now()}`,
          sender: "system",
          text: "Connection lost. This chat has ended.",
          sentAt: Date.now(),
        },
      ]);
    };

    const handlePartnerReconnecting = (payload: ServerPartnerReconnectPayload) => {
      if (!activeRoomRef.current || payload.roomId !== activeRoomRef.current) return;
      setPartnerTyping(false);
      setPartnerReconnecting(true);
    };

    const handlePartnerReconnected = (payload: ServerPartnerReconnectPayload) => {
      if (!activeRoomRef.current || payload.roomId !== activeRoomRef.current) return;
      setPartnerReconnecting(false);
    };

    const handleFriendStatus = (payload: ServerFriendStatusPayload) => {
      if (!activeRoomRef.current || payload.roomId !== activeRoomRef.current) return;
      setFriendState(payload.state);
      if (payload.state === "mutual" && payload.friendshipId) {
        const fid = payload.friendshipId;
        const alias = payload.alias || "Friend";
        setFriendshipId(fid);

        upsertConversation({
          id: fid,
          type: "friend",
          alias,
          friendshipId: fid,
          updatedAt: Date.now(),
        }).catch(() => {
          // Non-fatal if IndexedDB is blocked
        });

        setMessages((prev) => [
          ...prev,
          {
            id: `sys-friend-${fid}`,
            sender: "system",
            text: "You are now mutual friends! Visit Friends anytime to chat again.",
            sentAt: Date.now(),
          },
        ]);
      }
    };

    const handleMessage = (payload: ServerMessagePayload) => {
      clearSendTimer(payload.tempId);
      const sentAtMs = Date.parse(payload.sentAt) || Date.now();
      const confirmed: ChatMessageItem = {
        id: payload.id,
        tempId: payload.tempId,
        sender: payload.sender,
        text: payload.text,
        sentAt: sentAtMs,
        pending: false,
        filtered: payload.filtered,
      };

      setMessages((prev) => {
        if (prev.some((m) => m.id === payload.id)) return prev;
        const tempIndex = prev.findIndex((m) => m.tempId && m.tempId === payload.tempId);
        if (tempIndex !== -1) {
          const next = [...prev];
          next[tempIndex] = confirmed;
          return next;
        }
        return [...prev, confirmed];
      });

      if (payload.sender === "stranger") {
        if (partnerTypingHideTimerRef.current) {
          clearTimeout(partnerTypingHideTimerRef.current);
          partnerTypingHideTimerRef.current = null;
        }
        setPartnerTyping(false);
        setPartnerReconnecting(false);
      }

      saveMessage(
        {
          id: payload.id,
          conversationId: payload.roomId,
          sender: payload.sender,
          text: payload.text,
          sentAt: sentAtMs,
          filtered: payload.filtered,
        },
        {
          type: "random",
          alias: partnerAliasRef.current,
        }
      ).catch(() => {
        // Non-fatal if IndexedDB is blocked
      });
    };

    const handleMessageFailed = (payload: ServerMessageFailedPayload) => {
      clearSendTimer(payload.tempId);
      setMessages((prev) =>
        prev.map((m) =>
          m.tempId === payload.tempId ? { ...m, pending: false, failed: true } : m
        )
      );
    };

    const handleMessageEdited = (payload: ServerMessageEditedPayload) => {
      if (!activeRoomRef.current || payload.roomId !== activeRoomRef.current) return;
      const editedAtMs = Date.parse(payload.editedAt) || Date.now();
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
      updateLocalMessage(payload.messageId, {
        text: payload.text,
        editedAt: editedAtMs,
        filtered: payload.filtered,
      }).catch(() => {
        // Non-fatal if IndexedDB is blocked
      });
    };

    const handleSeen = (payload: ServerSeenPayload) => {
      if (!activeRoomRef.current || payload.roomId !== activeRoomRef.current) return;
      const seenAtMs = Date.parse(payload.seenAt) || Date.now();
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
        void markOutgoingMessagesSeen(payload.roomId, updatedIds, seenAtMs).catch(() => {
          // Non-fatal if IndexedDB is blocked
        });
      }
    };

    const handleTyping = (payload: ServerTypingPayload) => {
      if (!activeRoomRef.current || payload.roomId !== activeRoomRef.current) return;
      if (partnerTypingHideTimerRef.current) {
        clearTimeout(partnerTypingHideTimerRef.current);
        partnerTypingHideTimerRef.current = null;
      }
      if (payload.isTyping) {
        setPartnerTyping(true);
      } else {
        partnerTypingHideTimerRef.current = setTimeout(() => {
          partnerTypingHideTimerRef.current = null;
          setPartnerTyping(false);
        }, TYPING_HIDE_DEBOUNCE_MS);
      }
    };

    const handleEnded = (payload: ServerEndedPayload) => {
      if (!activeRoomRef.current || payload.roomId !== activeRoomRef.current) return;
      stopTypingEmitter();
      clearAllSendTimers();
      clearResumeTimer();
      setPartnerTyping(false);
      setPartnerReconnecting(false);
      setRoomId(null);
      setEndReason(payload.reason);
      setPhase("ended");
      setMessages((prev) => [
        ...prev.map((m) => (m.pending ? { ...m, pending: false, failed: true } : m)),
        {
          id: `sys-ended-${payload.roomId}-${Date.now()}`,
          sender: "system",
          text: formatEndReason(payload.reason),
          sentAt: Date.now(),
        },
      ]);
    };

    socket.on("queue:waiting", handleWaiting);
    socket.on("chat:matched", handleMatched);
    socket.on("chat:resumed", handleResumed);
    socket.on("chat:resume_result", handleResumeResult);
    socket.on("partner:reconnecting", handlePartnerReconnecting);
    socket.on("partner:reconnected", handlePartnerReconnected);
    socket.on("friend:status", handleFriendStatus);
    socket.on("chat:message", handleMessage);
    socket.on("chat:message:edited", handleMessageEdited);
    socket.on("chat:message:failed", handleMessageFailed);
    socket.on("chat:seen", handleSeen);
    socket.on("chat:typing", handleTyping);
    socket.on("chat:ended", handleEnded);

    return () => {
      socket.off("queue:waiting", handleWaiting);
      socket.off("chat:matched", handleMatched);
      socket.off("chat:resumed", handleResumed);
      socket.off("chat:resume_result", handleResumeResult);
      socket.off("partner:reconnecting", handlePartnerReconnecting);
      socket.off("partner:reconnected", handlePartnerReconnected);
      socket.off("friend:status", handleFriendStatus);
      socket.off("chat:message", handleMessage);
      socket.off("chat:message:edited", handleMessageEdited);
      socket.off("chat:message:failed", handleMessageFailed);
      socket.off("chat:seen", handleSeen);
      socket.off("chat:typing", handleTyping);
      socket.off("chat:ended", handleEnded);
    };
  }, [socket, stopTypingEmitter, clearSendTimer, clearAllSendTimers, clearResumeTimer]);

  useEffect(() => {
    return () => {
      if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
      if (partnerTypingHideTimerRef.current) clearTimeout(partnerTypingHideTimerRef.current);
      clearAllSendTimers();
      clearResumeTimer();
    };
  }, [clearAllSendTimers, clearResumeTimer]);

  const sendMessage = useCallback(
    (rawText: string) => {
      const text = rawText.trim().slice(0, 1000);
      const currentRoom = activeRoomRef.current;
      if (!text || !currentRoom || !socket || phase !== "chatting") return;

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
      stopTypingEmitter();

      const timer = setTimeout(() => {
        sendTimersRef.current.delete(tempId);
        setMessages((prev) =>
          prev.map((m) =>
            m.tempId === tempId && m.pending ? { ...m, pending: false, failed: true } : m
          )
        );
      }, SEND_TIMEOUT_MS);
      sendTimersRef.current.set(tempId, timer);

      socket.emit("chat:message", { roomId: currentRoom, tempId, text });
    },
    [socket, phase, stopTypingEmitter]
  );

  const editMessage = useCallback(
    (messageId: string, rawText: string) => {
      const text = rawText.trim().slice(0, 1000);
      const currentRoom = activeRoomRef.current;
      if (!text || !messageId || !currentRoom || !socket || phase !== "chatting") return;
      socket.emit("chat:message:edit", { roomId: currentRoom, messageId, text });
    },
    [socket, phase]
  );

  const markSeenUpTo = useCallback(
    (messageId: string) => {
      const currentRoom = activeRoomRef.current;
      if (!messageId || !currentRoom || !socket || phase !== "chatting") return;
      if (lastEmittedSeenIdRef.current === messageId) return;
      lastEmittedSeenIdRef.current = messageId;
      socket.emit("chat:seen", { roomId: currentRoom, messageId });
    },
    [socket, phase]
  );

  const setTyping = useCallback(
    (isTyping: boolean) => {
      const currentRoom = activeRoomRef.current;
      if (!socket || !currentRoom || phase !== "chatting") return;

      if (!isTyping) {
        stopTypingEmitter();
        return;
      }

      const now = Date.now();
      if (now - lastTypingEmitRef.current > TYPING_THROTTLE_MS) {
        lastTypingEmitRef.current = now;
        socket.emit("chat:typing", { roomId: currentRoom, isTyping: true });
      }

      if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = setTimeout(() => {
        socket.emit("chat:typing", { roomId: currentRoom, isTyping: false });
        lastTypingEmitRef.current = 0;
        typingStopTimerRef.current = null;
      }, TYPING_STOP_DELAY_MS);
    },
    [socket, phase, stopTypingEmitter]
  );

  const skipChat = useCallback(() => {
    if (!socket || !sessionReady) return;
    stopTypingEmitter();
    clearAllSendTimers();
    clearResumeTimer();
    const currentRoom = activeRoomRef.current;
    setMessages([]);
    setPartnerTyping(false);
    setPartnerReconnecting(false);
    setFriendState("none");
    setFriendshipId(null);
    setEndReason(null);
    setRoomId(null);
    setPhase("searching");

    if (currentRoom) {
      socket.emit("chat:skip", { roomId: currentRoom });
    } else {
      socket.emit("queue:join", { language: "any" });
    }
  }, [socket, sessionReady, stopTypingEmitter, clearAllSendTimers, clearResumeTimer]);

  const stopChat = useCallback(() => {
    stopTypingEmitter();
    const currentRoom = activeRoomRef.current;
    setPartnerTyping(false);
    setPartnerReconnecting(false);

    if (!socket || !socket.connected) {
      clearAllSendTimers();
      clearResumeTimer();
      setRoomId(null);
      setEndReason("you_left");
      setPhase(currentRoom ? "ended" : "idle");
      return;
    }

    if (currentRoom) {
      socket.emit("chat:stop", { roomId: currentRoom });
      return;
    }

    if (phase === "searching") {
      socket.emit("queue:leave");
      setPhase("idle");
    }
  }, [socket, phase, stopTypingEmitter, clearAllSendTimers, clearResumeTimer]);

  const clearHistory = useCallback(async () => {
    await clearAllLocalChats();
    setMessages((prev) => prev.filter((m) => m.sender === "system"));
    setClearedNotice(true);
    setTimeout(() => setClearedNotice(false), 2000);
  }, []);

  const requestFriend = useCallback(() => {
    const currentRoom = activeRoomRef.current;
    if (!socket || !currentRoom || phase !== "chatting") return;
    if (friendState === "pending_me" || friendState === "mutual") return;
    socket.emit("friend:request", { roomId: currentRoom });
  }, [socket, phase, friendState]);

  const renameCurrentFriend = useCallback(
    async (rawAlias: string) => {
      const alias = rawAlias.trim().slice(0, 32);
      if (!alias || !friendshipId) return;

      setPartnerAlias(alias);
      await upsertConversation({
        id: friendshipId,
        type: "friend",
        alias,
        friendshipId,
        updatedAt: Date.now(),
      }).catch(() => {
        // Non-fatal if IndexedDB is blocked
      });
    },
    [friendshipId]
  );

  const blockStranger = useCallback(() => {
    const currentRoom = activeRoomRef.current;
    if (!socket || !currentRoom || phase !== "chatting") return;
    stopTypingEmitter();
    socket.emit("safety:block", { roomId: currentRoom });
  }, [socket, phase, stopTypingEmitter]);

  const reportStranger = useCallback(
    (reason: string) => {
      const currentRoom = activeRoomRef.current;
      if (!socket || !currentRoom || phase !== "chatting") return;
      const trimmed = reason.trim().slice(0, 300);
      if (!trimmed) return;

      const snapshotMessages = messages
        .filter((m): m is ChatMessageItem & { sender: "me" | "stranger" } => m.sender !== "system")
        .slice(-20)
        .map((m) => ({
          sender: m.sender,
          text: m.text.slice(0, 1000),
          sentAt: new Date(m.sentAt).toISOString(),
        }));

      stopTypingEmitter();
      socket.emit("safety:report", {
        roomId: currentRoom,
        reason: trimmed,
        snapshotMessages,
      });
    },
    [socket, phase, messages, stopTypingEmitter]
  );

  const isOffline = status === "disconnected" || status === "banned";
  const effectivePhase: ChatPhase = isOffline && phase === "searching" ? "idle" : phase;
  const effectivePartnerTyping = isOffline ? false : partnerTyping;

  const value = useMemo<ChatSessionContextValue>(
    () => ({
      socketState,
      activateChat,
      activateFriends,
      phase: effectivePhase,
      roomId,
      partnerAlias,
      messages,
      partnerTyping: effectivePartnerTyping,
      partnerReconnecting: isOffline ? false : partnerReconnecting,
      friendState,
      friendshipId,
      endReason,
      clearedNotice,
      startSearch,
      sendMessage,
      editMessage,
      markSeenUpTo,
      setTyping,
      skipChat,
      stopChat,
      clearHistory,
      requestFriend,
      renameCurrentFriend,
      blockStranger,
      reportStranger,
    }),
    [
      socketState,
      activateChat,
      activateFriends,
      effectivePhase,
      roomId,
      partnerAlias,
      messages,
      effectivePartnerTyping,
      isOffline,
      partnerReconnecting,
      friendState,
      friendshipId,
      endReason,
      clearedNotice,
      startSearch,
      sendMessage,
      editMessage,
      markSeenUpTo,
      setTyping,
      skipChat,
      stopChat,
      clearHistory,
      requestFriend,
      renameCurrentFriend,
      blockStranger,
      reportStranger,
    ]
  );

  return (
    <ChatSessionContext.Provider value={value}>{children}</ChatSessionContext.Provider>
  );
}

export function useChatSession(): ChatSessionContextValue {
  const ctx = useContext(ChatSessionContext);
  if (!ctx) {
    throw new Error("useChatSession must be used inside <ChatSessionProvider>");
  }
  return ctx;
}
