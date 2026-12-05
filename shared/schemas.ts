import { z } from 'zod';
import { DEFAULT_INCREMENT_SLABS } from './money.js';
import type { AuctionSettings } from './types.js';

export const franchiseCodeSchema = z.enum([
  'CSK',
  'MI',
  'RCB',
  'KKR',
  'SRH',
  'RR',
  'DC',
  'PBKS',
  'GT',
  'LSG',
]);

export const bidIncrementSlabSchema = z.object({
  upToLakhs: z.number().int().positive().nullable(),
  incrementLakhs: z.number().int().positive().max(500),
});

export const auctionSettingsSchema = z.object({
  roomName: z.string().trim().min(2).max(48),
  isPublic: z.boolean(),
  minParticipants: z.number().int().min(2).max(10),
  maxParticipants: z.number().int().min(2).max(10),
  timerDurationSec: z.number().int().min(5).max(120),
  startingPurseLakhs: z.number().int().min(500).max(50000),
  applyRetentionDeductions: z.boolean(),
  includeRetainedPlayers: z.boolean(),
  maxSquadSize: z.number().int().min(15).max(30),
  minSquadSize: z.number().int().min(11).max(25),
  maxOverseas: z.number().int().min(4).max(12),
  reserveMinSquadBudget: z.boolean(),
  soundEnabledByDefault: z.boolean(),
  autoBidEnabled: z.boolean(),
  auctionFormat: z.enum(['retained_2027', 'mega_fresh']),
  incrementSlabs: z.array(bidIncrementSlabSchema).min(1).max(8),
}).refine((val) => val.maxParticipants >= val.minParticipants, {
  message: 'Max participants must be >= min participants',
}).refine((val) => val.maxSquadSize >= val.minSquadSize, {
  message: 'Max squad size must be >= min squad size',
});

export const DEFAULT_RETAINED_SETTINGS: AuctionSettings = {
  roomName: 'IPL 2027 Mega Arena',
  isPublic: true,
  minParticipants: 2,
  maxParticipants: 10,
  timerDurationSec: 20,
  startingPurseLakhs: 13000, // ₹130.00 Cr official IPL 2027 Retained PDF cap
  applyRetentionDeductions: true,
  includeRetainedPlayers: true,
  maxSquadSize: 25,
  minSquadSize: 18,
  maxOverseas: 8,
  reserveMinSquadBudget: true,
  soundEnabledByDefault: true,
  autoBidEnabled: true,
  auctionFormat: 'retained_2027',
  incrementSlabs: DEFAULT_INCREMENT_SLABS,
};

export const DEFAULT_MEGA_FRESH_SETTINGS: AuctionSettings = {
  ...DEFAULT_RETAINED_SETTINGS,
  roomName: 'Fresh Mega Auction ₹120 Cr',
  startingPurseLakhs: 12000, // ₹120.00 Cr fresh mega auction default
  applyRetentionDeductions: false,
  includeRetainedPlayers: false,
  auctionFormat: 'mega_fresh',
};

export const importedAuctionPlayerSchema = z.object({
  id: z.string().min(1).optional(),
  srNo: z.coerce.number().int().positive(),
  setNo: z.coerce.number().int().positive(),
  setCode: z.string().trim().min(1).max(16),
  firstName: z.string().trim().min(1),
  surname: z.string().trim().optional().default(''),
  fullName: z.string().trim().min(1).optional(),
  country: z.string().trim().min(1),
  isOverseas: z.boolean().optional(),
  stateAssociation: z.string().trim().nullable().optional(),
  dob: z.string().trim().nullable().optional(),
  age: z.coerce.number().int().positive().nullable().optional(),
  specialism: z.enum(['BATTER', 'BOWLER', 'ALL-ROUNDER', 'WICKETKEEPER']),
  battingStyle: z.string().trim().nullable().optional(),
  bowlingStyle: z.string().trim().nullable().optional(),
  testCaps: z.coerce.number().int().nonnegative().nullable().optional(),
  odiCaps: z.coerce.number().int().nonnegative().nullable().optional(),
  t20Caps: z.coerce.number().int().nonnegative().nullable().optional(),
  iplCaps: z.coerce.number().int().nonnegative().nullable().optional(),
  ipl2026Team: z.string().trim().nullable().optional(),
  ipl2026Matches: z.coerce.number().int().nonnegative().nullable().optional(),
  cuaStatus: z.enum(['Capped', 'Uncapped', 'Associate']),
  basePriceLakhs: z.coerce.number().int().positive(),
  imageUrl: z.string().url().nullable().optional(),
});

export const importedRetainedPlayerSchema = z.object({
  id: z.string().min(1).optional(),
  franchiseCode: franchiseCodeSchema,
  fullName: z.string().trim().min(1),
  rawName: z.string().trim().optional(),
  isOverseas: z.boolean(),
  isTraded: z.boolean().optional().default(false),
  country: z.string().trim().optional(),
  role: z.enum(['BATTER', 'BOWLER', 'ALL-ROUNDER', 'WICKETKEEPER']).nullable().optional(),
  salaryLakhs: z.coerce.number().int().nonnegative(),
  battingStyle: z.string().trim().nullable().optional(),
  bowlingStyle: z.string().trim().nullable().optional(),
  age: z.coerce.number().int().positive().nullable().optional(),
  imageUrl: z.string().url().nullable().optional(),
});
