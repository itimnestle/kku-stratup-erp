// Seasonal decoration window (Christmas → New Year 2570), inclusive, in Bangkok time.
// Outside the window nothing renders and the decoration chunk is never downloaded,
// so this can stay in the code after the season ends.
export const FESTIVE_FROM = '2026-12-25';
export const FESTIVE_UNTIL = '2027-01-16';

const bangkokDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Bangkok',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** YYYY-MM-DD for the given instant as seen in Bangkok. */
export function bangkokDate(now: Date): string {
  return bangkokDay.format(now);
}

export function isFestiveSeason(now: Date = new Date()): boolean {
  const day = bangkokDate(now);
  return day >= FESTIVE_FROM && day <= FESTIVE_UNTIL;
}

/** Club K mark: the Santa-hat variant during the festive window, the official mark otherwise. */
export const BRAND_MARK = isFestiveSeason() ? '/brand/kku-startup-mark-xmas.webp' : '/brand/kku-startup-mark.webp';
export const FESTIVE_FAVICON = '/favicon-xmas.png';

/** Evaluated once per page load, like the decoration layer itself. */
export const FESTIVE = isFestiveSeason();
