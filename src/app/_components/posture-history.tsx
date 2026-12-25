import { Clock, History } from "lucide-react";

import { formatDuration } from "@/lib/posture-math";

interface SessionItem {
  id: string;
  startedAt: Date;
  totalDurationSec: number;
  postureScore: number;
  alertCount: number;
}

interface AlertItem {
  id: string;
  alertType: string;
  message: string;
  neckAngleDeg: number;
  shoulderTiltDeg: number;
  createdAt: Date;
}

export function PostureHistory({
  sessions,
  alerts,
}: {
  sessions: SessionItem[];
  alerts: AlertItem[];
}) {
  return (
    <div className="border-border bg-card rounded-2xl border p-5 shadow-xs">
      <div className="flex items-center gap-2">
        <History className="text-muted-foreground h-4 w-4" />
        <h2 className="text-sm font-semibold">Riwayat Database</h2>
      </div>

      <div className="mt-4">
        <p className="text-muted-foreground text-xs font-medium">
          Sesi Terakhir
        </p>
        {sessions.length === 0 ? (
          <p className="text-muted-foreground mt-1.5 text-xs">
            Belum ada sesi tersimpan.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {sessions.map((s) => (
              <li
                key={s.id}
                className="border-border flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
              >
                <div className="text-muted-foreground flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5" />
                  <span>{formatDuration(s.totalDurationSec)}</span>
                </div>
                <span className="text-foreground font-medium">
                  Skor {s.postureScore}%
                </span>
                <span className="text-rose-600">{s.alertCount} alert</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-5">
        <p className="text-muted-foreground text-xs font-medium">
          Log Reminder Terbaru
        </p>
        {alerts.length === 0 ? (
          <p className="text-muted-foreground mt-1.5 text-xs">
            Belum ada peringatan tercatat.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {alerts.map((a) => (
              <li
                key={a.id}
                className="rounded-lg border border-rose-100 bg-rose-50/50 px-3 py-2 text-xs"
              >
                <p className="font-medium text-rose-900">{a.message}</p>
                <p className="mt-0.5 text-[11px] text-rose-700">
                  Leher {a.neckAngleDeg}° · Bahu {a.shoulderTiltDeg}° ·{" "}
                  {new Date(a.createdAt).toLocaleTimeString("id-ID")}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
