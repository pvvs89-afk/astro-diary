import { Component, OnInit, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { chevronForward, locationOutline, moonOutline, sunnyOutline } from 'ionicons/icons';
import { NAKSHATRA_NAMES } from '../i18n/astro-names';
import { I18nService } from '../i18n/i18n.service';
import { Limb, Panchang } from './panchang-calc';
import { dateText, isLaterDay, timeText } from './panchang-format';
import { PanchangPlaceService } from './panchang-place.service';
import { LUNAR_MONTH_NAMES, PAKSHA_NAMES, PANCHANG_TEXT, rituText, samvatsaraText, tithiText } from './panchang-text';

/** Home screen card: today's tithi, nakshatra, Rahu Kalam, sunrise / sunset at the customer's place. */
@Component({
  selector: 'app-panchang-card',
  standalone: true,
  imports: [RouterLink, IonIcon],
  template: `
    <a class="pc" routerLink="/panchang" [attr.aria-label]="tx().full">
      <div class="pc-top">
        <span class="pc-head"><b class="ad-head pc-title">{{ tx().title }}</b>
          <span class="pc-date">{{ today() }}</span>
          @if (p(); as d) { <span class="pc-year">{{ yearLine(d) }}</span> }</span>
        <span class="pc-place"><ion-icon name="location-outline" aria-hidden="true"></ion-icon>
          {{ places.place()?.name || (places.finding() ? tx().finding : '…') }}</span>
      </div>
      @if (p(); as d) {
        <div class="pc-grid">
          <span class="pc-k">{{ tx().tithi }}</span><span class="pc-v">{{ limb('t', d.tithis[0]) }}</span>
          <span class="pc-k">{{ tx().nakshatra }}</span><span class="pc-v">{{ limb('n', d.nakshatras[0]) }}</span>
          <span class="pc-k">{{ tx().rahu }}</span><span class="pc-v bad">{{ time(d.rahu?.start ?? null) }} - {{ time(d.rahu?.end ?? null) }}</span>
        </div>
        <div class="pc-sun">
          <span><ion-icon name="sunny-outline" aria-hidden="true"></ion-icon> {{ tx().sunrise }} {{ time(d.sunrise) }}</span>
          <span><ion-icon name="moon-outline" aria-hidden="true"></ion-icon> {{ tx().sunset }} {{ time(d.sunset) }}</span>
        </div>
      } @else {
        <p class="pc-wait">{{ tx().finding }}</p>
      }
      <span class="pc-more">{{ tx().full }} <ion-icon name="chevron-forward" aria-hidden="true"></ion-icon></span>
    </a>
  `,
  styles: [
    `
      .pc { display: flex; flex-direction: column; gap: 10px; padding: 14px 16px; border-radius: 20px; text-decoration: none; color: var(--ion-text-color);
        background: var(--ad-card, var(--ion-card-background)); border: 1px solid var(--ad-line); }
      .pc-top { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; flex-wrap: wrap; }
      .pc-head { display: flex; flex-direction: column; gap: 2px; }
      .pc-title { font-size: 16px; color: var(--ion-color-primary); }
      .pc-date { font-size: 13px; font-weight: 600; color: var(--ion-text-color); }
      .pc-year { font-size: 12px; color: var(--ion-color-medium); }
      .pc-place { display: inline-flex; align-items: center; gap: 3px; font-size: 12px; color: var(--ion-color-medium); }
      .pc-grid { display: grid; grid-template-columns: auto 1fr; gap: 5px 12px; font-size: 14px; }
      .pc-k { color: var(--ion-color-medium); }
      .pc-v { font-weight: 600; }
      .pc-v.bad { color: var(--ion-color-danger); }
      .pc-sun { display: flex; gap: 16px; flex-wrap: wrap; font-size: 13px; color: var(--ion-color-medium); }
      .pc-sun ion-icon { vertical-align: -2px; color: #E0A100; }
      .pc-wait { margin: 0; font-size: 13px; color: var(--ion-color-medium); }
      .pc-more { align-self: flex-end; display: inline-flex; align-items: center; gap: 2px; font-size: 13px; font-weight: 700; color: var(--ion-color-primary); }
    `,
  ],
})
export class PanchangCardComponent implements OnInit {
  readonly places = inject(PanchangPlaceService);
  private i18n = inject(I18nService);
  readonly tx = computed(() => PANCHANG_TEXT[this.i18n.lang()]);
  readonly p = this.places.today;

  constructor() {
    addIcons({ chevronForward, locationOutline, moonOutline, sunnyOutline });
  }

  ngOnInit(): void {
    this.places.start();
  }

  /** "Tuesday, 1 December 2026" in the app language. */
  today(): string {
    return dateText(this.p()?.date ?? new Date(), this.i18n.lang());
  }

  /** "Parabhava Samvatsaram · Hemanta Ritu · Kartika · Krishna" (year, season, lunar month, paksha). */
  yearLine(d: Panchang): string {
    const lang = this.i18n.lang();
    const month = (d.adhika ? this.tx().adhika + ' ' : '') + LUNAR_MONTH_NAMES[lang][d.month];
    return `${samvatsaraText(d.samvatsara, lang)} · ${rituText(d.ritu, lang)} · ${month} · ${PAKSHA_NAMES[lang][d.paksha]}`;
  }

  time(d: Date | null): string {
    return timeText(d, this.i18n.lang());
  }

  limb(kind: 't' | 'n', l: Limb | undefined): string {
    if (!l) return '-';
    const lang = this.i18n.lang();
    const name = kind === 't' ? tithiText(l.index, lang) : NAKSHATRA_NAMES[lang][l.index];
    const day = this.p()?.date ?? new Date();
    const end = l.end ? `${this.tx().till} ${timeText(l.end, lang)}${isLaterDay(l.end, day) ? ' (' + this.tx().next_day + ')' : ''}` : '';
    return lang === 'en' || !end ? `${name} ${end}`.trim() : `${name} · ${timeText(l.end, lang)} ${this.tx().till}${isLaterDay(l.end, day) ? ' (' + this.tx().next_day + ')' : ''}`;
  }
}
