"use client";

import { SlidersHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";

export interface SettingsValues {
  maxNeckAngleDeg: number;
  maxShoulderTiltDeg: number;
  alertDelaySec: number;
  soundEnabled: boolean;
  browserNotificationEnabled: boolean;
}

export function PostureSettingsPanel({
  values,
  onChange,
  onCalibrate,
  canCalibrate,
  isSaving,
}: {
  values: SettingsValues;
  onChange: (next: Partial<SettingsValues>) => void;
  onCalibrate: () => void;
  canCalibrate: boolean;
  isSaving: boolean;
}) {
  const handleToggleBrowserNotification = async () => {
    const next = !values.browserNotificationEnabled;
    if (next && typeof window !== "undefined" && "Notification" in window) {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return;
    }
    onChange({ browserNotificationEnabled: next });
  };

  return (
    <div className="border-border bg-card rounded-2xl border p-5 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="text-muted-foreground h-4 w-4" />
          <h2 className="text-sm font-semibold">Pengaturan Deteksi</h2>
        </div>
        {isSaving ? (
          <span className="text-muted-foreground text-[11px]">
            Menyimpan...
          </span>
        ) : null}
      </div>

      <div className="mt-4 space-y-4">
        <div>
          <div className="flex justify-between text-xs">
            <span className="text-muted-foreground">Batas sudut leher</span>
            <span className="font-medium">{values.maxNeckAngleDeg}°</span>
          </div>
          <input
            type="range"
            min={8}
            max={35}
            value={values.maxNeckAngleDeg}
            onChange={(e) =>
              onChange({ maxNeckAngleDeg: Number(e.target.value) })
            }
            className="mt-1.5 w-full accent-emerald-600"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs">
            <span className="text-muted-foreground">Batas miring bahu</span>
            <span className="font-medium">{values.maxShoulderTiltDeg}°</span>
          </div>
          <input
            type="range"
            min={3}
            max={20}
            value={values.maxShoulderTiltDeg}
            onChange={(e) =>
              onChange({ maxShoulderTiltDeg: Number(e.target.value) })
            }
            className="mt-1.5 w-full accent-emerald-600"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs">
            <span className="text-muted-foreground">Jeda sebelum reminder</span>
            <span className="font-medium">{values.alertDelaySec} detik</span>
          </div>
          <input
            type="range"
            min={2}
            max={30}
            value={values.alertDelaySec}
            onChange={(e) =>
              onChange({ alertDelaySec: Number(e.target.value) })
            }
            className="mt-1.5 w-full accent-emerald-600"
          />
        </div>

        <div className="flex flex-col gap-2 pt-1 text-xs">
          <label className="flex cursor-pointer items-center justify-between">
            <span>Bunyi peringatan (Audio)</span>
            <input
              type="checkbox"
              checked={values.soundEnabled}
              onChange={(e) => onChange({ soundEnabled: e.target.checked })}
              className="h-4 w-4 accent-emerald-600"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between">
            <span>Notifikasi Browser</span>
            <input
              type="checkbox"
              checked={values.browserNotificationEnabled}
              onChange={() => void handleToggleBrowserNotification()}
              className="h-4 w-4 accent-emerald-600"
            />
          </label>
        </div>

        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={!canCalibrate}
          onClick={onCalibrate}
        >
          Kalibrasi Posisi Ideal Saat Ini
        </Button>
      </div>
    </div>
  );
}
