import { describe, expect, it } from 'vitest';
import { bangkokDate, isFestiveSeason } from '../../src/p1/seasonal/season';

describe('festive season window (Bangkok time, inclusive)', () => {
  it('starts at Bangkok midnight on 25 Dec 2026, not UTC midnight', () => {
    expect(isFestiveSeason(new Date('2026-12-24T16:59:59Z'))).toBe(false); // 23:59:59 on the 24th in Bangkok
    expect(isFestiveSeason(new Date('2026-12-24T17:00:00Z'))).toBe(true); // 00:00 on the 25th in Bangkok
  });

  it('runs through the whole of 16 Jan 2027 and ends after it', () => {
    expect(isFestiveSeason(new Date('2027-01-01T05:00:00Z'))).toBe(true);
    expect(isFestiveSeason(new Date('2027-01-16T16:59:59Z'))).toBe(true); // 23:59:59 on the 16th
    expect(isFestiveSeason(new Date('2027-01-16T17:00:00Z'))).toBe(false); // 00:00 on the 17th
  });

  it('is off for the rest of the year', () => {
    expect(isFestiveSeason(new Date('2026-06-15T05:00:00Z'))).toBe(false);
    expect(isFestiveSeason(new Date('2027-12-25T05:00:00Z'))).toBe(false);
    expect(bangkokDate(new Date('2026-12-31T18:30:00Z'))).toBe('2027-01-01');
  });
});
