import { openDB, type DBSchema, type IDBPDatabase } from "idb";

export type ConversationType = "random" | "friend";
export type MessageSender = "me" | "stranger" | "system";

export interface LocalConversation {
  id: string;
  type: ConversationType;
  alias: string;
  friendshipId?: string;
  lastMessagePreview?: string;
  disconnected?: boolean;
  updatedAt: number;
}

export interface LocalMessage {
  id: string;
  conversationId: string;
  sender: MessageSender;
  text: string;
  sentAt: number;
  editedAt?: number;
  seenAt?: number;
  filtered?: boolean;
}

interface WhisprLocalDB extends DBSchema {
  conversations: {
    key: string;
    value: LocalConversation;
    indexes: {
      "by-updated": number;
    };
  };
  messages: {
    key: string;
    value: LocalMessage;
    indexes: {
      "by-conversation": string;
      "by-conversation-time": [string, number];
    };
  };
}

const DB_NAME = "whispr-local";
const DB_VERSION = 1;
const PREVIEW_MAX_LENGTH = 80;

let dbPromise: Promise<IDBPDatabase<WhisprLocalDB>> | null = null;

export function isIndexedDBAvailable(): boolean {
  return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
}

function getLocalDb(): Promise<IDBPDatabase<WhisprLocalDB>> {
  if (!isIndexedDBAvailable()) {
    return Promise.reject(new Error("IndexedDB is not available in this environment."));
  }

  if (!dbPromise) {
    dbPromise = openDB<WhisprLocalDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("conversations")) {
          const convStore = db.createObjectStore("conversations", { keyPath: "id" });
          convStore.createIndex("by-updated", "updatedAt");
        }

        if (!db.objectStoreNames.contains("messages")) {
          const msgStore = db.createObjectStore("messages", { keyPath: "id" });
          msgStore.createIndex("by-conversation", "conversationId");
          msgStore.createIndex("by-conversation-time", ["conversationId", "sentAt"]);
        }
      },
      blocked() {
        console.warn("[whispr-local] IndexedDB upgrade blocked by another open tab.");
      },
      terminated() {
        dbPromise = null;
      },
    }).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }

  return dbPromise;
}

export async function upsertConversation(conversation: LocalConversation): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  const db = await getLocalDb();
  await db.put("conversations", conversation);
}

export async function getConversation(id: string): Promise<LocalConversation | undefined> {
  if (!isIndexedDBAvailable()) return undefined;
  const db = await getLocalDb();
  return db.get("conversations", id);
}

export async function listConversations(type?: ConversationType): Promise<LocalConversation[]> {
  if (!isIndexedDBAvailable()) return [];
  const db = await getLocalDb();
  const all = await db.getAllFromIndex("conversations", "by-updated");
  // Index returns oldest -> newest; reverse for newest-first display
  all.reverse();
  return type ? all.filter((item) => item.type === type) : all;
}

export async function deleteConversation(id: string): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  const db = await getLocalDb();
  const tx = db.transaction(["conversations", "messages"], "readwrite");

  await tx.objectStore("conversations").delete(id);

  const msgIndex = tx.objectStore("messages").index("by-conversation");
  let cursor = await msgIndex.openCursor(IDBKeyRange.only(id));
  while (cursor) {
    await cursor.delete();
    cursor = await cursor.continue();
  }

  await tx.done;
}

export async function clearConversationMessages(id: string): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  const db = await getLocalDb();
  const tx = db.transaction(["conversations", "messages"], "readwrite");

  const msgIndex = tx.objectStore("messages").index("by-conversation");
  let cursor = await msgIndex.openCursor(IDBKeyRange.only(id));
  while (cursor) {
    await cursor.delete();
    cursor = await cursor.continue();
  }

  const convStore = tx.objectStore("conversations");
  const existing = await convStore.get(id);
  if (existing) {
    await convStore.put({ ...existing, lastMessagePreview: undefined });
  }

  await tx.done;
}

export async function markConversationDisconnected(id: string): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  const db = await getLocalDb();
  const existing = await db.get("conversations", id);
  if (!existing) return;
  await db.put("conversations", { ...existing, disconnected: true });
}

export async function saveMessage(
  message: LocalMessage,
  conversationMeta?: Pick<LocalConversation, "type" | "alias" | "friendshipId">
): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  const db = await getLocalDb();
  const tx = db.transaction(["conversations", "messages"], "readwrite");

  await tx.objectStore("messages").put(message);

  const convStore = tx.objectStore("conversations");
  const existing = await convStore.get(message.conversationId);
  const preview =
    message.text.length > PREVIEW_MAX_LENGTH
      ? `${message.text.slice(0, PREVIEW_MAX_LENGTH)}…`
      : message.text;

  await convStore.put({
    id: message.conversationId,
    type: existing?.type ?? conversationMeta?.type ?? "random",
    alias: existing?.alias ?? conversationMeta?.alias ?? "Stranger",
    friendshipId: existing?.friendshipId ?? conversationMeta?.friendshipId,
    lastMessagePreview: preview,
    disconnected: existing?.disconnected,
    updatedAt: Math.max(existing?.updatedAt ?? 0, message.sentAt),
  });

  await tx.done;
}

export async function getMessages(
  conversationId: string,
  limit?: number
): Promise<LocalMessage[]> {
  if (!isIndexedDBAvailable()) return [];
  const db = await getLocalDb();
  const range = IDBKeyRange.bound(
    [conversationId, Number.MIN_SAFE_INTEGER],
    [conversationId, Number.MAX_SAFE_INTEGER]
  );

  const items = await db.getAllFromIndex("messages", "by-conversation-time", range);
  if (typeof limit === "number" && limit > 0 && items.length > limit) {
    return items.slice(items.length - limit);
  }
  return items;
}

export async function updateLocalMessage(
  id: string,
  patch: Pick<LocalMessage, "text" | "editedAt" | "filtered">
): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  const db = await getLocalDb();
  const existing = await db.get("messages", id);
  if (!existing) return;
  await db.put("messages", {
    ...existing,
    text: patch.text,
    editedAt: patch.editedAt,
    ...(patch.filtered !== undefined ? { filtered: patch.filtered } : {}),
  });
}

export async function markOutgoingMessagesSeen(
  conversationId: string,
  messageIds: string[],
  seenAt: number
): Promise<void> {
  if (!isIndexedDBAvailable() || messageIds.length === 0) return;
  const db = await getLocalDb();
  const tx = db.transaction("messages", "readwrite");
  for (const id of messageIds) {
    const existing = await tx.store.get(id);
    if (existing && existing.conversationId === conversationId && !existing.seenAt) {
      await tx.store.put({ ...existing, seenAt });
    }
  }
  await tx.done;
}

export async function clearAllLocalChats(): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  const db = await getLocalDb();
  const tx = db.transaction(["conversations", "messages"], "readwrite");
  await Promise.all([
    tx.objectStore("conversations").clear(),
    tx.objectStore("messages").clear(),
  ]);
  await tx.done;
}