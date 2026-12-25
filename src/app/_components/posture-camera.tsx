"use client";

import { Camera, CameraOff, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { StatusBadge } from "@/components/status-badge";
import {
  calculatePostureMetrics,
  type PoseLandmark,
  type PostureMetrics,
  type PostureStatus,
  type PostureViewMode,
} from "@/lib/posture-math";

interface PoseConnection {
  start: number;
  end: number;
}

interface PoseLandmarkerResultLike {
  landmarks: PoseLandmark[][];
}

interface PoseLandmarkerInstance {
  detectForVideo(
    videoFrame: HTMLVideoElement,
    timestampMs: number,
  ): PoseLandmarkerResultLike;
  close(): void;
}

interface DrawingUtilsInstance {
  drawConnectors(
    landmarks: PoseLandmark[],
    connections: PoseConnection[],
    style?: { color?: string; lineWidth?: number },
  ): void;
  drawLandmarks(
    landmarks: PoseLandmark[],
    style?: { color?: string; radius?: number },
  ): void;
}

interface MediaPipeVisionModule {
  FilesetResolver: {
    forVisionTasks(basePath?: string): Promise<unknown>;
  };
  PoseLandmarker: {
    POSE_CONNECTIONS: PoseConnection[];
    createFromOptions(
      wasmFileset: unknown,
      options: {
        baseOptions: {
          modelAssetPath: string;
          delegate: "GPU" | "CPU";
        };
        runningMode: "VIDEO";
        numPoses: number;
      },
    ): Promise<PoseLandmarkerInstance>;
  };
  DrawingUtils: new (ctx: CanvasRenderingContext2D) => DrawingUtilsInstance;
}

const STATUS_LABEL: Record<PostureStatus, string> = {
  idle: "Kamera Nonaktif",
  ideal: "Postur Ideal",
  warning: "Waspada",
  bad: "Tidak Ideal",
};

const LANDMARK_COLOR: Record<PostureStatus, string> = {
  idle: "#94a3b8",
  ideal: "#10b981",
  warning: "#f59e0b",
  bad: "#f43f5e",
};

export function PostureCamera({
  isActive,
  status,
  viewMode,
  onMetrics,
}: {
  isActive: boolean;
  status: PostureStatus;
  viewMode: PostureViewMode | null;
  onMetrics: (metrics: PostureMetrics | null) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const landmarkerRef = useRef<PoseLandmarkerInstance | null>(null);
  const connectionsRef = useRef<PoseConnection[]>([]);
  const drawingUtilsCtorRef = useRef<
    (new (ctx: CanvasRenderingContext2D) => DrawingUtilsInstance) | null
  >(null);
  const statusRef = useRef<PostureStatus>(status);
  const onMetricsRef = useRef(onMetrics);

  const [isLoadingModel, setIsLoadingModel] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  statusRef.current = status;
  onMetricsRef.current = onMetrics;

  useEffect(() => {
    if (!isActive) {
      onMetricsRef.current(null);
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let stream: MediaStream | null = null;
    let lastEmit = 0;

    async function start() {
      try {
        setErrorMsg(null);
        setIsLoadingModel(true);

        if (!landmarkerRef.current || !drawingUtilsCtorRef.current) {
          const visionPkg =
            (await import("@mediapipe/tasks-vision")) as unknown as MediaPipeVisionModule;

          const wasmFileset = await visionPkg.FilesetResolver.forVisionTasks(
            "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm",
          );

          landmarkerRef.current =
            await visionPkg.PoseLandmarker.createFromOptions(wasmFileset, {
              baseOptions: {
                modelAssetPath:
                  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
                delegate: "GPU",
              },
              runningMode: "VIDEO",
              numPoses: 1,
            });

          connectionsRef.current = visionPkg.PoseLandmarker.POSE_CONNECTIONS;
          drawingUtilsCtorRef.current = visionPkg.DrawingUtils;
        }

        if (cancelled) return;

        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });

        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas || cancelled) return;

        video.srcObject = stream;
        await video.play();
        setIsLoadingModel(false);

        const ctx = canvas.getContext("2d");
        const DrawingUtilsCtor = drawingUtilsCtorRef.current;
        if (!ctx || !DrawingUtilsCtor) return;
        const drawingUtils = new DrawingUtilsCtor(ctx);

        const renderLoop = () => {
          if (cancelled || !video || !canvas || !landmarkerRef.current) return;

          if (video.readyState >= 2) {
            if (
              canvas.width !== video.videoWidth ||
              canvas.height !== video.videoHeight
            ) {
              canvas.width = video.videoWidth;
              canvas.height = video.videoHeight;
            }

            const now = performance.now();
            const result = landmarkerRef.current.detectForVideo(video, now);
            ctx.clearRect(0, 0, canvas.width, canvas.height);

            const landmarks = result.landmarks[0];
            if (landmarks) {
              const strokeColor = LANDMARK_COLOR[statusRef.current];
              drawingUtils.drawConnectors(landmarks, connectionsRef.current, {
                color: strokeColor,
                lineWidth: 3,
              });
              drawingUtils.drawLandmarks(landmarks, {
                color: strokeColor,
                radius: 4,
              });

              if (now - lastEmit > 250) {
                lastEmit = now;
                onMetricsRef.current(calculatePostureMetrics(landmarks));
              }
            } else if (now - lastEmit > 500) {
              lastEmit = now;
              onMetricsRef.current(null);
            }
          }

          rafId = requestAnimationFrame(renderLoop);
        };

        rafId = requestAnimationFrame(renderLoop);
      } catch (err) {
        setIsLoadingModel(false);
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Tidak dapat mengakses kamera atau memuat model.",
        );
      }
    }

    void start();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [isActive]);

  return (
    <div className="border-border relative overflow-hidden rounded-2xl border bg-neutral-950 shadow-sm">
      <div className="absolute top-3 left-3 z-10 flex items-center gap-2">
        <StatusBadge
          variant={isActive ? status : "idle"}
          label={isActive ? STATUS_LABEL[status] : "Kamera Nonaktif"}
        />
        {isActive && viewMode ? (
          <span className="rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-xs">
            POV: {viewMode === "side" ? "Samping" : "Depan"}
          </span>
        ) : null}
      </div>

      <div className="relative aspect-4/3 w-full">
        <video
          ref={videoRef}
          playsInline
          muted
          className="h-full w-full -scale-x-100 object-cover"
        />
        <canvas
          ref={canvasRef}
          className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100"
        />

        {!isActive ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-neutral-900/90 px-6 text-center text-neutral-300">
            <CameraOff className="h-10 w-10 text-neutral-500" />
            <p className="text-sm font-medium">Pemantauan belum dimulai</p>
            <p className="max-w-xs text-xs text-neutral-400">
              Klik <strong>Mulai Pemantauan</strong> untuk mengaktifkan kamera
              dan deteksi postur MediaPipe secara lokal di browser.
            </p>
          </div>
        ) : null}

        {isLoadingModel ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-neutral-950/75 text-white">
            <Loader2 className="h-7 w-7 animate-spin" />
            <p className="text-xs">Memuat model MediaPipe Pose Landmarker...</p>
          </div>
        ) : null}

        {errorMsg ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-neutral-950/90 px-6 text-center text-rose-300">
            <Camera className="h-8 w-8" />
            <p className="text-xs">{errorMsg}</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
