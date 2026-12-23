"use client";

import { useCallback, useEffect, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { getConversation, saveMessage } from "@/lib/db-local";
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
   * When true, incoming `friend:message` events are persisted to IndexedDB
   * and surfaced via `incomingFriendNotice` (used outside `/friends`, e.g. `/chat`).
   */
  notifyIncomingFriendMessages?: boolean;
}

export function useSocket({
  enabled,
  notifyIncomingFriendMessages = false,
}: UseSocketOptions) {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [status, setStatus] = useState<SocketConnectionStatus>("connecting");
  const [onlineCount, setOnlineCount] = useState<number>(0);
  const [sessionReady, setSessionReady] = useState<boolean>(false);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [bannedInfo, setBannedInfo] = useState<BannedInfo | null>(null);
  const [lastWarning, setLastWarning] = useState<SafetyWarning | null>(null);
  const [incomingFriendNotice, setIncomingFriendNotice] =
    useState<IncomingFriendNotice | null>(null);

  const clearWarning = useCallback(() => {
    setLastWarning(null);
  }, []);

  const clearFriendNotice = useCallback(() => {
    setIncomingFriendNotice(null);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const instance = io(siteConfig.wsUrl, {
      withCredentials: true,
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      randomizationFactor: 0.5,
    });

    const initSession = () => {
      const deviceSecret = getOrCreateDeviceSecret();
      instance.emit("session:init", { deviceSecret });
    };

    instance.on("connect", () => {
      setSocket(instance);
      setStatus("connected");
      initSession();
    });

    instance.on("session:ready", (payload: { deviceId: string; onlineCount: number }) => {
      setCachedDeviceId(payload.deviceId);
      setDeviceId(payload.deviceId);
      setOnlineCount(payload.onlineCount);
      setSessionReady(true);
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
    });

    instance.on("error:banned", (payload: BannedInfo) => {
      setBannedInfo({
        reason: payload?.reason || "Your device has been banned.",
        expiresAt: payload?.expiresAt,
      });
      setSessionReady(false);
      setStatus("banned");
    });

    if (notifyIncomingFriendMessages) {
      instance.on("friend:message", (payload: IncomingFriendMessagePayload) => {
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
    }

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

    instance.on("connect_error", () => {
      setStatus((prev) => (prev === "banned" ? "banned" : "reconnecting"));
    });

    return () => {
      instance.removeAllListeners();
      instance.disconnect();
      setSocket(null);
      setSessionReady(false);
    };
  }, [enabled, notifyIncomingFriendMessages]);

  return {
    socket,
    status,
    onlineCount,
    sessionReady,
    deviceId,
    bannedInfo,
    lastWarning,
    clearWarning,
    incomingFriendNotice,
    clearFriendNotice,
  };
}
