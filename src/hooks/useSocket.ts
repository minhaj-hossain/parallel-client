"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  deleteConversation,
  getConversation,
  markConversationDisconnected,
  saveMessage,
} from "@/lib/db-local";
import { getOrCreateDeviceSecret, setCachedDeviceId } from "@/lib/identity";
import { siteConfig } from "@/lib/siteConfig";

export type SocketConnectionStatus =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected"
  | "banned";

export interface BannedInfo {
  reason: string;
  expiresAt?: string;
}

export interface SafetyWarning {
  code: string;
  message: string;
}

export interface IncomingFriendNotice {
  friendshipId: string;
  alias: string;
  preview: string;
  unreadCount: number;
  senderCount: number;
  unreadByFriend: Record<string, number>;
}

interface IncomingFriendMessagePayload {
  friendshipId: string;
  id: string;
  sender: "me" | "friend";
  text: string;
  sentAt: string;
  filtered?: boolean;
}

interface UseSocketOptions {
  enabled: boolean;
  /**
   * Declares the socket's purpose so `/friends` never hijacks an active `/chat` room.
   */
  mode?: "chat" | "friends";
  /**
   * Optional getter returning the currently active roomId for safe reconnect handoffs.
   */
  getLastRoomId?: () => string | null;
  /**
   * When true, incoming `friend:message` events are persisted to IndexedDB
   * and surfaced via `incomingFriendNotice` (used outside `/friends`, e.g. `/chat`).
   */
  notifyIncomingFriendMessages?: boolean;
}

export function useSocket({
  enabled,
  mode = "chat",
  getLastRoomId,
  notifyIncomingFriendMessages = false,
}: UseSocketOptions) {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [status, setStatus] = useState<SocketConnectionStatus>("connecting");
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [onlineCount, setOnlineCount] = useState<number>(0);
  const [sessionReady, setSessionReady] = useState<boolean>(false);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [bannedInfo, setBannedInfo] = useState<BannedInfo | null>(null);
  const [lastWarning, setLastWarning] = useState<SafetyWarning | null>(null);
  const [incomingFriendNotice, setIncomingFriendNotice] =
    useState<IncomingFriendNotice | null>(null);

  const getLastRoomIdRef = useRef(getLastRoomId);
  useEffect(() => {
    getLastRoomIdRef.current = getLastRoomId;
  }, [getLastRoomId]);

  const notifyFriendRef = useRef(notifyIncomingFriendMessages);
  useEffect(() => {
    notifyFriendRef.current = notifyIncomingFriendMessages;
  }, [notifyIncomingFriendMessages]);

  const clearWarning = useCallback(() => {
    setLastWarning(null);
  }, []);

  const clearFriendNotice = useCallback(() => {
    setIncomingFriendNotice(null);
  }, []);

  const socketRef = useRef<Socket | null>(null);
  const retryConnection = useCallback(() => {
    const instance = socketRef.current;
    if (!instance) return;
    setBannedInfo(null);
    setConnectionError(null);
    setSessionReady(false);
    setStatus("connecting");
    instance.connect();
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const instance = io(siteConfig.wsUrl, {
      withCredentials: true,
      // Default polling -> WebSocket upgrade works reliably across proxies & sleeping free tiers
      transports: ["polling", "websocket"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      randomizationFactor: 0.5,
    });
    socketRef.current = instance;

    let sessionRetryTimer: ReturnType<typeof setTimeout> | null = null;
    let sessionRetryAttempt = 0;

    const clearSessionRetry = () => {
      if (sessionRetryTimer) {
        clearTimeout(sessionRetryTimer);
        sessionRetryTimer = null;
      }
    };

    const initSession = () => {
      clearSessionRetry();
      const deviceSecret = getOrCreateDeviceSecret();
      const lastRoomId = getLastRoomIdRef.current?.() ?? undefined;
      instance.emit("session:init", {
        deviceSecret,
        mode,
        ...(lastRoomId ? { lastRoomId } : {}),
      });
    };

    instance.on("connect", () => {
      sessionRetryAttempt = 0;
      setConnectionError(null);
      setSocket(instance);
      setStatus("connected");
      initSession();
    });

    instance.on("session:ready", (payload: { deviceId: string; onlineCount: number }) => {
      clearSessionRetry();
      sessionRetryAttempt = 0;
      setCachedDeviceId(payload.deviceId);
      setDeviceId(payload.deviceId);
      setOnlineCount(payload.onlineCount);
      setSessionReady(true);
    });

    instance.on("session:replaced", () => {
      clearSessionRetry();
      setSessionReady(false);
      setStatus("disconnected");
      setLastWarning({
        code: "SESSION_REPLACED",
        message: "This chat was resumed in another tab.",
      });
    });

    instance.on("presence:count", (payload: { onlineCount: number }) => {
      if (typeof payload?.onlineCount === "number") {
        setOnlineCount(payload.onlineCount);
      }
    });

    instance.on("safety:warning", (payload: SafetyWarning) => {
      if (payload?.message) {
        setLastWarning(payload);
      }
      if (payload?.code === "SESSION_ERROR" && instance.connected && sessionRetryAttempt < 5) {
        sessionRetryAttempt += 1;
        const delay = Math.min(1000 * 2 ** (sessionRetryAttempt - 1), 10_000);
        clearSessionRetry();
        sessionRetryTimer = setTimeout(() => {
          sessionRetryTimer = null;
          if (instance.connected) initSession();
        }, delay);
      }
    });

    instance.on("error:banned", (payload: BannedInfo) => {
      setBannedInfo({
        reason: payload?.reason || "Your device has been banned.",
        expiresAt: payload?.expiresAt,
      });
      setSessionReady(false);
      setStatus("banned");
    });

    instance.on("friend:message", (payload: IncomingFriendMessagePayload) => {
      if (!notifyFriendRef.current) return;
      if (!payload || payload.sender !== "friend" || !payload.friendshipId || !payload.id) {
        return;
      }
      const sentAtMs = Date.parse(payload.sentAt) || Date.now();
      const preview =
        payload.text.length > 60 ? `${payload.text.slice(0, 60)}…` : payload.text;

      void (async () => {
        let alias = "Friend";
        try {
          const existing = await getConversation(payload.friendshipId);
          if (existing?.alias) {
            alias = existing.alias;
          }
          await saveMessage(
            {
              id: payload.id,
              conversationId: payload.friendshipId,
              sender: "stranger",
              text: payload.text,
              sentAt: sentAtMs,
              filtered: payload.filtered,
            },
            {
              type: "friend",
              alias,
              friendshipId: payload.friendshipId,
            }
          );
        } catch {
          // Non-fatal if IndexedDB is blocked
        }

        setIncomingFriendNotice((prev) => {
          const nextMap = {
            ...(prev?.unreadByFriend ?? {}),
            [payload.friendshipId]:
              (prev?.unreadByFriend?.[payload.friendshipId] ?? 0) + 1,
          };
          const unreadCount = Object.values(nextMap).reduce((sum, n) => sum + n, 0);
          const senderCount = Object.keys(nextMap).length;
          return {
            friendshipId: payload.friendshipId,
            alias,
            preview,
            unreadCount,
            senderCount,
            unreadByFriend: nextMap,
          };
        });
      })();
    });

    instance.on(
      "friend:removed",
      (payload: { friendshipId?: string; removedBy?: "you" | "other" }) => {
        if (!payload?.friendshipId) return;
        const fid = payload.friendshipId;
        if (payload.removedBy === "you") {
          void deleteConversation(fid).catch(() => {});
        } else {
          void markConversationDisconnected(fid).catch(() => {});
        }
        setIncomingFriendNotice((prev) => {
          if (!prev || !(fid in prev.unreadByFriend)) return prev;
          const nextMap = { ...prev.unreadByFriend };
          delete nextMap[fid];
          const unreadCount = Object.values(nextMap).reduce((sum, n) => sum + n, 0);
          const senderCount = Object.keys(nextMap).length;
          if (senderCount === 0) return null;
          return { ...prev, unreadCount, senderCount, unreadByFriend: nextMap };
        });
      }
    );

    instance.on("disconnect", (reason) => {
      setSessionReady(false);
      if (reason === "io server disconnect") {
        setStatus((prev) => (prev === "banned" ? "banned" : "disconnected"));
      } else {
        setStatus("reconnecting");
      }
    });

    instance.io.on("reconnect_attempt", () => {
      setStatus((prev) => (prev === "banned" ? "banned" : "reconnecting"));
    });

    instance.on("connect_error", (err) => {
      setConnectionError(err?.message || "Connection failed");
      setStatus((prev) => (prev === "banned" ? "banned" : "reconnecting"));
    });

    return () => {
      clearSessionRetry();
      instance.removeAllListeners();
      instance.disconnect();
      if (socketRef.current === instance) {
        socketRef.current = null;
      }
      setSocket(null);
      setSessionReady(false);
    };
  }, [enabled, mode]);

  return {
    socket,
    status,
    connectionError,
    onlineCount,
    sessionReady,
    deviceId,
    bannedInfo,
    lastWarning,
    clearWarning,
    incomingFriendNotice,
    clearFriendNotice,
    retryConnection,
  };
}
