import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export interface DbTimelineStep {
  stepNumber: number;
  titleBn: string;
  subtitleBn: string;
  status: 'completed' | 'active' | 'pending';
}

export interface DbWaypoint {
  lat: number;
  lng: number;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email'),
  phone: text('phone'),
  name: text('name').notNull(),
  homeArea: text('home_area').notNull().default('মিরপুর-১০'),
  wardSmsConsent: boolean('ward_sms_consent').notNull().default(true),
  subscriptionStatus: text('subscription_status').notNull().default('UNREGISTERED'),
  authProvider: text('auth_provider').notNull().default('google'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const mediaAssets = pgTable('media_assets', {
  id: text('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid)
    .notNull(),
  mediaType: text('media_type').notNull(), // 'image' | 'audio'
  mimeType: text('mime_type').notNull(),
  dataBase64: text('data_base64').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  durationSec: integer('duration_sec').default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const hazards = pgTable('hazards', {
  id: serial('id').primaryKey(),
  reportCode: text('report_code').notNull().unique(),
  userUid: text('user_uid').references(() => users.uid),
  category: text('category').notNull(),
  layer: text('layer').notNull(),
  titleBn: text('title_bn').notNull(),
  shortLabelBn: text('short_label_bn').notNull(),
  locationBn: text('location_bn').notNull(),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  severity: text('severity').notNull().default('medium'),
  severityLabelBn: text('severity_label_bn').notNull(),
  confirmations: integer('confirmations').notNull().default(1),
  descriptionBn: text('description_bn'),
  statusLabelBn: text('status_label_bn').notNull().default('গৃহীত'),
  statusTone: text('status_tone').notNull().default('in_progress'),
  agencyBn: text('agency_bn').notNull(),
  slaBn: text('sla_bn').notNull().default('SLA: ৪ ঘণ্টা'),
  channel: text('channel').notNull().default('web'),
  photoMediaId: text('photo_media_id').references(() => mediaAssets.id),
  voiceMediaId: text('voice_media_id').references(() => mediaAssets.id),
  timelineJson: jsonb('timeline_json').$type<DbTimelineStep[]>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const savedRoutes = pgTable('saved_routes', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid)
    .notNull(),
  nameBn: text('name_bn').notNull(),
  originLabel: text('origin_label').notNull(),
  originLat: doublePrecision('origin_lat').notNull(),
  originLng: doublePrecision('origin_lng').notNull(),
  destLabel: text('dest_label').notNull(),
  destLat: doublePrecision('dest_lat').notNull(),
  destLng: doublePrecision('dest_lng').notNull(),
  travelMode: text('travel_mode').notNull().default('TRANSIT'),
  waypointsJson: jsonb('waypoints_json').$type<DbWaypoint[]>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  hazards: many(hazards),
  mediaAssets: many(mediaAssets),
  savedRoutes: many(savedRoutes),
}));

export const hazardsRelations = relations(hazards, ({ one }) => ({
  author: one(users, {
    fields: [hazards.userUid],
    references: [users.uid],
  }),
  photoMedia: one(mediaAssets, {
    fields: [hazards.photoMediaId],
    references: [mediaAssets.id],
  }),
  voiceMedia: one(mediaAssets, {
    fields: [hazards.voiceMediaId],
    references: [mediaAssets.id],
  }),
}));

export const mediaAssetsRelations = relations(mediaAssets, ({ one }) => ({
  uploader: one(users, {
    fields: [mediaAssets.userUid],
    references: [users.uid],
  }),
}));

export const savedRoutesRelations = relations(savedRoutes, ({ one }) => ({
  owner: one(users, {
    fields: [savedRoutes.userUid],
    references: [users.uid],
  }),
}));
