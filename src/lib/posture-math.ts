export interface PoseLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export type PostureStatus = "idle" | "ideal" | "warning" | "bad";
export type PostureViewMode = "front" | "side";
export type PostureAlertType =
  "forward_head" | "shoulder_tilt" | "slouch" | "combined";

export interface PostureMetrics {
  viewMode: PostureViewMode;
  neckAngleDeg: number;
  shoulderTiltDeg: number;
  torsoAngleDeg: number | null;
  // Rasio jarak vertikal telinga-ke-bahu dibanding lebar bahu (khusus POV depan)
  headDropRatio: number | null;
}

export interface PostureThresholds {
  maxNeckAngleDeg: number;
  maxShoulderTiltDeg: number;
  maxTorsoAngleDeg: number;
  baselineNeckAngleDeg: number;
  baselineShoulderTiltDeg: number;
  // Nilai opsional jika suatu saat ingin disimpan ke DB
  baselineHeadDropRatio?: number | null;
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
  const nose = landmarks[0];
  const leftEar = landmarks[7];
  const rightEar = landmarks[8];
  const leftShoulder = landmarks[11];
  const rightShoulder = landmarks[12];
  const leftHip = landmarks[23];
  const rightHip = landmarks[24];

  if (!leftShoulder || !rightShoulder || !leftEar || !rightEar) {
    return null;
  }

  // Jarak horizontal bahu (besar = POV depan, kecil = POV samping)
  const shoulderDx = rightShoulder.x - leftShoulder.x;
  const shoulderDy = rightShoulder.y - leftShoulder.y;
  const shoulderWidthX = Math.abs(shoulderDx);
  const shoulderWidth2D = Math.hypot(shoulderDx, shoulderDy);

  const earMidX = (leftEar.x + rightEar.x) / 2;
  const earMidY = (leftEar.y + rightEar.y) / 2;
  const shoulderMidX = (leftShoulder.x + rightShoulder.x) / 2;
  const shoulderMidY = (leftShoulder.y + rightShoulder.y) / 2;

  const neckDx = earMidX - shoulderMidX;
  const neckDy = shoulderMidY - earMidY; // positif ke atas
  const neckLength = Math.max(Math.hypot(neckDx, neckDy), 0.001);

  // Heuristik POV: jika lebar bahu horizontal < 55% panjang leher–bahu, anggap POV samping
  const viewMode: PostureViewMode =
    shoulderWidthX / neckLength < 0.55 ? "side" : "front";

  // Kemiringan bahu kiri–kanan (hanya valid di POV depan)
  const rawShoulderTilt = Math.abs(toDeg(Math.atan2(shoulderDy, shoulderDx)));
  const normalizedShoulderTilt =
    rawShoulderTilt > 90 ? Math.abs(180 - rawShoulderTilt) : rawShoulderTilt;
  const shoulderTiltDeg = viewMode === "front" ? normalizedShoulderTilt : 0;

  // Sudut leher terhadap sumbu vertikal (telinga -> bahu)
  let neckAngleDeg = Math.abs(
    toDeg(Math.atan2(neckDx, Math.max(neckDy, 0.001))),
  );

  // Di POV samping, gunakan telinga yang paling jelas terlihat agar lebih stabil
  if (viewMode === "side") {
    const leftVis = leftEar.visibility ?? 0;
    const rightVis = rightEar.visibility ?? 0;
    const activeEar = leftVis >= rightVis ? leftEar : rightEar;
    const activeShoulder = leftVis >= rightVis ? leftShoulder : rightShoulder;
    const sideDx = activeEar.x - activeShoulder.x;
    const sideDy = activeShoulder.y - activeEar.y;
    neckAngleDeg = Math.abs(toDeg(Math.atan2(sideDx, Math.max(sideDy, 0.001))));
  }

  // Rasio tinggi kepala–bahu (khusus POV depan untuk mendeteksi merunduk lurus ke depan)
  // Jika menunduk/merunduk, posisi telinga/hidung mendekati atau bahkan di bawah garis bahu
  let headDropRatio: number | null = null;
  if (viewMode === "front" && shoulderWidth2D > 0.05) {
    const headRefY = nose ? (earMidY + nose.y) / 2 : earMidY;
    const verticalGap = shoulderMidY - headRefY;
    headDropRatio = Number((verticalGap / shoulderWidth2D).toFixed(2));
  }

  // Sudut punggung/torso (jika pinggul terlihat)
  let torsoAngleDeg: number | null = null;
  if (
    leftHip &&
    rightHip &&
    (leftHip.visibility ?? 0) > 0.45 &&
    (rightHip.visibility ?? 0) > 0.45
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
    viewMode,
    neckAngleDeg: Number(neckAngleDeg.toFixed(1)),
    shoulderTiltDeg: Number(shoulderTiltDeg.toFixed(1)),
    torsoAngleDeg:
      torsoAngleDeg !== null ? Number(torsoAngleDeg.toFixed(1)) : null,
    headDropRatio,
  };
}

export function evaluatePosture(
  metrics: PostureMetrics,
  thresholds: PostureThresholds,
): PostureEvaluation {
  const issues: string[] = [];
  const types: PostureAlertType[] = [];

  if (metrics.viewMode === "side") {
    // POV Samping: fokus pada forward head & bungkuk punggung, abaikan bahu kiri-kanan
    const neckDelta = Math.abs(
      metrics.neckAngleDeg - thresholds.baselineNeckAngleDeg,
    );
    if (neckDelta > thresholds.maxNeckAngleDeg) {
      issues.push("Kepala terlalu maju ke depan (forward head)");
      types.push("forward_head");
    }

    if (
      metrics.torsoAngleDeg !== null &&
      metrics.torsoAngleDeg > thresholds.maxTorsoAngleDeg
    ) {
      issues.push("Punggung terlalu membungkuk");
      types.push("slouch");
    }

    if (issues.length === 0) {
      const nearLimit = neckDelta > thresholds.maxNeckAngleDeg * 0.75;
      return {
        status: nearLimit ? "warning" : "ideal",
        alertType: null,
        issues: nearLimit ? ["Postur mulai condong ke depan"] : [],
        message: nearLimit
          ? "Tarik dagu dan tegakkan punggung sedikit agar tetap ideal."
          : "Postur tampak ideal dari samping.",
      };
    }
  } else {
    // POV Depan: cek kemiringan bahu, kemiringan leher, DAN merunduk lurus ke depan
    const neckDelta = Math.abs(
      metrics.neckAngleDeg - thresholds.baselineNeckAngleDeg,
    );
    const shoulderDelta = Math.abs(
      metrics.shoulderTiltDeg - thresholds.baselineShoulderTiltDeg,
    );

    if (neckDelta > thresholds.maxNeckAngleDeg) {
      issues.push("Posisi kepala/leher terlalu miring");
      types.push("forward_head");
    }

    if (shoulderDelta > thresholds.maxShoulderTiltDeg) {
      issues.push("Posisi bahu tidak sejajar / miring");
      types.push("shoulder_tilt");
    }

    // Cek merunduk lurus ke depan (kepala turun mendekati garis bahu)
    const baselineDrop = thresholds.baselineHeadDropRatio ?? 0.55;
    if (
      metrics.headDropRatio !== null &&
      metrics.headDropRatio < baselineDrop * 0.62
    ) {
      issues.push("Tubuh/kepala terlalu menunduk atau merunduk ke depan");
      types.push("slouch");
    }

    if (
      metrics.torsoAngleDeg !== null &&
      metrics.torsoAngleDeg > thresholds.maxTorsoAngleDeg &&
      !types.includes("slouch")
    ) {
      issues.push("Punggung terlalu membungkuk");
      types.push("slouch");
    }

    if (issues.length === 0) {
      const nearLimit =
        neckDelta > thresholds.maxNeckAngleDeg * 0.75 ||
        shoulderDelta > thresholds.maxShoulderTiltDeg * 0.75 ||
        (metrics.headDropRatio !== null &&
          metrics.headDropRatio < baselineDrop * 0.75);

      return {
        status: nearLimit ? "warning" : "ideal",
        alertType: null,
        issues: nearLimit ? ["Postur mulai mendekati batas ideal"] : [],
        message: nearLimit
          ? "Perbaiki sedikit posisi tubuh Anda agar tetap ideal."
          : "Postur tampak ideal dari depan.",
      };
    }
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
    osc.frequency.value = 587.33;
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
