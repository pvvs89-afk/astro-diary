import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonMenuButton, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { chevronBack, chevronForward } from 'ionicons/icons';
import { LangButtonComponent } from '../i18n/lang-button.component';
import { I18nService } from '../i18n/i18n.service';
import { LangCode, NAKSHATRA_NAMES, RASI_NAMES } from '../i18n/astro-names';
import { DayMark, dayMark, panchang } from './panchang-calc';
import { PanchangPlacePickerComponent } from './panchang-place-picker.component';
import { PanchangPlaceService } from './panchang-place.service';
import { LUNAR_MONTH_NAMES, PANCHANG_TEXT, TITHI_NAMES, rituText, samvatsaraText } from './panchang-text';

const LOCALE: Record<LangCode, string> = { en: 'en-IN', hi: 'hi-IN', ta: 'ta-IN', te: 'te-IN', ml: 'ml-IN' };

/**
 * Panchangam month calendar for the customer's place: each date with its tithi and
 * nakshatra at sunrise, Purnima / Amavasya / Ekadashi / Sankranti marked. ‹ › for other
 * months; tapping a date opens that day's full Panchangam (/panchang?date=...).
 */
@Component({
  selector: 'app-panchang-calendar',
  standalone: true,
  imports: [IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton, IonMenuButton, IonContent, IonSpinner, IonIcon, LangButtonComponent, PanchangPlacePickerComponent],
  template: `
    <ion-header>
      <ion-toolbar color="primary">
        <ion-buttons slot="start">
          <ion-back-button [attr.aria-label]="t('back')" defaultHref="/main"></ion-back-button>
          <ion-menu-button [attr.aria-label]="t('menu')"></ion-menu-button>
        </ion-buttons>
        <ion-title>{{ tx().cal_title }}</ion-title>
        <ion-buttons slot="end"><app-lang-button></app-lang-button></ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding ad-sky">
      @if (!places.place()) {
        <div class="page-loading" role="status" aria-live="polite">
          <ion-spinner name="crescent" aria-hidden="true"></ion-spinner>
          <span>{{ tx().finding }}</span>
        </div>
      }
      <div class="wrap">
        <app-panchang-place-picker></app-panchang-place-picker>

        <div class="month-nav">
          <button type="button" class="nav-btn" (click)="move(-1)" [attr.aria-label]="tx().prev"><ion-icon name="chevron-back" aria-hidden="true"></ion-icon></button>
          <div class="m-mid">
            <b class="ad-head">{{ monthTitle() }}</b>
            @if (yearInfo(); as y) { <span class="yr">{{ y.year }}</span><span class="lm">{{ y.months }}</span> }
            @if (!isThisMonth()) { <button type="button" class="link" (click)="goToday()">{{ tx().today }}</button> }
          </div>
          <button type="button" class="nav-btn" (click)="move(1)" [attr.aria-label]="tx().next"><ion-icon name="chevron-forward" aria-hidden="true"></ion-icon></button>
        </div>

        <div class="grid" role="grid" [attr.aria-label]="monthTitle()">
          @for (w of weekdays(); track $index) { <span class="wd" role="columnheader">{{ w }}</span> }
          @for (b of blanks(); track $index) { <span class="blank" aria-hidden="true"></span> }
          @for (d of days(); track d.date.getTime()) {
            <button type="button" class="day" role="gridcell" [class.today]="isToday(d)" [class.sun]="d.date.getDay() === 0"
                    [class.full]="d.tithi === 14" [class.new]="d.tithi === 29" [class.eka]="d.tithi === 10 || d.tithi === 25"
                    (click)="open(d)" [attr.aria-label]="label(d)">
              <span class="num">{{ d.date.getDate() }}</span>
              <span class="mark" aria-hidden="true">{{ mark(d) }}</span>
              <span class="ti">{{ tithi(d.tithi) }}</span>
              <span class="nk">{{ nak[lang()][d.nakshatra] }}</span>
            </button>
          }
        </div>

        <p class="legend">🌕 {{ tithiNames[lang()][14] }} · 🌑 {{ tithiNames[lang()][15] }} · ⭐ {{ tithiNames[lang()][10] }} · ☀️ {{ tx().sankranti }}</p>
        <p class="hint">{{ tx().tap_day }}</p>
      </div>
    </ion-content>
  `,
  styles: [
    `
      .wrap { max-width: 760px; margin: 0 auto; display: flex; flex-direction: column; gap: 12px; }
      .month-nav { display: flex; align-items: center; gap: 8px; }
      .m-mid { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 2px; }
      .m-mid b { font-size: 18px; color: var(--ion-color-primary); }
      .yr { font-size: 14px; font-weight: 700; color: var(--ion-text-color); text-align: center; }
      .lm { font-size: 12.5px; color: var(--ion-color-medium); text-align: center; }
      .nav-btn { width: 40px; height: 40px; border-radius: 50%; border: 1px solid var(--ad-line); background: var(--ad-card, var(--ion-card-background)); color: var(--ion-color-primary);
        font-size: 20px; display: flex; align-items: center; justify-content: center; cursor: pointer; }
      .link { border: 0; background: none; padding: 0; color: var(--ion-color-primary); font: inherit; font-size: 13px; font-weight: 600; text-decoration: underline; cursor: pointer; }
      .grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; }
      .wd { text-align: center; font-size: 11.5px; font-weight: 700; color: var(--ion-color-medium); padding: 4px 0; }
      .day { position: relative; min-height: 64px; padding: 4px 3px; border-radius: 10px; border: 1px solid var(--ad-line); cursor: pointer; text-align: left;
        background: var(--ad-card, var(--ion-card-background)); color: var(--ion-text-color); font: inherit; display: flex; flex-direction: column; gap: 1px; overflow: hidden; }
      .day:hover { border-color: var(--ion-color-primary); }
      .day.sun .num { color: var(--ion-color-danger); }
      .day.today { border: 2px solid var(--ion-color-primary); background: rgba(var(--ion-color-primary-rgb), 0.1); }
      .day.full { background: color-mix(in srgb, #F5C518 14%, var(--ad-card, #fff)); }
      .day.new { background: color-mix(in srgb, #5B5B7A 14%, var(--ad-card, #fff)); }
      .num { font-weight: 800; font-size: 15px; }
      .mark { position: absolute; top: 3px; right: 4px; font-size: 12px; }
      .ti { font-size: 10.5px; line-height: 1.2; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .nk { font-size: 10px; line-height: 1.2; color: var(--ion-color-medium); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .legend, .hint { margin: 0; text-align: center; font-size: 12.5px; color: var(--ion-color-medium); }
      @media (max-width: 420px) { .nk { display: none; } .day { min-height: 54px; } }
    `,
  ],
})
export class PanchangCalendarPage implements OnInit {
  readonly places = inject(PanchangPlaceService);
  private i18n = inject(I18nService);
  private router = inject(Router);
  readonly t = this.i18n.t;
  readonly lang = this.i18n.lang;
  readonly tx = computed(() => PANCHANG_TEXT[this.lang()]);
  readonly nak = NAKSHATRA_NAMES;
  readonly tithiNames = TITHI_NAMES;

  /** First day of the month shown. */
  readonly month = signal(this.firstOfMonth(new Date()));
  readonly days = computed<DayMark[]>(() => {
    const pl = this.places.place();
    if (!pl) return [];
    const m = this.month();
    const n = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    const out: DayMark[] = [];
    for (let d = 1; d <= n; d++) out.push(dayMark(new Date(m.getFullYear(), m.getMonth(), d), pl.lat, pl.lon));
    return out;
  });
  /** Year name (Samvatsaram) and lunar months of the month shown, e.g. "Parabhava Samvatsaram", "Kartika – Margashira". */
  readonly yearInfo = computed(() => {
    const pl = this.places.place();
    if (!pl) return null;
    const lang = this.lang();
    const m = this.month();
    const a = panchang(m, pl.lat, pl.lon);
    const b = panchang(new Date(m.getFullYear(), m.getMonth() + 1, 0), pl.lat, pl.lon);
    const year = a.samvatsara === b.samvatsara ? samvatsaraText(a.samvatsara, lang) : `${samvatsaraText(a.samvatsara, lang)} → ${samvatsaraText(b.samvatsara, lang)}`;
    const mName = (x: typeof a) => (x.adhika ? this.tx().adhika + ' ' : '') + LUNAR_MONTH_NAMES[lang][x.month];
    const months = a.month === b.month && a.adhika === b.adhika ? mName(a) : `${mName(a)} – ${mName(b)}`;
    const ritu = a.ritu === b.ritu ? rituText(a.ritu, lang) : `${rituText(a.ritu, lang)} – ${rituText(b.ritu, lang)}`;
    return { year: `${year} · ${ritu}`, months };
  });
  readonly blanks = computed(() => new Array(this.month().getDay()).fill(0));
  readonly monthTitle = computed(() => this.month().toLocaleDateString(LOCALE[this.lang()], { month: 'long', year: 'numeric' }));
  /** Sun .. Sat in the app language (1 Jan 2023 was a Sunday). */
  readonly weekdays = computed(() =>
    Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + i).toLocaleDateString(LOCALE[this.lang()], { weekday: 'short' })),
  );
  readonly isThisMonth = computed(() => this.month().getTime() === this.firstOfMonth(new Date()).getTime());

  constructor() {
    addIcons({ chevronBack, chevronForward });
  }

  ngOnInit(): void {
    this.places.start();
  }

  firstOfMonth(d: Date): Date {
    return new Date(d.getFullYear(), d.getMonth(), 1);
  }

  move(n: number): void {
    const m = this.month();
    this.month.set(new Date(m.getFullYear(), m.getMonth() + n, 1));
  }

  goToday(): void {
    this.month.set(this.firstOfMonth(new Date()));
  }

  isToday(d: DayMark): boolean {
    const n = new Date();
    return d.date.getFullYear() === n.getFullYear() && d.date.getMonth() === n.getMonth() && d.date.getDate() === n.getDate();
  }

  tithi(i: number): string {
    const names = TITHI_NAMES[this.lang()];
    return i === 14 ? names[14] : i === 29 ? names[15] : names[i % 15];
  }

  mark(d: DayMark): string {
    if (d.tithi === 14) return '🌕';
    if (d.tithi === 29) return '🌑';
    if (d.sankranti >= 0) return '☀️';
    if (d.tithi === 10 || d.tithi === 25) return '⭐';
    return '';
  }

  label(d: DayMark): string {
    const s = d.sankranti >= 0 ? `, ${RASI_NAMES[this.lang()][d.sankranti]} ${this.tx().sankranti}` : '';
    return `${d.date.toLocaleDateString(LOCALE[this.lang()], { day: 'numeric', month: 'long' })}: ${this.tithi(d.tithi)}, ${this.nak[this.lang()][d.nakshatra]}${s}`;
  }

  open(d: DayMark): void {
    const p = (n: number) => String(n).padStart(2, '0');
    void this.router.navigate(['/panchang'], { queryParams: { date: `${d.date.getFullYear()}-${p(d.date.getMonth() + 1)}-${p(d.date.getDate())}` } });
  }
}
