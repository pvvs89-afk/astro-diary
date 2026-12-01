import { Component, OnInit, computed, inject, signal } from '@angular/core';
import {
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonMenuButton,
  IonSpinner,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { calendarOutline, chevronBack, chevronForward } from 'ionicons/icons';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LangButtonComponent } from '../i18n/lang-button.component';
import { PanchangPlacePickerComponent } from './panchang-place-picker.component';
import { I18nService } from '../i18n/i18n.service';
import { NAKSHATRA_NAMES, RASI_NAMES } from '../i18n/astro-names';
import { Limb, Panchang, Span, karanaName, panchang } from './panchang-calc';
import { dateText, isLaterDay, timeText } from './panchang-format';
import { PanchangPlaceService } from './panchang-place.service';
import {
  AYANA_NAMES,
  KARANA_NAMES,
  LUNAR_MONTH_NAMES,
  PAKSHA_NAMES,
  PANCHANG_TEXT,
  RITU_NAMES,
  SAMVATSARA_NAMES,
  VARA_NAMES,
  YOGA_NAMES,
  tithiText,
} from './panchang-text';

/** Full daily Panchangam for a place, any day (‹ ›), in the app language. */
@Component({
  selector: 'app-panchang',
  standalone: true,
  imports: [IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton, IonMenuButton, IonContent, IonSpinner, IonIcon, LangButtonComponent, RouterLink, PanchangPlacePickerComponent],
  template: `
    <ion-header>
      <ion-toolbar color="primary">
        <ion-buttons slot="start">
          <ion-back-button [attr.aria-label]="t('back')" defaultHref="/main"></ion-back-button>
          <ion-menu-button [attr.aria-label]="t('menu')"></ion-menu-button>
        </ion-buttons>
        <ion-title>{{ tx().page }}</ion-title>
        <ion-buttons slot="end"><app-lang-button></app-lang-button></ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding ad-sky">
      @if (!p()) {
        <div class="page-loading" role="status" aria-live="polite">
          <ion-spinner name="crescent" aria-hidden="true"></ion-spinner>
          <span>{{ tx().finding }}</span>
        </div>
      }
      @if (p(); as d) {
        <div class="wrap">
          <!-- Day -->
          <div class="day-nav">
            <button type="button" class="nav-btn" (click)="move(-1)" [attr.aria-label]="tx().prev"><ion-icon name="chevron-back" aria-hidden="true"></ion-icon></button>
            <div class="day-mid">
              <b>{{ dateText(d.date) }}</b>
              @if (!isToday()) { <button type="button" class="link" (click)="day.set(today())">{{ tx().today }}</button> }
            </div>
            <button type="button" class="nav-btn" (click)="move(1)" [attr.aria-label]="tx().next"><ion-icon name="chevron-forward" aria-hidden="true"></ion-icon></button>
          </div>

          <!-- Place (the Panchangam depends on it) -->
          <app-panchang-place-picker></app-panchang-place-picker>
          <a class="cal-link" routerLink="/panchang-calendar"><ion-icon name="calendar-outline" aria-hidden="true"></ion-icon> {{ tx().cal_title }}</a>

          <!-- Five limbs -->
          <section class="card">
            <h3 class="ad-head">{{ tx().limbs }}</h3>
            <dl>
              <dt>{{ tx().vara }}</dt><dd>{{ vara[lang()][d.vara] }}</dd>
              <dt>{{ tx().tithi }}</dt><dd>@for (l of d.tithis; track $index) { <span class="limb">{{ name('t', l) }} <small>{{ until(l, d) }}</small></span> }</dd>
              <dt>{{ tx().nakshatra }}</dt><dd>@for (l of d.nakshatras; track $index) { <span class="limb">{{ name('n', l) }} <small>{{ until(l, d) }}</small></span> }</dd>
              <dt>{{ tx().yoga }}</dt><dd>@for (l of d.yogas; track $index) { <span class="limb">{{ name('y', l) }} <small>{{ until(l, d) }}</small></span> }</dd>
              <dt>{{ tx().karana }}</dt><dd>@for (l of d.karanas; track $index) { <span class="limb">{{ name('k', l) }} <small>{{ until(l, d) }}</small></span> }</dd>
            </dl>
          </section>

          <!-- Times -->
          <section class="card">
            <h3 class="ad-head">{{ tx().avoid }}</h3>
            <dl>
              <dt>{{ tx().rahu }}</dt><dd class="bad">{{ span(d.rahu) }}</dd>
              <dt>{{ tx().yama }}</dt><dd class="bad">{{ span(d.yamagandam) }}</dd>
              <dt>{{ tx().gulika }}</dt><dd class="bad">{{ span(d.gulika) }}</dd>
            </dl>
            <h3 class="ad-head">{{ tx().good }}</h3>
            <dl>
              <dt>{{ tx().abhijit }}</dt><dd class="good">{{ span(d.abhijit) }}</dd>
            </dl>
          </section>

          <section class="card">
            <h3 class="ad-head">{{ tx().sun_moon }}</h3>
            <dl>
              <dt>{{ tx().sunrise }}</dt><dd>{{ time(d.sunrise) }}</dd>
              <dt>{{ tx().sunset }}</dt><dd>{{ time(d.sunset) }}</dd>
              <dt>{{ tx().moonrise }}</dt><dd>{{ d.moonrise ? time(d.moonrise) : tx().none_today }}</dd>
              <dt>{{ tx().moonset }}</dt><dd>{{ d.moonset ? time(d.moonset) : tx().none_today }}</dd>
              <dt>{{ tx().moon_rasi }}</dt><dd>{{ rasi[lang()][d.moonRasi] }}</dd>
              <dt>{{ tx().sun_rasi }}</dt><dd>{{ rasi[lang()][d.sunRasi] }}</dd>
            </dl>
          </section>

          <section class="card">
            <h3 class="ad-head">{{ tx().calendar }}</h3>
            <dl>
              <dt>{{ tx().samvatsara }}</dt><dd>{{ samvatsara[lang()][d.samvatsara] }}</dd>
              <dt>{{ tx().ayana }}</dt><dd>{{ ayana[lang()][d.ayana] }}</dd>
              <dt>{{ tx().ritu }}</dt><dd>{{ ritu[lang()][d.ritu] }}</dd>
              <dt>{{ tx().month }}</dt><dd>{{ d.adhika ? tx().adhika + ' ' : '' }}{{ month[lang()][d.month] }}</dd>
              <dt>{{ tx().paksha }}</dt><dd>{{ paksha[lang()][d.paksha] }}</dd>
            </dl>
          </section>
          <p class="note">{{ tx().note }}</p>
        </div>
      }
    </ion-content>
  `,
  styles: [
    `
      .wrap { max-width: 720px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }
      .day-nav { display: flex; align-items: center; gap: 8px; }
      .day-mid { flex: 1; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 16px; }
      .nav-btn { width: 40px; height: 40px; border-radius: 50%; border: 1px solid var(--ad-line); background: var(--ad-card, var(--ion-card-background)); color: var(--ion-color-primary);
        font-size: 20px; display: flex; align-items: center; justify-content: center; cursor: pointer; }
      .cal-link { align-self: center; display: inline-flex; align-items: center; gap: 5px; font-size: 14px; font-weight: 700; color: var(--ion-color-primary); text-decoration: none; }
      .place { display: flex; justify-content: center; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 14px; }
      .pl-name { display: inline-flex; align-items: center; gap: 4px; color: var(--ion-color-medium); }
      .link { border: 0; background: none; padding: 0; color: var(--ion-color-primary); font: inherit; font-size: 13.5px; font-weight: 600; text-decoration: underline; cursor: pointer; }
      .pick { display: flex; flex-direction: column; gap: 8px; padding: 12px; border-radius: 14px; background: var(--ad-card, var(--ion-card-background)); border: 1px solid var(--ad-line); }
      .pick-row { display: flex; align-items: center; gap: 8px; }
      .pick-row input { flex: 1; padding: 9px 11px; border-radius: 10px; border: 1px solid var(--ion-color-step-200, #ccc); font: inherit; font-size: 15px;
        color: var(--ion-text-color); background: var(--ion-background-color); }
      .results { list-style: none; margin: 0; padding: 0; max-height: 240px; overflow: auto; }
      .results button { width: 100%; text-align: left; border: 0; background: none; padding: 8px 6px; border-radius: 8px; font: inherit; color: var(--ion-text-color);
        display: flex; flex-direction: column; cursor: pointer; }
      .results button:hover { background: rgba(var(--ion-color-primary-rgb), 0.08); }
      .results small { color: var(--ion-color-medium); font-size: 12px; }
      .here { align-self: flex-start; display: inline-flex; align-items: center; gap: 4px; }
      .card { padding: 14px 16px; border-radius: 18px; background: var(--ad-card, var(--ion-card-background)); border: 1px solid var(--ad-line); }
      .card h3 { margin: 0 0 8px; font-size: 15px; color: var(--ion-color-primary); }
      .card h3:not(:first-child) { margin-top: 12px; }
      dl { display: grid; grid-template-columns: minmax(110px, auto) 1fr; gap: 7px 14px; margin: 0; font-size: 14.5px; }
      dt { color: var(--ion-color-medium); }
      dd { margin: 0; font-weight: 600; display: flex; flex-direction: column; gap: 3px; }
      dd small { font-weight: 400; color: var(--ion-color-medium); }
      dd.bad { color: var(--ion-color-danger); }
      dd.good { color: var(--ion-color-success, #2dd36f); }
      .note { margin: 0; text-align: center; font-size: 12px; color: var(--ion-color-medium); }
    `,
  ],
})
export class PanchangPage implements OnInit {
  readonly places = inject(PanchangPlaceService);
  private route = inject(ActivatedRoute);
  private i18n = inject(I18nService);
  readonly t = this.i18n.t;
  readonly lang = this.i18n.lang;
  readonly tx = computed(() => PANCHANG_TEXT[this.lang()]);
  readonly vara = VARA_NAMES;
  readonly rasi = RASI_NAMES;
  readonly samvatsara = SAMVATSARA_NAMES;
  readonly ayana = AYANA_NAMES;
  readonly ritu = RITU_NAMES;
  readonly month = LUNAR_MONTH_NAMES;
  readonly paksha = PAKSHA_NAMES;

  readonly day = signal(this.today());
  readonly p = computed<Panchang | null>(() => {
    const pl = this.places.place();
    return pl ? panchang(this.day(), pl.lat, pl.lon) : null;
  });
  readonly isToday = computed(() => this.day().getTime() === this.today().getTime());


  constructor() {
    addIcons({ calendarOutline, chevronBack, chevronForward });
  }

  ngOnInit(): void {
    this.places.start();
    // From the calendar: /panchang?date=2026-12-25
    this.route.queryParamMap.subscribe((qp) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(qp.get('date') ?? '');
      if (m) this.day.set(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    });
  }

  today(): Date {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  }

  move(days: number): void {
    const d = this.day();
    this.day.set(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days));
  }

  dateText(d: Date): string {
    return dateText(d, this.lang());
  }

  time(d: Date | null): string {
    return timeText(d, this.lang());
  }

  span(s: Span | null): string {
    return s ? `${this.time(s.start)} - ${this.time(s.end)}` : '-';
  }

  name(kind: 't' | 'n' | 'y' | 'k', l: Limb): string {
    const lang = this.lang();
    if (kind === 't') return tithiText(l.index, lang);
    if (kind === 'n') return NAKSHATRA_NAMES[lang][l.index];
    if (kind === 'y') return YOGA_NAMES[lang][l.index];
    return KARANA_NAMES[lang][karanaName(l.index)];
  }

  /** "till 11:14 pm (next day)" / "11:14 pm వరకు". */
  until(l: Limb, d: Panchang): string {
    if (!l.end) return '';
    const time = this.time(l.end) + (isLaterDay(l.end, d.date) ? ' (' + this.tx().next_day + ')' : '');
    return this.lang() === 'en' ? `${this.tx().till} ${time}` : `${time} ${this.tx().till}`;
  }

}
