import * as A from 'astronomy-engine';

/**
 * Daily Panchangam - worked out in the app with Astronomy Engine (MIT licence, free,
 * offline), no paid API. Same sidereal method as the kundli engine: Lahiri ayanamsa
 * (23.245524743° at 21 Mar 1956 + IAU 1976 precession, plus nutation).
 *
 * A Panchangam day runs from sunrise to the next sunrise. Every limb (tithi, nakshatra,
 * yoga, karana) is listed with the time it ends; a day can have two of one kind.
 * Month names follow the Amanta calendar (Telugu / South India: the month ends on Amavasya).
 * Times are instants (Date); show them in the phone's time zone.
 */

const D2R = Math.PI / 180;
const DAY = 86400000;
const norm = (x: number) => ((x % 360) + 360) % 360;
/** Angle difference in (-180, 180]. */
const wrap = (x: number) => {
  const v = norm(x);
  return v > 180 ? v - 360 : v;
};

function lahiri(t: A.AstroTime): number {
  const T = t.tt / 36525;
  const T0 = (2435553.5 - 2451545.0) / 36525;
  const pA = (x: number) => (5029.0966 * x + 1.11113 * x * x - 0.000006 * x * x * x) / 3600;
  const om = (125.04452 - 1934.136261 * T) * D2R;
  const L = (280.4665 + 36000.7698 * T) * D2R;
  const Lm = (218.3165 + 481267.8813 * T) * D2R;
  const nut = (-17.2 * Math.sin(om) - 1.32 * Math.sin(2 * L) - 0.23 * Math.sin(2 * Lm) + 0.21 * Math.sin(2 * om)) / 3600;
  return 23.245524743 + (pA(T) - pA(T0)) + nut;
}

const time = (ms: number) => A.MakeTime(new Date(ms));
/** Sidereal (Lahiri) longitude of the Sun / Moon, degrees. */
export function siderealSun(ms: number): number {
  const t = time(ms);
  return norm(A.SunPosition(t).elon - lahiri(t));
}
export function siderealMoon(ms: number): number {
  const t = time(ms);
  return norm(A.EclipticGeoMoon(t).lon - lahiri(t));
}
/** Moon minus Sun (0-360): tithi = 12° each, karana = 6° each. */
const elongation = (ms: number) => norm(A.MoonPhase(time(ms)));
/** Sun plus Moon (sidereal): yoga = 13°20' each. */
const yogaAngle = (ms: number) => norm(siderealSun(ms) + siderealMoon(ms));

/** Next time after `startMs` when the (always increasing) angle reaches `target`. */
function nextCrossing(angle: (ms: number) => number, target: number, startMs: number, maxHours = 72): number | null {
  const f = (ms: number) => wrap(angle(ms) - target);
  let t0 = startMs;
  let f0 = f(t0);
  const step = 3600000; // 1 hour (the Moon moves about half a degree an hour)
  for (let i = 0; i < maxHours; i++) {
    const t1 = t0 + step;
    const f1 = f(t1);
    if (f0 < 0 && f1 >= 0 && f1 - f0 < 90) {
      let a = t0;
      let b = t1;
      for (let k = 0; k < 40 && b - a > 500; k++) {
        const m = (a + b) / 2;
        if (f(m) < 0) a = m;
        else b = m;
      }
      return b;
    }
    t0 = t1;
    f0 = f1;
  }
  return null;
}

export interface Limb {
  /** 0-based: tithi 0-29 (14 = Purnima, 29 = Amavasya), nakshatra 0-26, yoga 0-26, karana 0-59. */
  index: number;
  /** When it ends (null: could not be found). */
  end: Date | null;
}

/** Limbs in force from sunrise until the next sunrise, each with its end time. */
function limbs(angle: (ms: number) => number, width: number, count: number, fromMs: number, toMs: number): Limb[] {
  const out: Limb[] = [];
  let t = fromMs;
  let idx = Math.floor(angle(t) / width) % count;
  for (let guard = 0; guard < 4; guard++) {
    const endMs = nextCrossing(angle, ((idx + 1) % count) * width, t);
    out.push({ index: idx, end: endMs === null ? null : new Date(endMs) });
    if (endMs === null || endMs >= toMs) break;
    t = endMs + 1000;
    idx = (idx + 1) % count;
  }
  return out;
}

export interface Span {
  start: Date;
  end: Date;
}

export interface Panchang {
  /** Local midnight of the day asked for. */
  date: Date;
  sunrise: Date | null;
  sunset: Date | null;
  nextSunrise: Date | null;
  moonrise: Date | null;
  moonset: Date | null;
  /** 0 = Sunday ... 6 = Saturday (weekday of the sunrise). */
  vara: number;
  tithis: Limb[];
  nakshatras: Limb[];
  yogas: Limb[];
  karanas: Limb[];
  /** 0 = Shukla (waxing), 1 = Krishna (waning), at sunrise. */
  paksha: number;
  /** Rasi 0 (Mesha) .. 11 (Meena) at sunrise. */
  moonRasi: number;
  sunRasi: number;
  rahu: Span | null;
  yamagandam: Span | null;
  gulika: Span | null;
  abhijit: Span | null;
  /** Amanta lunar month 0 (Chaitra) .. 11 (Phalguna); adhika = extra (leap) month. */
  month: number;
  adhika: boolean;
  /** 60-year cycle 0 (Prabhava) .. 59 (Akshaya); the year starts at Ugadi. */
  samvatsara: number;
  /** 0 = Uttarayana, 1 = Dakshinayana. */
  ayana: number;
  /** 0 Vasanta, 1 Grishma, 2 Varsha, 3 Sharad, 4 Hemanta, 5 Shishira. */
  ritu: number;
}

/** Rahu Kalam, Yamagandam, Gulika: which eighth of the daytime, by weekday (Sunday first). */
const RAHU = [8, 2, 7, 5, 6, 4, 3];
const YAMA = [5, 4, 3, 2, 1, 7, 6];
const GULIKA = [7, 6, 5, 4, 3, 2, 1];

function eighth(rise: number, set: number, part: number): Span {
  const len = (set - rise) / 8;
  return { start: new Date(rise + (part - 1) * len), end: new Date(rise + part * len) };
}

/**
 * Panchangam of one day at a place.
 * @param day any time on the wanted calendar day (the phone's time zone is used)
 * @param lat latitude, @param lon east longitude (degrees)
 */
export function panchang(day: Date, lat: number, lon: number): Panchang {
  const midnight = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  const obs = new A.Observer(lat, lon, 0);
  const rise = A.SearchRiseSet(A.Body.Sun, obs, +1, midnight, 1);
  const set = rise ? A.SearchRiseSet(A.Body.Sun, obs, -1, rise, 1) : null;
  const next = set ? A.SearchRiseSet(A.Body.Sun, obs, +1, set, 1) : null;
  const nextMidnight = new Date(midnight.getFullYear(), midnight.getMonth(), midnight.getDate() + 1);
  const inDay = (x: A.AstroTime | null) => (x && x.date < nextMidnight ? x.date : null);
  const moonrise = inDay(A.SearchRiseSet(A.Body.Moon, obs, +1, midnight, 1));
  const moonset = inDay(A.SearchRiseSet(A.Body.Moon, obs, -1, midnight, 1));

  // Polar day / night: count the day from 6 am to 6 am.
  const from = rise ? rise.date.getTime() : midnight.getTime() + 6 * 3600000;
  const to = next ? next.date.getTime() : from + DAY;

  const tithis = limbs(elongation, 12, 30, from, to);
  const karanas = limbs(elongation, 6, 60, from, to);
  const nakshatras = limbs(siderealMoon, 360 / 27, 27, from, to);
  const yogas = limbs(yogaAngle, 360 / 27, 27, from, to);

  const vara = new Date(from).getDay();
  const sr = rise?.date.getTime();
  const ss = set?.date.getTime();
  const day8 = (table: number[]) => (sr !== undefined && ss !== undefined ? eighth(sr, ss, table[vara]) : null);
  const muhurta = sr !== undefined && ss !== undefined ? (ss - sr) / 15 : 0;

  // Amanta month: named by the Sun's rasi at the new moon that began it.
  const t0 = A.MakeTime(new Date(from));
  const prevNew = A.SearchMoonPhase(0, t0, -35);
  const nextNew = A.SearchMoonPhase(0, t0, 35);
  const sunRasiAt = (t: A.AstroTime | null) => (t ? Math.floor(siderealSun(t.date.getTime()) / 30) : 0);
  const r1 = sunRasiAt(prevNew);
  const month = (r1 + 1) % 12;
  const adhika = !!nextNew && sunRasiAt(nextNew) === r1;

  // Shalivahana Saka year (starts at Ugadi, Chaitra Shukla Pratipada) -> 60-year cycle.
  const gm = midnight.getMonth() + 1;
  const saka = midnight.getFullYear() - 78 - (gm <= 4 && month >= 8 ? 1 : 0);
  const sunRasi = Math.floor(siderealSun(from) / 30);

  return {
    date: midnight,
    sunrise: rise?.date ?? null,
    sunset: set?.date ?? null,
    nextSunrise: next?.date ?? null,
    moonrise,
    moonset,
    vara,
    tithis,
    nakshatras,
    yogas,
    karanas,
    paksha: tithis[0].index < 15 ? 0 : 1,
    moonRasi: Math.floor(siderealMoon(from) / 30),
    sunRasi,
    rahu: day8(RAHU),
    yamagandam: day8(YAMA),
    gulika: day8(GULIKA),
    abhijit: sr !== undefined && muhurta ? { start: new Date(sr + 7 * muhurta), end: new Date(sr + 8 * muhurta) } : null,
    month,
    adhika,
    samvatsara: (((saka + 11) % 60) + 60) % 60,
    ayana: [9, 10, 11, 0, 1, 2].includes(sunRasi) ? 0 : 1,
    ritu: Math.floor(month / 2),
  };
}

/** Karana name index 0-10 for karana 0-59: Kimstughna, 7 moving ones, Shakuni, Chatushpada, Naga. */
export function karanaName(k: number): number {
  if (k === 0) return 0;
  if (k >= 57) return k - 49; // 57 Shakuni -> 8, 58 Chatushpada -> 9, 59 Naga -> 10
  return ((k - 1) % 7) + 1;
}

/** One calendar day: tithi and nakshatra at that place's sunrise (no end times; fast). */
export interface DayMark {
  date: Date;
  /** Tithi 0-29 at sunrise (14 = Purnima, 29 = Amavasya). */
  tithi: number;
  /** Nakshatra 0-26 at sunrise. */
  nakshatra: number;
  /** The Sun moves into a new rasi this day (Sankranti): the new rasi 0-11, else -1. */
  sankranti: number;
}

/** Tithi and nakshatra at sunrise of `day` at a place (for the month calendar). */
export function dayMark(day: Date, lat: number, lon: number): DayMark {
  const midnight = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  const rise = A.SearchRiseSet(A.Body.Sun, new A.Observer(lat, lon, 0), +1, midnight, 1);
  const t = rise ? rise.date.getTime() : midnight.getTime() + 6 * 3600000;
  const s1 = Math.floor(siderealSun(t) / 30);
  const s2 = Math.floor(siderealSun(t + DAY) / 30);
  return {
    date: midnight,
    tithi: Math.floor(elongation(t) / 12) % 30,
    nakshatra: Math.floor(siderealMoon(t) / (360 / 27)) % 27,
    sankranti: s1 !== s2 ? s2 : -1,
  };
}
