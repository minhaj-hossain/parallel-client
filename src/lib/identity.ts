const DEVICE_SECRET_KEY = "whispr_device_secret";
const DEVICE_ID_KEY = "whispr_device_id";
const SOUND_ENABLED_KEY = "whispr_sound_enabled";

// Matches parallel-server sessionInitSchema (16..128 chars) with 256 bits of entropy
const SECRET_BYTE_LENGTH = 32;

// Fallback if localStorage is blocked in strict private-browsing contexts
let ephemeralSecret: string | null = null;
let ephemeralDeviceId: string | null = null;

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

function generateDeviceSecret(): string {
  const bytes = new Uint8Array(SECRET_BYTE_LENGTH);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function isValidSecret(value: string | null): value is string {
  return typeof value === "string" && value.length >= 16 && value.length <= 128;
}

export function getOrCreateDeviceSecret(): string {
  if (!isBrowser()) {
    throw new Error("getOrCreateDeviceSecret() can only be called in the browser.");
  }

  try {
    const stored = window.localStorage.getItem(DEVICE_SECRET_KEY);
    if (isValidSecret(stored)) {
      return stored;
    }

    const secret = generateDeviceSecret();
    window.localStorage.setItem(DEVICE_SECRET_KEY, secret);
    return secret;
  } catch {
    if (!ephemeralSecret) {
      ephemeralSecret = generateDeviceSecret();
    }
    return ephemeralSecret;
  }
}

export function getCachedDeviceId(): string | null {
  if (!isBrowser()) return null;
  try {
    return window.localStorage.getItem(DEVICE_ID_KEY) ?? ephemeralDeviceId;
  } catch {
    return ephemeralDeviceId;
  }
}

export function setCachedDeviceId(deviceId: string): void {
  if (!isBrowser()) return;
  ephemeralDeviceId = deviceId;
  try {
    window.localStorage.setItem(DEVICE_ID_KEY, deviceId);
  } catch {
    // Keep in-memory copy when storage is unavailable
  }
}

export function getSoundEnabled(): boolean {
  if (!isBrowser()) return true;
  try {
    const value = window.localStorage.getItem(SOUND_ENABLED_KEY);
    return value === null ? true : value === "true";
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(SOUND_ENABLED_KEY, enabled ? "true" : "false");
  } catch {
    // Ignore storage errors in restricted privacy contexts
  }
}

export function resetLocalIdentity(): void {
  ephemeralSecret = null;
  ephemeralDeviceId = null;
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(DEVICE_SECRET_KEY);
    window.localStorage.removeItem(DEVICE_ID_KEY);
  } catch {
    // Ignore storage errors in restricted privacy contexts
  }
}

export function getLocalIdentity(): { deviceSecret: string; deviceId: string | null } {
  return {
    deviceSecret: getOrCreateDeviceSecret(),
    deviceId: getCachedDeviceId(),
  };
}
