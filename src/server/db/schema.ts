import { relations, sql } from "drizzle-orm";
import { index, sqliteTable } from "drizzle-orm/sqlite-core";

/**
 * Multi-project schema prefix helper
 */

// Posts example table
export const posts = sqliteTable(
  "post",
  (d) => ({
    id: d.integer({ mode: "number" }).primaryKey({ autoIncrement: true }),
    name: d.text({ length: 256 }),
    createdById: d
      .text({ length: 255 })
      .notNull()
      .references(() => user.id),
    createdAt: d
      .integer({ mode: "timestamp" })
      .default(sql`(unixepoch())`)
      .notNull(),
    updatedAt: d.integer({ mode: "timestamp" }).$onUpdate(() => new Date()),
  }),
  (t) => [
    index("created_by_idx").on(t.createdById),
    index("name_idx").on(t.name),
  ],
);

// Better Auth core tables
export const user = sqliteTable("user", (d) => ({
  id: d
    .text({ length: 255 })
    .notNull()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: d.text({ length: 255 }),
  email: d.text({ length: 255 }).notNull().unique(),
  emailVerified: d.integer({ mode: "boolean" }).default(false),
  image: d.text({ length: 255 }),
  createdAt: d
    .integer({ mode: "timestamp" })
    .default(sql`(unixepoch())`)
    .notNull(),
  updatedAt: d.integer({ mode: "timestamp" }).$onUpdate(() => new Date()),
}));

export const userRelations = relations(user, ({ many }) => ({
  account: many(account),
  session: many(session),
}));

export const account = sqliteTable(
  "account",
  (d) => ({
    id: d
      .text({ length: 255 })
      .notNull()
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: d
      .text({ length: 255 })
      .notNull()
      .references(() => user.id),
    accountId: d.text({ length: 255 }).notNull(),
    providerId: d.text({ length: 255 }).notNull(),
    accessToken: d.text(),
    refreshToken: d.text(),
    accessTokenExpiresAt: d.integer({ mode: "timestamp" }),
    refreshTokenExpiresAt: d.integer({ mode: "timestamp" }),
    scope: d.text({ length: 255 }),
    idToken: d.text(),
    password: d.text(),
    createdAt: d
      .integer({ mode: "timestamp" })
      .default(sql`(unixepoch())`)
      .notNull(),
    updatedAt: d.integer({ mode: "timestamp" }).$onUpdate(() => new Date()),
  }),
  (t) => [index("account_user_id_idx").on(t.userId)],
);

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, { fields: [account.userId], references: [user.id] }),
}));

export const session = sqliteTable(
  "session",
  (d) => ({
    id: d
      .text({ length: 255 })
      .notNull()
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: d
      .text({ length: 255 })
      .notNull()
      .references(() => user.id),
    token: d.text({ length: 255 }).notNull().unique(),
    expiresAt: d.integer({ mode: "timestamp" }).notNull(),
    ipAddress: d.text({ length: 255 }),
    userAgent: d.text({ length: 255 }),
    createdAt: d
      .integer({ mode: "timestamp" })
      .default(sql`(unixepoch())`)
      .notNull(),
    updatedAt: d.integer({ mode: "timestamp" }).$onUpdate(() => new Date()),
  }),
  (t) => [index("session_user_id_idx").on(t.userId)],
);

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, { fields: [session.userId], references: [user.id] }),
}));

export const verification = sqliteTable(
  "verification",
  (d) => ({
    id: d
      .text({ length: 255 })
      .notNull()
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    identifier: d.text({ length: 255 }).notNull(),
    value: d.text({ length: 255 }).notNull(),
    expiresAt: d.integer({ mode: "timestamp" }).notNull(),
    createdAt: d
      .integer({ mode: "timestamp" })
      .default(sql`(unixepoch())`)
      .notNull(),
    updatedAt: d.integer({ mode: "timestamp" }).$onUpdate(() => new Date()),
  }),
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

export const postureSession = sqliteTable(
  "posture_session",
  (d) => ({
    id: d
      .text({ length: 255 })
      .notNull()
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    // Nullable untuk testing tanpa login; nanti bisa diisi user.id
    userId: d
      .text({ length: 255 })
      .references(() => user.id, { onDelete: "set null" }),
    startedAt: d
      .integer({ mode: "timestamp" })
      .default(sql`(unixepoch())`)
      .notNull(),
    endedAt: d.integer({ mode: "timestamp" }),
    totalDurationSec: d.integer({ mode: "number" }).default(0).notNull(),
    idealDurationSec: d.integer({ mode: "number" }).default(0).notNull(),
    warningDurationSec: d.integer({ mode: "number" }).default(0).notNull(),
    badDurationSec: d.integer({ mode: "number" }).default(0).notNull(),
    // Skor 0–100 (% waktu postur ideal)
    postureScore: d.integer({ mode: "number" }).default(100).notNull(),
    alertCount: d.integer({ mode: "number" }).default(0).notNull(),
    notes: d.text({ length: 500 }),
  }),
  (t) => [index("posture_session_started_at_idx").on(t.startedAt)],
);

export const postureSessionRelations = relations(
  postureSession,
  ({ one, many }) => ({
    user: one(user, { fields: [postureSession.userId], references: [user.id] }),
    alerts: many(postureAlert),
  }),
);

export const postureAlert = sqliteTable(
  "posture_alert",
  (d) => ({
    id: d
      .text({ length: 255 })
      .notNull()
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    sessionId: d
      .text({ length: 255 })
      .notNull()
      .references(() => postureSession.id, { onDelete: "cascade" }),
    // "forward_head" | "shoulder_tilt" | "slouch" | "combined"
    alertType: d.text({ length: 50 }).notNull(),
    // "warning" | "critical"
    severity: d.text({ length: 20 }).default("warning").notNull(),
    neckAngleDeg: d.real().notNull(),
    shoulderTiltDeg: d.real().notNull(),
    torsoAngleDeg: d.real(),
    durationSec: d.integer({ mode: "number" }).default(0).notNull(),
    message: d.text({ length: 255 }).notNull(),
    acknowledged: d.integer({ mode: "boolean" }).default(false).notNull(),
    createdAt: d
      .integer({ mode: "timestamp" })
      .default(sql`(unixepoch())`)
      .notNull(),
  }),
  (t) => [
    index("posture_alert_session_id_idx").on(t.sessionId),
    index("posture_alert_created_at_idx").on(t.createdAt),
  ],
);

export const postureAlertRelations = relations(postureAlert, ({ one }) => ({
  session: one(postureSession, {
    fields: [postureAlert.sessionId],
    references: [postureSession.id],
  }),
}));

export const postureSetting = sqliteTable("posture_setting", (d) => ({
  // Gunakan id tetap "default" saat mode testing tanpa login
  id: d.text({ length: 64 }).notNull().primaryKey().default("default"),
  maxNeckAngleDeg: d.real().default(18).notNull(),
  maxShoulderTiltDeg: d.real().default(8).notNull(),
  maxTorsoAngleDeg: d.real().default(15).notNull(),
  // Jeda detik sebelum reminder berbunyi (pendek untuk demo client)
  alertDelaySec: d.integer({ mode: "number" }).default(5).notNull(),
  soundEnabled: d.integer({ mode: "boolean" }).default(true).notNull(),
  browserNotificationEnabled: d
    .integer({ mode: "boolean" })
    .default(false)
    .notNull(),
  // Hasil kalibrasi posisi ideal user
  baselineNeckAngleDeg: d.real().default(0).notNull(),
  baselineShoulderTiltDeg: d.real().default(0).notNull(),
  updatedAt: d
    .integer({ mode: "timestamp" })
    .default(sql`(unixepoch())`)
    .$onUpdate(() => new Date())
    .notNull(),
}));
