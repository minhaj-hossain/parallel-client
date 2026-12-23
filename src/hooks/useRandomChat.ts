"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { clearAllLocalChats, saveMessage, upsertConversation } from "@/lib/db-local";
import { useSocket } from "./useSocket";

export type ChatPhase = "idle" | "searching" | "chatting" | "ended";
export type ChatEndReason = "stranger_left" | "you_left" | "reported" | "disconnected";

export interface ChatMessageItem {
  id: string;
  tempId?: string;
  sender: "me" | "stranger" | "system";
  text: string;
  sentAt: number;
  pending?: boolean;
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

const TYPING_STOP_DELAY_MS = 2000;
const TYPING_THROTTLE_MS = 1500;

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

export function useRandomChat(enabled: boolean) {
  const socketState = useSocket({ enabled });
  const { socket, sessionReady, status } = socketState;

  const [phase, setPhase] = useState<ChatPhase>("idle");
  const [roomId, setRoomId] = useState<string | null>(null);
  const [partnerAlias, setPartnerAlias] = useState<string>("Stranger");
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [partnerTyping, setPartnerTyping] = useState<boolean>(false);
  const [endReason, setEndReason] = useState<ChatEndReason | null>(null);
  const [clearedNotice, setClearedNotice] = useState<boolean>(false);

  const autoJoinedRef = useRef(false);
  const activeRoomRef = useRef<string | null>(null);
  const partnerAliasRef = useRef<string>("Stranger");
  const typingStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingEmitRef = useRef<number>(0);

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
    setMessages([]);
    setPartnerTyping(false);
    setEndReason(null);
    setRoomId(null);
    setPhase("searching");
    socket.emit("queue:join", { language: "any" });
  }, [socket, sessionReady, stopTypingEmitter]);

  // Auto-join matchmaking queue once on initial session readiness
  useEffect(() => {
    if (!enabled || !sessionReady || !socket || autoJoinedRef.current) return;
    autoJoinedRef.current = true;
    socket.emit("queue:join", { language: "any" });
  }, [enabled, sessionReady, socket]);

  // Register real-time chat listeners
  useEffect(() => {
    if (!socket) return;

    const handleWaiting = () => {
      setPhase("searching");
      setRoomId(null);
      setPartnerTyping(false);
    };

    const handleMatched = (payload: ServerMatchedPayload) => {
      const alias = payload.partnerAlias || "Stranger";
      setRoomId(payload.roomId);
      setPartnerAlias(alias);
      setPartnerTyping(false);
      setEndReason(null);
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

    const handleMessage = (payload: ServerMessagePayload) => {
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
        setPartnerTyping(false);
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

    const handleTyping = (payload: ServerTypingPayload) => {
      if (payload.roomId !== activeRoomRef.current) return;
      setPartnerTyping(Boolean(payload.isTyping));
    };

    const handleEnded = (payload: ServerEndedPayload) => {
      if (activeRoomRef.current && payload.roomId !== activeRoomRef.current) return;
      stopTypingEmitter();
      setPartnerTyping(false);
      setRoomId(null);
      setEndReason(payload.reason);
      setPhase("ended");
      setMessages((prev) => [
        ...prev,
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
    socket.on("chat:message", handleMessage);
    socket.on("chat:typing", handleTyping);
    socket.on("chat:ended", handleEnded);

    return () => {
      socket.off("queue:waiting", handleWaiting);
      socket.off("chat:matched", handleMatched);
      socket.off("chat:message", handleMessage);
      socket.off("chat:typing", handleTyping);
      socket.off("chat:ended", handleEnded);
    };
  }, [socket, stopTypingEmitter]);

  const isOffline = status === "disconnected" || status === "banned";
  const effectivePhase: ChatPhase = isOffline && phase === "searching" ? "idle" : phase;
  const effectivePartnerTyping = isOffline ? false : partnerTyping;

  useEffect(() => {
    return () => {
      if (typingStopTimerRef.current) {
        clearTimeout(typingStopTimerRef.current);
      }
    };
  }, []);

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
      socket.emit("chat:message", { roomId: currentRoom, tempId, text });
    },
    [socket, phase, stopTypingEmitter]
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

      if (typingStopTimerRef.current) {
        clearTimeout(typingStopTimerRef.current);
      }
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
    const currentRoom = activeRoomRef.current;
    setMessages([]);
    setPartnerTyping(false);
    setEndReason(null);
    setRoomId(null);
    setPhase("searching");

    if (currentRoom) {
      socket.emit("chat:skip", { roomId: currentRoom });
    } else {
      socket.emit("queue:join", { language: "any" });
    }
  }, [socket, sessionReady, stopTypingEmitter]);

  const stopChat = useCallback(() => {
    if (!socket) return;
    stopTypingEmitter();
    const currentRoom = activeRoomRef.current;
    setPartnerTyping(false);

    if (currentRoom) {
      socket.emit("chat:stop", { roomId: currentRoom });
      return;
    }

    if (phase === "searching") {
      socket.emit("queue:leave");
      setPhase("idle");
    }
  }, [socket, phase, stopTypingEmitter]);

  const clearHistory = useCallback(async () => {
    await clearAllLocalChats();
    setMessages((prev) => prev.filter((m) => m.sender === "system"));
    setClearedNotice(true);
    setTimeout(() => setClearedNotice(false), 2000);
  }, []);

  return {
    ...socketState,
    phase: effectivePhase,
    roomId,
    partnerAlias,
    messages,
    partnerTyping: effectivePartnerTyping,
    endReason,
    clearedNotice,
    startSearch,
    sendMessage,
    setTyping,
    skipChat,
    stopChat,
    clearHistory,
  };
}
