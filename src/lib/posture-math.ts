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
  neckAngleDeg: number | null;
  shoulderTiltDeg: number;
  torsoAngleDeg: number | null;
  headDropRatio: number | null;
}

export interface PostureThresholds {
  maxNeckAngleDeg: number;
  maxShoulderTiltDeg: number;
  maxTorsoAngleDeg: number;
  baselineNeckAngleDeg: number;
  baselineShoulderTiltDeg: number;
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

  const shoulderDx = rightShoulder.x - leftShoulder.x;
  const shoulderDy = rightShoulder.y - leftShoulder.y;
  const shoulderDz = Math.abs(leftShoulder.z - rightShoulder.z);
  const shoulderWidthX = Math.abs(shoulderDx);
  const shoulderWidth2D = Math.hypot(shoulderDx, shoulderDy);

  const earMidX = (leftEar.x + rightEar.x) / 2;
  const earMidY = (leftEar.y + rightEar.y) / 2;
  const shoulderMidX = (leftShoulder.x + rightShoulder.x) / 2;
  const shoulderMidY = (leftShoulder.y + rightShoulder.y) / 2;

  const neckDx = earMidX - shoulderMidX;
  const neckDy = shoulderMidY - earMidY;
  const neckLength = Math.max(Math.hypot(neckDx, neckDy), 0.001);

  // Deteksi POV lebih stabil: gabungkan rasio lebar bahu + selisih kedalaman (z)
  const shoulderRatio = shoulderWidthX / neckLength;
  const viewMode: PostureViewMode =
    shoulderRatio < 0.72 || shoulderDz > 0.18 ? "side" : "front";

  // Kemiringan bahu kiri–kanan hanya valid di POV depan
  const rawShoulderTilt = Math.abs(toDeg(Math.atan2(shoulderDy, shoulderDx)));
  const normalizedShoulderTilt =
    rawShoulderTilt > 90 ? Math.abs(180 - rawShoulderTilt) : rawShoulderTilt;
  const shoulderTiltDeg = viewMode === "front" ? normalizedShoulderTilt : 0;

  let neckAngleDeg: number | null = null;

  if (viewMode === "side") {
    // Pilih sisi (telinga + bahu) yang paling menghadap kamera
    const leftVis = leftEar.visibility ?? 0;
    const rightVis = rightEar.visibility ?? 0;
    const bestVis = Math.max(leftVis, rightVis);

    // Jika wajah/telinga tertutup atau membelakangi kamera, jangan paksakan angka
    if (bestVis >= 0.45) {
      const useLeft = leftVis >= rightVis;
      const activeEar = useLeft ? leftEar : rightEar;
      const activeShoulder = useLeft ? leftShoulder : rightShoulder;
      const sideDx = activeEar.x - activeShoulder.x;
      const sideDy = activeShoulder.y - activeEar.y;
      neckAngleDeg = Math.abs(
        toDeg(Math.atan2(sideDx, Math.max(sideDy, 0.01))),
      );
    }
  } else {
    neckAngleDeg = Math.abs(toDeg(Math.atan2(neckDx, Math.max(neckDy, 0.01))));
  }

  // Rasio tinggi kepala–bahu (khusus POV depan untuk mendeteksi merunduk lurus ke depan)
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
      toDeg(Math.atan2(torsoDx, Math.max(torsoDy, 0.01))),
    );
  }

  return {
    viewMode,
    neckAngleDeg:
      neckAngleDeg !== null ? Number(neckAngleDeg.toFixed(1)) : null,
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
    // Jika kepala tidak terbaca jelas saat membelakangi kamera, jangan langsung merah
    if (metrics.neckAngleDeg !== null) {
      // Toleransi anatomi natural saat melihat dari samping (jika belum dikalibrasi)
      const effectiveBaseline =
        thresholds.baselineNeckAngleDeg > 0
          ? thresholds.baselineNeckAngleDeg
          : 14;
      const neckDelta = Math.abs(metrics.neckAngleDeg - effectiveBaseline);

      if (neckDelta > thresholds.maxNeckAngleDeg) {
        issues.push("Kepala terlalu maju ke depan (forward head)");
        types.push("forward_head");
      }
    }

    if (
      metrics.torsoAngleDeg !== null &&
      metrics.torsoAngleDeg > thresholds.maxTorsoAngleDeg
    ) {
      issues.push("Punggung terlalu membungkuk");
      types.push("slouch");
    }

    if (issues.length === 0) {
      if (metrics.neckAngleDeg === null) {
        return {
          status: "warning",
          alertType: null,
          issues: ["Posisi kepala kurang terlihat jelas dari samping"],
          message:
            "Pastikan telinga dan bahu salah satu sisi tetap terlihat kamera.",
        };
      }

      const effectiveBaseline =
        thresholds.baselineNeckAngleDeg > 0
          ? thresholds.baselineNeckAngleDeg
          : 14;
      const neckDelta = Math.abs(metrics.neckAngleDeg - effectiveBaseline);
      const nearLimit = neckDelta > thresholds.maxNeckAngleDeg * 0.78;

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
    const neckDelta =
      metrics.neckAngleDeg !== null
        ? Math.abs(metrics.neckAngleDeg - thresholds.baselineNeckAngleDeg)
        : 0;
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

export function formatDuration(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
