"use client";

import { Activity, Play, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { AlertBanner } from "@/components/alert-banner";
import { Button } from "@/components/ui/button";
import {
  evaluatePosture,
  type PostureMetrics,
  type PostureStatus,
} from "@/lib/posture-math";
import {
  playReminderChime,
  registerReminderServiceWorker,
  showDeviceNotification,
  unlockNotificationAudio,
} from "@/lib/posture-notification";
import { api } from "@/trpc/react";

import { PostureCamera } from "./posture-camera";
import { PostureHistory } from "./posture-history";
import { PostureMetricsGrid } from "./posture-metrics";
import {
  PostureSettingsPanel,
  type SettingsValues,
} from "./posture-settings-panel";

export function ErsDashboard() {
  const utils = api.useUtils();
  const settingsQuery = api.ers.getSettings.useQuery();
  const historyQuery = api.ers.getRecentHistory.useQuery();

  const updateSettings = api.ers.updateSettings.useMutation({
    onSuccess: () => void utils.ers.getSettings.invalidate(),
  });
  const startSessionMut = api.ers.startSession.useMutation({
    onSuccess: () => void utils.ers.getRecentHistory.invalidate(),
  });
  const endSessionMut = api.ers.endSession.useMutation({
    onSuccess: () => void utils.ers.getRecentHistory.invalidate(),
  });
  const logAlertMut = api.ers.logAlert.useMutation({
    onSuccess: () => void utils.ers.getRecentHistory.invalidate(),
  });

  const [isMonitoring, setIsMonitoring] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<PostureMetrics | null>(null);
  const [status, setStatus] = useState<PostureStatus>("idle");
  const [activeAlertMsg, setActiveAlertMsg] = useState<string | null>(null);

  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [idealSeconds, setIdealSeconds] = useState(0);
  const [warningSeconds, setWarningSeconds] = useState(0);
  const [badSeconds, setBadSeconds] = useState(0);
  const [alertCount, setAlertCount] = useState(0);

  const badStreakRef = useRef(0);
  const lastAlertSentRef = useRef(0);
  const latestMetricsRef = useRef<PostureMetrics | null>(null);
  const latestStatusRef = useRef<PostureStatus>("idle");
  const baselineHeadDropRef = useRef<number | null>(null);

  const s = settingsQuery.data;
  const thresholds = {
    maxNeckAngleDeg: s?.maxNeckAngleDeg ?? 18,
    maxShoulderTiltDeg: s?.maxShoulderTiltDeg ?? 8,
    maxTorsoAngleDeg: s?.maxTorsoAngleDeg ?? 15,
    baselineNeckAngleDeg: s?.baselineNeckAngleDeg ?? 0,
    baselineShoulderTiltDeg: s?.baselineShoulderTiltDeg ?? 0,
    baselineHeadDropRatio: baselineHeadDropRef.current,
  };

  latestMetricsRef.current = metrics;
  latestStatusRef.current = status;

  const handleMetrics = (next: PostureMetrics | null) => {
    setMetrics(next);
    if (!next) {
      setStatus(isMonitoring ? "warning" : "idle");
      return;
    }

    const evaluation = evaluatePosture(next, thresholds);
    setStatus(evaluation.status);

    if (evaluation.status === "ideal") {
      badStreakRef.current = 0;
      setActiveAlertMsg(null);
    }
  };

  useEffect(() => {
    void registerReminderServiceWorker();
  }, []);

  // Loop 1 detik untuk menghitung durasi sesi & memicu reminder
  useEffect(() => {
    if (!isMonitoring) return;

    const timer = setInterval(() => {
      setSessionSeconds((prev) => prev + 1);
      const curStatus = latestStatusRef.current;
      const curMetrics = latestMetricsRef.current;

      if (curStatus === "ideal") {
        setIdealSeconds((p) => p + 1);
        badStreakRef.current = 0;
      } else if (curStatus === "warning") {
        setWarningSeconds((p) => p + 1);
      } else if (curStatus === "bad" && curMetrics) {
        setBadSeconds((p) => p + 1);
        badStreakRef.current += 1;

        const delaySec = s?.alertDelaySec ?? 5;
        const now = Date.now();
        if (
          badStreakRef.current >= delaySec &&
          now - lastAlertSentRef.current > 10_000
        ) {
          lastAlertSentRef.current = now;
          const ev = evaluatePosture(curMetrics, thresholds);

          setActiveAlertMsg(ev.message);
          setAlertCount((p) => p + 1);

          if (s?.soundEnabled ?? true) {
            playReminderChime();
          }

          if (s?.browserNotificationEnabled) {
            void showDeviceNotification("Pengingat Postur ERS", ev.message);
          }

          if (
            s?.browserNotificationEnabled &&
            typeof window !== "undefined" &&
            "Notification" in window &&
            Notification.permission === "granted"
          ) {
            new Notification("Pengingat Postur ERS", { body: ev.message });
          }

          if (sessionId && ev.alertType) {
            logAlertMut.mutate({
              sessionId,
              alertType: ev.alertType,
              severity: "critical",
              neckAngleDeg: curMetrics.neckAngleDeg ?? 0,
              shoulderTiltDeg: curMetrics.shoulderTiltDeg,
              torsoAngleDeg: curMetrics.torsoAngleDeg,
              durationSec: badStreakRef.current,
              message: ev.message,
            });
          }
        }
      }
    }, 1000);

    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isMonitoring,
    sessionId,
    s?.alertDelaySec,
    s?.soundEnabled,
    s?.browserNotificationEnabled,
  ]);

  const postureScore =
    sessionSeconds > 0
      ? Math.round((idealSeconds / sessionSeconds) * 100)
      : 100;

  const handleStart = async () => {
    setSessionSeconds(0);
    setIdealSeconds(0);
    setWarningSeconds(0);
    setBadSeconds(0);
    setAlertCount(0);
    setActiveAlertMsg(null);
    badStreakRef.current = 0;

    const created = await startSessionMut.mutateAsync();
    setSessionId(created.id);
    setIsMonitoring(true);
  };

  const handleStop = async () => {
    setIsMonitoring(false);
    setStatus("idle");
    setActiveAlertMsg(null);

    if (sessionId) {
      await endSessionMut.mutateAsync({
        sessionId,
        totalDurationSec: sessionSeconds,
        idealDurationSec: idealSeconds,
        warningDurationSec: warningSeconds,
        badDurationSec: badSeconds,
        postureScore,
        alertCount,
      });
      setSessionId(null);
    }
  };

  const handleSettingsChange = (next: Partial<SettingsValues>) => {
    updateSettings.mutate(next);
  };

  const handleCalibrate = () => {
    if (!metrics) return;
    if (metrics.headDropRatio !== null) {
      baselineHeadDropRef.current = metrics.headDropRatio;
    }
    updateSettings.mutate({
      baselineNeckAngleDeg: metrics.neckAngleDeg ?? 0,
      baselineShoulderTiltDeg: metrics.shoulderTiltDeg,
    });
  };

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-emerald-700">
            <Activity className="h-5 w-5" />
            <span className="text-xs font-semibold tracking-wide uppercase">
              Ergonomic Reminder System · Preview
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            Pemantauan Postur Duduk
          </h1>
          <p className="text-muted-foreground text-sm">
            Deteksi postur real-time menggunakan MediaPipe Pose Landmarker di
            browser (tanpa login).
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!isMonitoring ? (
            <Button onClick={() => void handleStart()}>
              <Play className="mr-1.5 h-4 w-4" />
              Mulai Pemantauan
            </Button>
          ) : (
            <Button variant="destructive" onClick={() => void handleStop()}>
              <Square className="mr-1.5 h-4 w-4" />
              Akhiri Sesi
            </Button>
          )}
        </div>
      </header>

      {activeAlertMsg ? (
        <AlertBanner
          title="Perhatian: Postur Tidak Ideal"
          message={activeAlertMsg}
          onDismiss={() => setActiveAlertMsg(null)}
        />
      ) : null}

      <PostureMetricsGrid
        metrics={metrics}
        status={status}
        sessionSeconds={sessionSeconds}
        postureScore={postureScore}
        alertCount={alertCount}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <PostureCamera
            isActive={isMonitoring}
            status={status}
            viewMode={metrics?.viewMode ?? null}
            onMetrics={handleMetrics}
          />
        </div>

        <div className="space-y-6">
          <PostureSettingsPanel
            values={{
              maxNeckAngleDeg: s?.maxNeckAngleDeg ?? 18,
              maxShoulderTiltDeg: s?.maxShoulderTiltDeg ?? 8,
              alertDelaySec: s?.alertDelaySec ?? 5,
              soundEnabled: s?.soundEnabled ?? true,
              browserNotificationEnabled:
                s?.browserNotificationEnabled ?? false,
            }}
            onChange={handleSettingsChange}
            onCalibrate={handleCalibrate}
            canCalibrate={Boolean(isMonitoring && metrics)}
            isSaving={updateSettings.isPending}
          />
          <PostureHistory
            sessions={historyQuery.data?.sessions ?? []}
            alerts={historyQuery.data?.alerts ?? []}
          />
        </div>
      </div>
    </main>
  );
}
