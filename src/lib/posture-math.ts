export interface PoseLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export type PostureStatus = "idle" | "ideal" | "warning" | "bad";
export type PostureAlertType =
  "forward_head" | "shoulder_tilt" | "slouch" | "combined";

export interface PostureMetrics {
  neckAngleDeg: number;
  shoulderTiltDeg: number;
  torsoAngleDeg: number | null;
}

export interface PostureThresholds {
  maxNeckAngleDeg: number;
  maxShoulderTiltDeg: number;
  maxTorsoAngleDeg: number;
  baselineNeckAngleDeg: number;
  baselineShoulderTiltDeg: number;
}

export interface PostureEvaluation {
  status: PostureStatus;
  alertType: PostureAlertType | null;
  issues: string[];
  message: string;
}

const toDeg = (rad: number) => (rad * 180) / Math.PI;

export function calculatePostureMetrics(
  landmarks: PoseLandmark[],
): PostureMetrics | null {
  const leftEar = landmarks[7];
  const rightEar = landmarks[8];
  const leftShoulder = landmarks[11];
  const rightShoulder = landmarks[12];
  const leftHip = landmarks[23];
  const rightHip = landmarks[24];

  if (!leftShoulder || !rightShoulder || !leftEar || !rightEar) {
    return null;
  }

  // Kemiringan bahu terhadap garis horizontal (derajat)
  const shoulderDx = rightShoulder.x - leftShoulder.x;
  const shoulderDy = rightShoulder.y - leftShoulder.y;
  const shoulderTiltDeg = Math.abs(toDeg(Math.atan2(shoulderDy, shoulderDx)));

  // Normalized tilt agar tidak meledak di 180 derajat saat kamera mirror
  const normalizedShoulderTilt =
    shoulderTiltDeg > 90 ? Math.abs(180 - shoulderTiltDeg) : shoulderTiltDeg;

  // Titik tengah telinga & bahu untuk sudut kepala/leher
  const earMidX = (leftEar.x + rightEar.x) / 2;
  const earMidY = (leftEar.y + rightEar.y) / 2;
  const shoulderMidX = (leftShoulder.x + rightShoulder.x) / 2;
  const shoulderMidY = (leftShoulder.y + rightShoulder.y) / 2;

  const neckDx = earMidX - shoulderMidX;
  const neckDy = shoulderMidY - earMidY; // positif ke atas
  const neckAngleDeg = Math.abs(
    toDeg(Math.atan2(neckDx, Math.max(neckDy, 0.001))),
  );

  // Sudut punggung/torso (opsional jika pinggul terlihat di kamera)
  let torsoAngleDeg: number | null = null;
  if (
    leftHip &&
    rightHip &&
    (leftHip.visibility ?? 0) > 0.5 &&
    (rightHip.visibility ?? 0) > 0.5
  ) {
    const hipMidX = (leftHip.x + rightHip.x) / 2;
    const hipMidY = (leftHip.y + rightHip.y) / 2;
    const torsoDx = shoulderMidX - hipMidX;
    const torsoDy = hipMidY - shoulderMidY;
    torsoAngleDeg = Math.abs(
      toDeg(Math.atan2(torsoDx, Math.max(torsoDy, 0.001))),
    );
  }

  return {
    neckAngleDeg: Number(neckAngleDeg.toFixed(1)),
    shoulderTiltDeg: Number(normalizedShoulderTilt.toFixed(1)),
    torsoAngleDeg:
      torsoAngleDeg !== null ? Number(torsoAngleDeg.toFixed(1)) : null,
  };
}

export function evaluatePosture(
  metrics: PostureMetrics,
  thresholds: PostureThresholds,
): PostureEvaluation {
  const neckDelta = Math.abs(
    metrics.neckAngleDeg - thresholds.baselineNeckAngleDeg,
  );
  const shoulderDelta = Math.abs(
    metrics.shoulderTiltDeg - thresholds.baselineShoulderTiltDeg,
  );

  const issues: string[] = [];
  const types: PostureAlertType[] = [];

  if (neckDelta > thresholds.maxNeckAngleDeg) {
    issues.push("Posisi kepala/leher terlalu condong");
    types.push("forward_head");
  }

  if (shoulderDelta > thresholds.maxShoulderTiltDeg) {
    issues.push("Posisi bahu tidak sejajar / miring");
    types.push("shoulder_tilt");
  }

  if (
    metrics.torsoAngleDeg !== null &&
    metrics.torsoAngleDeg > thresholds.maxTorsoAngleDeg
  ) {
    issues.push("Punggung terlalu membungkuk");
    types.push("slouch");
  }

  if (issues.length === 0) {
    const isNearLimit =
      neckDelta > thresholds.maxNeckAngleDeg * 0.75 ||
      shoulderDelta > thresholds.maxShoulderTiltDeg * 0.75;

    return {
      status: isNearLimit ? "warning" : "ideal",
      alertType: null,
      issues: isNearLimit ? ["Postur mulai mendekati batas ideal"] : [],
      message: isNearLimit
        ? "Perbaiki sedikit posisi duduk Anda agar tetap ideal."
        : "Postur duduk Anda berada dalam posisi ideal.",
    };
  }

  return {
    status: "bad",
    alertType: types.length > 1 ? "combined" : (types[0] ?? "forward_head"),
    issues,
    message: `${issues.join(" & ")}. Segera tegakkan badan Anda.`,
  };
}

export function playReminderBeep() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 587.33; // nada D5 lembut
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // Abaikan jika browser memblokir autoplay audio
  }
}

export function formatDuration(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
