import { relations } from "drizzle-orm";
import {
  pgTable,
  text,
  timestamp,
  boolean,
  index,
  bigint,
  integer,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  username: text("username").unique(),
  displayUsername: text("display_username"),
  image: text("image"),
  role: text("role"),
  storageQuotaBytes: bigint("storage_quota_bytes", { mode: "number" })
    .default(10737418240)
    .notNull(),
  uploadConcurrency: integer("upload_concurrency").default(4).notNull(),
  tourCompletedAt: timestamp("tour_completed_at"),
  banned: boolean("banned").default(false),
  banReason: text("ban_reason"),
  banExpires: timestamp("ban_expires"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    impersonatedBy: text("impersonated_by"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_userId_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("account_userId_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const folder = pgTable(
  "folder",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    parentId: text("parent_id").references((): AnyPgColumn => folder.id, {
      onDelete: "cascade",
    }),
    name: text("name").notNull(),
    deletedAt: timestamp("deleted_at"),
    // Set on a folder and everything inside it when the root is trashed, so a
    // restore can bring the whole subtree back without touching older trash.
    trashRootId: text("trash_root_id"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("folder_userId_parentId_idx").on(table.userId, table.parentId),
    index("folder_userId_deletedAt_idx").on(table.userId, table.deletedAt),
  ],
);

export const file = pgTable(
  "file",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    folderId: text("folder_id").references(() => folder.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    mimeType: text("mime_type").notNull(),
    size: bigint("size", { mode: "number" }).notNull(),
    storageKey: text("storage_key").notNull().unique(),
    shareToken: text("share_token").unique(),
    shareExpiresAt: timestamp("share_expires_at"),
    sharePasswordHash: text("share_password_hash"),
    starredAt: timestamp("starred_at"),
    lastViewedAt: timestamp("last_viewed_at"),
    deletedAt: timestamp("deleted_at"),
    trashRootId: text("trash_root_id"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("file_userId_createdAt_idx").on(table.userId, table.createdAt),
    index("file_userId_starredAt_idx").on(table.userId, table.starredAt),
    index("file_userId_deletedAt_idx").on(table.userId, table.deletedAt),
    index("file_userId_folderId_deletedAt_idx").on(
      table.userId,
      table.folderId,
      table.deletedAt,
    ),
  ],
);

export const uploadReservation = pgTable(
  "upload_reservation",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    storageKey: text("storage_key").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("upload_reservation_userId_idx").on(table.userId),
    index("upload_reservation_expiresAt_idx").on(table.expiresAt),
  ],
);

export const appSetting = pgTable("app_setting", {
  id: integer("id").primaryKey(),
  maxUploadSizeBytes: bigint("max_upload_size_bytes", { mode: "number" })
    .default(1073741824)
    .notNull(),
  storageCapacityBytes: bigint("storage_capacity_bytes", { mode: "number" })
    .default(0)
    .notNull(),
  defaultUserQuotaBytes: bigint("default_user_quota_bytes", { mode: "number" })
    .default(10737418240)
    .notNull(),
});

export const fileRelations = relations(file, ({ one }) => ({
  user: one(user, {
    fields: [file.userId],
    references: [user.id],
  }),
  folder: one(folder, {
    fields: [file.folderId],
    references: [folder.id],
  }),
}));

export const folderRelations = relations(folder, ({ one, many }) => ({
  user: one(user, {
    fields: [folder.userId],
    references: [user.id],
  }),
  parent: one(folder, {
    fields: [folder.parentId],
    references: [folder.id],
    relationName: "folderParent",
  }),
  children: many(folder, { relationName: "folderParent" }),
  files: many(file),
}));

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
  files: many(file),
  folders: many(folder),
  uploadReservations: many(uploadReservation),
}));

export const uploadReservationRelations = relations(
  uploadReservation,
  ({ one }) => ({
    user: one(user, {
      fields: [uploadReservation.userId],
      references: [user.id],
    }),
  }),
);

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}));
