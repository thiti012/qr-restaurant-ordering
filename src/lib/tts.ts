import type { OrderDTO } from "./order-types";

function formatSpokenBaht(amount: number): string {
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
}

export function buildThaiOrderAnnouncement(
  order: Pick<OrderDTO, "orderNumber" | "tableNumber" | "totalAmount" | "items">,
): string {
  const itemSummary = order.items
    .map((item) => `${item.itemNameSnapshot} ${item.quantity} รายการ`)
    .join(" ");

  const tablePart = order.tableNumber ? ` โต๊ะ ${order.tableNumber}` : "";
  const itemsPart = itemSummary ? ` ${itemSummary}` : "";

  return `มีออเดอร์ใหม่ หมายเลข ${order.orderNumber}${tablePart}${itemsPart} รวม ${formatSpokenBaht(order.totalAmount)} บาท`;
}

export function playNotificationChime(): void {
  if (typeof window === "undefined") return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.46);
  } catch {
    // Browser autoplay policies may block Web Audio before user gesture
  }
}

export function speakThaiText(text: string): Promise<void> {
  return new Promise((resolve) => {
    if (
      typeof window === "undefined" ||
      !("speechSynthesis" in window) ||
      typeof SpeechSynthesisUtterance === "undefined"
    ) {
      playNotificationChime();
      resolve();
      return;
    }

    try {
      const synth = window.speechSynthesis;
      const voices = synth.getVoices();
      const thaiVoice = voices.find((v) =>
        v.lang.toLowerCase().startsWith("th"),
      );

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "th-TH";
      utterance.rate = 0.96;
      utterance.pitch = 1.0;
      if (thaiVoice) {
        utterance.voice = thaiVoice;
      }

      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };

      utterance.onend = done;
      utterance.onerror = () => {
        playNotificationChime();
        done();
      };

      // Safety fallback timeout in case browser speechSynthesis stalls
      setTimeout(done, 8000);

      synth.speak(utterance);
    } catch {
      playNotificationChime();
      resolve();
    }
  });
}
