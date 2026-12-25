let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!sharedAudioCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

/**
 * Panggil dari klik tombol "Mulai Pemantauan" agar audio tidak diblokir browser mobile.
 */
export function unlockNotificationAudio(): void {
  const ctx = getAudioContext();
  if (ctx?.state === "suspended") {
    void ctx.resume();
  }
}

/**
 * Memainkan nada double chime lembut (pengingat kesehatan).
 */
export function playReminderChime(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") void ctx.resume();

    const now = ctx.currentTime;
    const notes = [
      { freq: 587.33, start: 0, dur: 0.18 }, // D5
      { freq: 880.0, start: 0.2, dur: 0.28 }, // A5
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(note.freq, now + note.start);
      gain.gain.setValueAtTime(0.001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.12, now + note.start + 0.03);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        now + note.start + note.dur,
      );
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.dur + 0.02);
    }
  } catch {
    // Abaikan jika browser tetap memblokir audio
  }
}

/**
 * Mendaftarkan Service Worker agar notifikasi tampil di bilah atas Android/Desktop.
 */
export async function registerReminderServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }
  try {
    return await navigator.serviceWorker.register("/sw.js");
  } catch {
    return null;
  }
}

/**
 * Menampilkan notifikasi ke bilah atas perangkat (prioritas via Service Worker).
 */
export async function showDeviceNotification(
  title: string,
  body: string,
): Promise<void> {
  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    Notification.permission !== "granted"
  ) {
    return;
  }

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.ready;
      const options: NotificationOptions & { vibrate?: number[] } = {
        body,
        icon: "/favicon.ico",
        badge: "/favicon.ico",
        tag: "ers-posture-alert",
        vibrate: [200, 100, 200],
      };
      await reg.showNotification(title, options);
      return;
    }
  } catch {
    // Fallback untuk browser desktop yang belum memiliki SW aktif
  }

  try {
    new Notification(title, { body, icon: "/favicon.ico" });
  } catch {
    // Mobile tertentu melarang konstruktor new Notification()
  }
}
