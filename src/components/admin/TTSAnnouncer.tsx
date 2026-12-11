"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Volume2, VolumeX } from "lucide-react";
import type { OrderDTO } from "@/lib/order-types";
import { buildThaiOrderAnnouncement, speakThaiText } from "@/lib/tts";

const STORAGE_KEY = "admin_tts_enabled";
const PREF_EVENT = "tts-pref-change";

function subscribeTtsPref(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(PREF_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(PREF_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function TTSAnnouncer({
  defaultEnabled = true,
}: {
  defaultEnabled?: boolean;
}) {
  const enabled = useSyncExternalStore(
    subscribeTtsPref,
    () => {
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved === "true") return true;
        if (saved === "false") return false;
      } catch {
        // Ignore storage errors
      }
      return defaultEnabled;
    },
    () => defaultEnabled,
  );

  const [lastAnnouncement, setLastAnnouncement] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);

  const queueRef = useRef<string[]>([]);
  const processingRef = useRef(false);

  const drainQueue = useCallback(async () => {
    if (processingRef.current) return;
    processingRef.current = true;
    setSpeaking(true);

    try {
      while (queueRef.current.length > 0) {
        const nextText = queueRef.current.shift();
        if (!nextText) continue;
        setLastAnnouncement(nextText);
        await speakThaiText(nextText);
      }
    } finally {
      processingRef.current = false;
      setSpeaking(false);
    }
  }, []);

  const enqueueSpeech = useCallback(
    (text: string) => {
      queueRef.current.push(text);
      void drainQueue();
    },
    [drainQueue],
  );

  useEffect(() => {
    const handler = (event: Event) => {
      if (!enabled) return;
      const custom = event as CustomEvent<OrderDTO[]>;
      const newOrders = custom.detail ?? [];
      for (const order of newOrders) {
        enqueueSpeech(buildThaiOrderAnnouncement(order));
      }
    };

    window.addEventListener("admin-new-orders", handler);
    return () => window.removeEventListener("admin-new-orders", handler);
  }, [enabled, enqueueSpeech]);

  const toggleEnabled = () => {
    const next = !enabled;
    try {
      window.localStorage.setItem(STORAGE_KEY, String(next));
      window.dispatchEvent(new Event(PREF_EVENT));
    } catch {
      // Ignore
    }
    if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
      queueRef.current = [];
      window.speechSynthesis.cancel();
    }
  };

  const handleTestVoice = () => {
    const sample =
      "มีออเดอร์ใหม่ หมายเลข 001 ขนมจีนน้ำเงี้ยว 2 รายการ รวม 120 บาท";
    enqueueSpeech(sample);
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#e8ded1] bg-white px-3.5 py-2 shadow-sm">
      <button
        type="button"
        id="tts-toggle-button"
        onClick={toggleEnabled}
        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
          enabled
            ? "bg-[#2e6f40] text-white"
            : "bg-[#f3ece1] text-[#685d54]"
        }`}
      >
        {enabled ? (
          <Volume2 className="h-3.5 w-3.5" />
        ) : (
          <VolumeX className="h-3.5 w-3.5" />
        )}
        <span>{enabled ? "เสียงแจ้งเตือน: เปิด" : "เสียงแจ้งเตือน: ปิด"}</span>
      </button>

      <button
        type="button"
        id="tts-test-button"
        onClick={handleTestVoice}
        className="rounded-xl border border-[#e8ded1] bg-[#faf7f2] px-3 py-1.5 text-xs font-bold text-[#1f1a17] hover:bg-[#f3ece1]"
      >
        {speaking ? "กำลังอ่านเสียง..." : "ทดสอบเสียง"}
      </button>

      {lastAnnouncement && (
        <span className="max-w-xs truncate text-[11px] text-[#685d54]">
          ล่าสุด: {lastAnnouncement}
        </span>
      )}
    </div>
  );
}
