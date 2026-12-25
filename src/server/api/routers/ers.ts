import { desc, eq } from "drizzle-orm";
import { z } from "zod";

import { createTRPCRouter, publicProcedure } from "@/server/api/trpc";
import {
  postureAlert,
  postureSession,
  postureSetting,
} from "@/server/db/schema";

const DEFAULT_SETTING_ID = "default";

export const ersRouter = createTRPCRouter({
  getSettings: publicProcedure.query(async ({ ctx }) => {
    const existing = await ctx.db.query.postureSetting.findFirst({
      where: eq(postureSetting.id, DEFAULT_SETTING_ID),
    });

    if (existing) return existing;

    const [created] = await ctx.db
      .insert(postureSetting)
      .values({ id: DEFAULT_SETTING_ID })
      .returning();

    return created!;
  }),

  updateSettings: publicProcedure
    .input(
      z.object({
        maxNeckAngleDeg: z.number().min(5).max(45).optional(),
        maxShoulderTiltDeg: z.number().min(2).max(25).optional(),
        maxTorsoAngleDeg: z.number().min(5).max(40).optional(),
        alertDelaySec: z.number().int().min(2).max(60).optional(),
        soundEnabled: z.boolean().optional(),
        browserNotificationEnabled: z.boolean().optional(),
        baselineNeckAngleDeg: z.number().min(-45).max(45).optional(),
        baselineShoulderTiltDeg: z.number().min(-30).max(30).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [updated] = await ctx.db
        .insert(postureSetting)
        .values({ id: DEFAULT_SETTING_ID, ...input })
        .onConflictDoUpdate({
          target: postureSetting.id,
          set: { ...input, updatedAt: new Date() },
        })
        .returning();

      return updated!;
    }),

  startSession: publicProcedure.mutation(async ({ ctx }) => {
    const [session] = await ctx.db
      .insert(postureSession)
      .values({})
      .returning();

    return session!;
  }),

  endSession: publicProcedure
    .input(
      z.object({
        sessionId: z.string().min(1),
        totalDurationSec: z.number().int().min(0),
        idealDurationSec: z.number().int().min(0),
        warningDurationSec: z.number().int().min(0),
        badDurationSec: z.number().int().min(0),
        postureScore: z.number().int().min(0).max(100),
        alertCount: z.number().int().min(0),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [updated] = await ctx.db
        .update(postureSession)
        .set({
          endedAt: new Date(),
          totalDurationSec: input.totalDurationSec,
          idealDurationSec: input.idealDurationSec,
          warningDurationSec: input.warningDurationSec,
          badDurationSec: input.badDurationSec,
          postureScore: input.postureScore,
          alertCount: input.alertCount,
        })
        .where(eq(postureSession.id, input.sessionId))
        .returning();

      return updated;
    }),

  logAlert: publicProcedure
    .input(
      z.object({
        sessionId: z.string().min(1),
        alertType: z.enum([
          "forward_head",
          "shoulder_tilt",
          "slouch",
          "combined",
        ]),
        severity: z.enum(["warning", "critical"]),
        neckAngleDeg: z.number(),
        shoulderTiltDeg: z.number(),
        torsoAngleDeg: z.number().nullable(),
        durationSec: z.number().int().min(0),
        message: z.string().min(1).max(255),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [alert] = await ctx.db
        .insert(postureAlert)
        .values(input)
        .returning();

      return alert!;
    }),

  getRecentHistory: publicProcedure.query(async ({ ctx }) => {
    const sessions = await ctx.db.query.postureSession.findMany({
      orderBy: [desc(postureSession.startedAt)],
      limit: 5,
    });

    const alerts = await ctx.db.query.postureAlert.findMany({
      orderBy: [desc(postureAlert.createdAt)],
      limit: 8,
    });

    return { sessions, alerts };
  }),
});
