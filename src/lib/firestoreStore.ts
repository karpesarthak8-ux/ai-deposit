import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "./firebase.ts";
import type { SavedAdvisoryRecord } from "./types.ts";

export async function ensureUserProfile(uid: string, displayName: string): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, "users", uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        displayName: displayName.slice(0, 120) || "Farmer",
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAdvisoryToFirestore(
  userId: string,
  payload: Omit<SavedAdvisoryRecord, "id" | "userId" | "createdAtMs">
): Promise<string> {
  const advisoryId = `adv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const path = `users/${userId}/advisories/${advisoryId}`;
  try {
    await setDoc(doc(db, "users", userId, "advisories", advisoryId), {
      userId,
      queryMarathi: (payload.queryMarathi || "Marathi farmer query").slice(0, 2000),
      matchedTitleMr: (payload.matchedTitleMr || "कृषी सल्ला").slice(0, 300),
      matchedTitleEn: (payload.matchedTitleEn || "Agronomy Advisory").slice(0, 300),
      cosineSimilarity: Number(payload.cosineSimilarity) || 0,
      diagnosisMarathi: (payload.diagnosisMarathi || "पीक तपासणी").slice(0, 500),
      marathiReply: (payload.marathiReply || "कृषी सल्ला उपलब्ध आहे.").slice(0, 2000),
      urgencyLevel: payload.urgencyLevel,
      department: payload.department.slice(0, 64) || "other",
      createdAt: serverTimestamp(),
    });
    return advisoryId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAdvisoryTriage(
  userId: string,
  advisoryId: string,
  urgencyLevel: SavedAdvisoryRecord["urgencyLevel"],
  department: string
): Promise<void> {
  const path = `users/${userId}/advisories/${advisoryId}`;
  try {
    await updateDoc(doc(db, "users", userId, "advisories", advisoryId), {
      urgencyLevel,
      department: department.slice(0, 64) || "other",
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAdvisoryFromFirestore(
  userId: string,
  advisoryId: string
): Promise<void> {
  const path = `users/${userId}/advisories/${advisoryId}`;
  try {
    await deleteDoc(doc(db, "users", userId, "advisories", advisoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeUserAdvisories(
  userId: string,
  onData: (records: SavedAdvisoryRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${userId}/advisories`;
  const q = query(
    collection(db, "users", userId, "advisories"),
    where("userId", "==", userId)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: SavedAdvisoryRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        const createdAtMs =
          typeof data.createdAt?.toMillis === "function" ? data.createdAt.toMillis() : Date.now();
        return {
          id: d.id,
          userId: String(data.userId || userId),
          queryMarathi: String(data.queryMarathi || ""),
          matchedTitleMr: String(data.matchedTitleMr || ""),
          matchedTitleEn: String(data.matchedTitleEn || ""),
          cosineSimilarity: Number(data.cosineSimilarity || 0),
          diagnosisMarathi: String(data.diagnosisMarathi || ""),
          marathiReply: String(data.marathiReply || ""),
          urgencyLevel: (data.urgencyLevel as SavedAdvisoryRecord["urgencyLevel"]) || "unassessed",
          department: String(data.department || "other"),
          createdAtMs,
        };
      });
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

export async function saveChatMessageToFirestore(
  userId: string,
  role: "user" | "assistant",
  persona: string,
  content: string
): Promise<void> {
  const messageId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const path = `users/${userId}/chatMessages/${messageId}`;
  try {
    await setDoc(doc(db, "users", userId, "chatMessages", messageId), {
      userId,
      role,
      persona: persona.slice(0, 64) || "agronomy",
      content: (content || " ").slice(0, 10000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function clearUserChatMessagesFromFirestore(userId: string): Promise<void> {
  const path = `users/${userId}/chatMessages`;
  try {
    const q = query(
      collection(db, "users", userId, "chatMessages"),
      where("userId", "==", userId)
    );
    const snapshot = await getDocs(q);
    await Promise.all(
      snapshot.docs.map((d) => deleteDoc(doc(db, "users", userId, "chatMessages", d.id)))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeUserChatMessages(
  userId: string,
  onData: (
    messages: Array<{ id: string; role: "user" | "model"; persona: string; text: string; createdAtMs: number }>
  ) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${userId}/chatMessages`;
  const q = query(
    collection(db, "users", userId, "chatMessages"),
    where("userId", "==", userId)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => {
        const data = d.data();
        const createdAtMs =
          typeof data.createdAt?.toMillis === "function" ? data.createdAt.toMillis() : Date.now();
        return {
          id: d.id,
          role: data.role === "assistant" ? ("model" as const) : ("user" as const),
          persona: String(data.persona || "agronomy"),
          text: String(data.content || ""),
          createdAtMs,
        };
      });
      items.sort((a, b) => a.createdAtMs - b.createdAtMs);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}
