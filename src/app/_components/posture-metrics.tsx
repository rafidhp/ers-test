import { MetricCard } from "@/components/metric-card";
import {
  formatDuration,
  type PostureMetrics,
  type PostureStatus,
} from "@/lib/posture-math";

export function PostureMetricsGrid({
  metrics,
  status,
  sessionSeconds,
  postureScore,
  alertCount,
}: {
  metrics: PostureMetrics | null;
  status: PostureStatus;
  sessionSeconds: number;
  postureScore: number;
  alertCount: number;
}) {
  const tone =
    status === "ideal"
      ? "good"
      : status === "warning"
        ? "warning"
        : status === "bad"
          ? "bad"
          : "neutral";

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <MetricCard
        label="Kemiringan Leher"
        value={metrics ? metrics.neckAngleDeg : "-"}
        unit={metrics ? "°" : undefined}
        hint="Ideal mendekati kalibrasi"
        tone={tone}
      />
      <MetricCard
        label="Kemiringan Bahu"
        value={metrics ? metrics.shoulderTiltDeg : "-"}
        unit={metrics ? "°" : undefined}
        hint="0° = bahu sejajar"
        tone={tone}
      />
      <MetricCard
        label="Skor Postur Sesi"
        value={postureScore}
        unit="%"
        hint={`Durasi ${formatDuration(sessionSeconds)}`}
        tone={
          postureScore >= 80 ? "good" : postureScore >= 60 ? "warning" : "bad"
        }
      />
      <MetricCard
        label="Total Reminder"
        value={alertCount}
        unit="x"
        hint="Tersimpan ke database"
        tone={alertCount === 0 ? "good" : "bad"}
      />
    </div>
  );
}
