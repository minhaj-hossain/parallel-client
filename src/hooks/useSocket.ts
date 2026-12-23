"use client";

import { useCallback, useEffect, useState } from "react";
import { io, type Socket } from "socket.io-client";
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

interface UseSocketOptions {
  enabled: boolean;
}

export function useSocket({ enabled }: UseSocketOptions) {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [status, setStatus] = useState<SocketConnectionStatus>("connecting");
  const [onlineCount, setOnlineCount] = useState<number>(0);
  const [sessionReady, setSessionReady] = useState<boolean>(false);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [bannedInfo, setBannedInfo] = useState<BannedInfo | null>(null);
  const [lastWarning, setLastWarning] = useState<SafetyWarning | null>(null);

  const clearWarning = useCallback(() => {
    setLastWarning(null);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const instance = io(siteConfig.wsUrl, {
      withCredentials: true,
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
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
  }, [enabled]);

  return {
    socket,
    status,
    onlineCount,
    sessionReady,
    deviceId,
    bannedInfo,
    lastWarning,
    clearWarning,
  };
}
