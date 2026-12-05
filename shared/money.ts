import type { BidIncrementSlab } from './types.js';

export const DEFAULT_INCREMENT_SLABS: BidIncrementSlab[] = [
  { upToLakhs: 100, incrementLakhs: 5 },   // Below ₹1.00 Cr: +₹0.05 Cr
  { upToLakhs: 200, incrementLakhs: 10 },  // ₹1.00 Cr to below ₹2.00 Cr: +₹0.10 Cr
  { upToLakhs: 500, incrementLakhs: 20 },  // ₹2.00 Cr to below ₹5.00 Cr: +₹0.20 Cr
  { upToLakhs: null, incrementLakhs: 25 }, // ₹5.00 Cr and above: +₹0.25 Cr
];

/**
 * Converts integer Lakhs (e.g. 25, 100, 1800) to exact Crores float for numeric sorting/charts.
 */
export function lakhsToCrores(lakhs: number): number {
  return lakhs / 100;
}

/**
 * Converts Crores (e.g. 1.25) safely into integer Lakhs (125).
 */
export function croresToLakhs(crores: number): number {
  return Math.round(crores * 100);
}

/**
 * Formats integer Lakhs strictly in Crores (₹X.XX Cr), preserving exact 2-decimal precision.
 * Examples:
 * - 25 -> ₹0.25 Cr
 * - 50 -> ₹0.50 Cr
 * - 100 -> ₹1.00 Cr
 * - 12125 -> ₹121.25 Cr
 */
export function formatCrores(lakhs: number, withPrefix = true): string {
  const sign = lakhs < 0 ? '-' : '';
  const absLakhs = Math.abs(Math.round(lakhs));
  const wholeCr = Math.floor(absLakhs / 100);
  const remLakhs = absLakhs % 100;
  const formatted = `${wholeCr}.${String(remLakhs).padStart(2, '0')}`;
  return `${sign}${withPrefix ? '₹' : ''}${formatted} Cr`;
}

/**
 * Compact Crores display for tight table badges (e.g., ₹2 Cr or ₹0.30 Cr).
 */
export function formatCroresShort(lakhs: number): string {
  const absLakhs = Math.abs(Math.round(lakhs));
  if (absLakhs % 100 === 0) {
    return `${lakhs < 0 ? '-' : ''}₹${absLakhs / 100} Cr`;
  }
  return formatCrores(lakhs);
}

/**
 * Computes the next legal bid increment in Lakhs given the current highest bid.
 */
export function getBidIncrementLakhs(
  currentBidLakhs: number,
  slabs: BidIncrementSlab[] = DEFAULT_INCREMENT_SLABS
): number {
  const sorted = [...slabs].sort((a, b) => {
    if (a.upToLakhs === null) return 1;
    if (b.upToLakhs === null) return -1;
    return a.upToLakhs - b.upToLakhs;
  });

  for (const slab of sorted) {
    if (slab.upToLakhs === null || currentBidLakhs < slab.upToLakhs) {
      return slab.incrementLakhs;
    }
  }
  return sorted[sorted.length - 1]?.incrementLakhs ?? 25;
}

/**
 * Computes the next valid bid amount in Lakhs.
 * If no bid has been placed yet (currentBidLakhs === null), bidding opens at basePriceLakhs.
 */
export function getNextValidBidLakhs(
  currentBidLakhs: number | null,
  basePriceLakhs: number,
  slabs: BidIncrementSlab[] = DEFAULT_INCREMENT_SLABS
): number {
  if (currentBidLakhs === null) {
    return basePriceLakhs;
  }
  return currentBidLakhs + getBidIncrementLakhs(currentBidLakhs, slabs);
}
