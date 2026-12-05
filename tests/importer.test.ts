import { describe, expect, it } from 'vitest';
import { buildSlotsFromPlayers } from '../server/src/dataset.js';
import {
  auctionSettingsSchema,
  importedAuctionPlayerSchema,
  importedRetainedPlayerSchema,
} from '../shared/schemas.js';
import type { AuctionPlayerRecord } from '../shared/types.js';

describe('Schema Validation & Dataset Import Helpers', () => {
  it('validates custom auction settings and rejects invalid min/max combinations', () => {
    const valid = auctionSettingsSchema.safeParse({
      roomName: 'Test Room',
      isPublic: false,
      minParticipants: 2,
      maxParticipants: 8,
      timerDurationSec: 20,
      startingPurseLakhs: 13000,
      applyRetentionDeductions: true,
      includeRetainedPlayers: true,
      maxSquadSize: 25,
      minSquadSize: 18,
      maxOverseas: 8,
      reserveMinSquadBudget: true,
      soundEnabledByDefault: true,
      autoBidEnabled: true,
      auctionFormat: 'retained_2027',
      incrementSlabs: [{ upToLakhs: null, incrementLakhs: 25 }],
    });
    expect(valid.success).toBe(true);

    const invalid = auctionSettingsSchema.safeParse({
      ...(valid.success ? valid.data : {}),
      minParticipants: 6,
      maxParticipants: 4,
    });
    expect(invalid.success).toBe(false);
  });

  it('preserves slot ordering in buildSlotsFromPlayers without mixing slots', () => {
    const sample: AuctionPlayerRecord[] = [
      {
        id: 'p1',
        srNo: 1,
        setNo: 2,
        setCode: 'AL1',
        firstName: 'Test',
        surname: 'One',
        fullName: 'Test One',
        country: 'India',
        isOverseas: false,
        stateAssociation: null,
        dob: null,
        age: 24,
        specialism: 'ALL-ROUNDER',
        battingStyle: 'RHB',
        bowlingStyle: null,
        testCaps: null,
        odiCaps: null,
        t20Caps: null,
        iplCaps: null,
        ipl2026Team: null,
        ipl2026Matches: null,
        cuaStatus: 'Capped',
        basePriceLakhs: 100,
      },
      {
        id: 'p2',
        srNo: 2,
        setNo: 1,
        setCode: 'BA1',
        firstName: 'Test',
        surname: 'Two',
        fullName: 'Test Two',
        country: 'Australia',
        isOverseas: true,
        stateAssociation: null,
        dob: null,
        age: 27,
        specialism: 'BATTER',
        battingStyle: 'LHB',
        bowlingStyle: null,
        testCaps: null,
        odiCaps: null,
        t20Caps: null,
        iplCaps: null,
        ipl2026Team: null,
        ipl2026Matches: null,
        cuaStatus: 'Capped',
        basePriceLakhs: 200,
      },
    ];

    const slots = buildSlotsFromPlayers(sample);
    expect(slots.map((s) => s.setNo)).toEqual([1, 2]);
    expect(slots[0].setCode).toBe('BA1');
    expect(slots[1].setCode).toBe('AL1');
  });

  it('validates imported player and retained schemas strictly', () => {
    expect(
      importedAuctionPlayerSchema.safeParse({
        srNo: 1,
        setNo: 1,
        setCode: 'BA1',
        firstName: 'Virat',
        surname: 'Kohli',
        country: 'India',
        specialism: 'BATTER',
        cuaStatus: 'Capped',
        basePriceLakhs: 200,
      }).success
    ).toBe(true);

    expect(
      importedRetainedPlayerSchema.safeParse({
        franchiseCode: 'RCB',
        fullName: 'Virat Kohli',
        isOverseas: false,
        salaryLakhs: 2100,
      }).success
    ).toBe(true);

    expect(
      importedRetainedPlayerSchema.safeParse({
        franchiseCode: 'INVALID_TEAM',
        fullName: 'Nobody',
        isOverseas: false,
        salaryLakhs: 100,
      }).success
    ).toBe(false);
  });
});
