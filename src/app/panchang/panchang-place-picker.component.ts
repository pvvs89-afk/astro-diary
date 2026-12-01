import { Component, computed, inject, signal } from '@angular/core';
import { IonIcon, IonSpinner } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { locateOutline, locationOutline, searchOutline } from 'ionicons/icons';
import { I18nService } from '../i18n/i18n.service';
import { PbService, Place } from '../services/pb.service';
import { PanchangPlaceService } from './panchang-place.service';
import { PANCHANG_TEXT } from './panchang-text';

/** "📍 Place · Change place" line with a town / city search and "Use my location". */
@Component({
  selector: 'app-panchang-place-picker',
  standalone: true,
  imports: [IonIcon, IonSpinner],
  template: `
    <div class="place">
      <span class="pl-name"><ion-icon name="location-outline" aria-hidden="true"></ion-icon>
        {{ places.place()?.fallback ? tx().default_place : places.place()?.name || tx().finding }}</span>
      <button type="button" class="link" (click)="open.set(!open())">{{ tx().change_place }}</button>
    </div>
    @if (open()) {
      <div class="pick">
        <div class="pick-row">
          <ion-icon name="search-outline" aria-hidden="true"></ion-icon>
          <input type="search" [placeholder]="tx().search_place" [value]="query()" (input)="search($any($event.target).value)" [attr.aria-label]="tx().search_place" />
          @if (searching()) { <ion-spinner name="dots" aria-hidden="true"></ion-spinner> }
        </div>
        @if (results().length) {
          <ul class="results">
            @for (r of results(); track $index) {
              <li><button type="button" (click)="pick(r)">{{ r.title || r.name.split(',')[0] }} <small>{{ r.name }}</small></button></li>
            }
          </ul>
        }
        <button type="button" class="link here" (click)="useHere()"><ion-icon name="locate-outline" aria-hidden="true"></ion-icon> {{ tx().use_here }}</button>
      </div>
    }
  `,
  styles: [
    `
      :host { display: flex; flex-direction: column; gap: 8px; }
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
    `,
  ],
})
export class PanchangPlacePickerComponent {
  readonly places = inject(PanchangPlaceService);
  private pbs = inject(PbService);
  private i18n = inject(I18nService);
  readonly tx = computed(() => PANCHANG_TEXT[this.i18n.lang()]);
  readonly open = signal(false);
  readonly query = signal('');
  readonly results = signal<Place[]>([]);
  readonly searching = signal(false);
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    addIcons({ locateOutline, locationOutline, searchOutline });
  }

  search(q: string): void {
    this.query.set(q);
    if (this.timer) clearTimeout(this.timer);
    if (q.trim().length < 3) {
      this.results.set([]);
      return;
    }
    this.timer = setTimeout(async () => {
      this.searching.set(true);
      try {
        this.results.set(await this.pbs.searchPlaces(q.trim()));
      } catch {
        this.results.set([]);
      } finally {
        this.searching.set(false);
      }
    }, 350);
  }

  pick(r: Place): void {
    this.places.choose({ name: r.title || r.name.split(',')[0], lat: r.lat, lon: r.lon });
    this.open.set(false);
    this.query.set('');
    this.results.set([]);
  }

  async useHere(): Promise<void> {
    this.open.set(false);
    await this.places.useHere();
  }
}
