import { LangCode } from '../i18n/astro-names';

const LOCALE: Record<LangCode, string> = { en: 'en-IN', hi: 'hi-IN', ta: 'ta-IN', te: 'te-IN', ml: 'ml-IN' };

/** "6:29 am" in the app language; "-" when missing. */
export function timeText(d: Date | null, lang: LangCode): string {
  if (!d) return '-';
  return d.toLocaleTimeString(LOCALE[lang], { hour: 'numeric', minute: '2-digit' });
}

/** True when `d` falls on a later calendar day than `day` (show "next day"). */
export function isLaterDay(d: Date | null, day: Date): boolean {
  if (!d) return false;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() > new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
}

/** "Tuesday, 1 December 2026" in the app language. */
export function dateText(d: Date, lang: LangCode): string {
  return d.toLocaleDateString(LOCALE[lang], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
