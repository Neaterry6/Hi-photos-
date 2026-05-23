import React, { useEffect, useMemo, useState } from "react";
import { addDoc, collection, doc, onSnapshot, orderBy, query, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { UserProfile } from "../types";
import { Send } from "lucide-react";

interface DirectMessagesProps {
  onViewUserProfile?: (userId: string, userName: string, userAvatar?: string) => void;
}

interface DmThread {
  id: string;
  participants: string[];
  participantProfiles?: Record<string, { displayName: string; photoURL?: string }>;
  lastMessage?: string;
  updatedAt?: any;
}

export default function DirectMessages({ onViewUserProfile }: DirectMessagesProps) {
  const currentUser = auth.currentUser;
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [threads, setThreads] = useState<DmThread[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [text, setText] = useState("");

  useEffect(() => {
    const unsub = onSnapshot(collection(db, "users"), (snap) => {
      const list: UserProfile[] = [];
      snap.forEach((d) => list.push(d.data() as UserProfile));
      setUsers(list.filter(u => u.id !== currentUser?.uid));
    });
    return () => unsub();
  }, [currentUser?.uid]);

  useEffect(() => {
    if (!currentUser) return;
    const qy = query(collection(db, "dmThreads"), orderBy("updatedAt", "desc"));
    const unsub = onSnapshot(qy, (snap) => {
      const list: DmThread[] = [];
      snap.forEach((d) => {
        const data = d.data() as DmThread;
        if (data.participants?.includes(currentUser.uid)) list.push({ id: d.id, ...data });
      });
      setThreads(list);
    });
    return () => unsub();
  }, [currentUser]);

  useEffect(() => {
    if (!activeThreadId) return;
    const qy = query(collection(db, "dmThreads", activeThreadId, "messages"), orderBy("createdAt", "asc"));
    const unsub = onSnapshot(qy, (snap) => {
      const list: any[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
      setMessages(list);
    });
    return () => unsub();
  }, [activeThreadId]);

  const selectedThread = useMemo(() => threads.find(t => t.id === activeThreadId) || null, [threads, activeThreadId]);

  const openOrCreate = async () => {
    if (!currentUser || !selectedUserId) return;
    const existing = threads.find(t => t.participants.includes(selectedUserId));
    if (existing) {
      setActiveThreadId(existing.id);
      return;
    }
    const me = users.find(u => u.id === currentUser.uid);
    const other = users.find(u => u.id === selectedUserId);
    const ref = doc(collection(db, "dmThreads"));
    await setDoc(ref, {
      participants: [currentUser.uid, selectedUserId],
      participantProfiles: {
        [currentUser.uid]: { displayName: currentUser.displayName || me?.displayName || "You", photoURL: currentUser.photoURL || me?.photoURL || "" },
        [selectedUserId]: { displayName: other?.displayName || "User", photoURL: other?.photoURL || "" }
      },
      lastMessage: "",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    setActiveThreadId(ref.id);
  };

  const sendMessage = async () => {
    if (!currentUser || !activeThreadId || !text.trim()) return;
    const clean = text.trim();
    await addDoc(collection(db, "dmThreads", activeThreadId, "messages"), {
      text: clean,
      senderId: currentUser.uid,
      senderName: currentUser.displayName || "User",
      senderAvatar: currentUser.photoURL || "",
      createdAt: serverTimestamp()
    });
    await setDoc(doc(db, "dmThreads", activeThreadId), { lastMessage: clean, updatedAt: serverTimestamp() }, { merge: true });
    setText("");
  };

  return <div className="grid md:grid-cols-3 gap-4">
    <div className="bg-white rounded-2xl border p-4 space-y-3">
      <h3 className="font-bold">Inbox</h3>
      <div className="flex gap-2">
        <select value={selectedUserId} onChange={(e)=>setSelectedUserId(e.target.value)} className="flex-1 border rounded-lg px-2 py-1 text-sm">
          <option value="">Start DM with...</option>
          {users.map(u => <option key={u.id} value={u.id}>{u.displayName}</option>)}
        </select>
        <button onClick={openOrCreate} className="px-3 py-1 rounded-lg bg-red-600 text-white text-sm">Open</button>
      </div>
      <div className="space-y-2 max-h-[55vh] overflow-auto">
        {threads.map(t => {
          const otherId = t.participants.find(p => p !== currentUser?.uid) || "";
          const profile = t.participantProfiles?.[otherId];
          return <button key={t.id} onClick={()=>setActiveThreadId(t.id)} className="w-full text-left border rounded-xl p-2 hover:bg-gray-50">
            <div className="font-semibold text-sm">{profile?.displayName || "Conversation"}</div>
            <div className="text-xs text-gray-500 truncate">{t.lastMessage || "No messages yet"}</div>
          </button>
        })}
      </div>
    </div>
    <div className="md:col-span-2 bg-white rounded-2xl border p-4 flex flex-col min-h-[60vh]">
      {selectedThread ? <>
        <div className="pb-3 border-b mb-3 flex items-center justify-between">
          <h4 className="font-bold">{(() => {
            const otherId = selectedThread.participants.find(p => p !== currentUser?.uid) || "";
            return selectedThread.participantProfiles?.[otherId]?.displayName || "Chat";
          })()}</h4>
          <button onClick={() => {
            const otherId = selectedThread.participants.find(p => p !== currentUser?.uid) || "";
            const p = selectedThread.participantProfiles?.[otherId];
            onViewUserProfile?.(otherId, p?.displayName || "User", p?.photoURL);
          }} className="text-xs text-red-600 font-semibold">View profile</button>
        </div>
        <div className="flex-1 overflow-auto space-y-2">
          {messages.map(m => <div key={m.id} className={`max-w-[75%] p-2 rounded-xl text-sm ${m.senderId===currentUser?.uid ? "ml-auto bg-red-600 text-white" : "bg-gray-100"}`}>{m.text}</div>)}
        </div>
        <div className="mt-3 flex gap-2">
          <input value={text} onChange={(e)=>setText(e.target.value)} onKeyDown={(e)=>e.key==="Enter"&&sendMessage()} className="flex-1 border rounded-xl px-3 py-2 text-sm" placeholder="Type a message" />
          <button onClick={sendMessage} className="px-3 rounded-xl bg-red-600 text-white"><Send size={16}/></button>
        </div>
      </> : <div className="m-auto text-gray-500 text-sm">Select or start a DM to chat.</div>}
    </div>
  </div>
}
