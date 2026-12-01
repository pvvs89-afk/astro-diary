import { Injectable, computed, inject, signal } from '@angular/core';
import { PbService } from '../services/pb.service';
import { Panchang, panchang } from './panchang-calc';

/** Place the Panchangam is worked out for. */
export interface PanchangPlace {
  name: string;
  lat: number;
  lon: number;
  /** Chosen by the customer (else: phone location / birth place / Hyderabad). */
  chosen?: boolean;
  /** Hyderabad fallback (no location available). */
  fallback?: boolean;
}

const KEY = 'astro.panchang.place';
const HYDERABAD: PanchangPlace = { name: 'Hyderabad', lat: 17.385, lon: 78.4867, fallback: true };

/**
 * Where the customer's Panchangam is for (it depends on the place: sunrise, Rahu Kalam ...):
 *  1. a place the customer chose on the Panchangam page (remembered on this phone),
 *  2. else the phone's current location,
 *  3. else their latest birth place,
 *  4. else Hyderabad.
 */
@Injectable({ providedIn: 'root' })
export class PanchangPlaceService {
  private pbs = inject(PbService);
  readonly place = signal<PanchangPlace | null>(readSaved());
  readonly finding = signal(false);
  private started = false;
  /** Today's Panchangam at the place (re-worked out when the place changes). */
  readonly today = computed<Panchang | null>(() => {
    const p = this.place();
    return p ? panchang(new Date(), p.lat, p.lon) : null;
  });

  /** Finds the place once (unless the customer chose one). */
  start(): void {
    if (this.started || this.place()?.chosen) return;
    this.started = true;
    void this.locate();
  }

  /** Back to the phone's own location. */
  async useHere(): Promise<void> {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* nothing saved */
    }
    this.place.set(null);
    await this.locate();
  }

  choose(p: PanchangPlace): void {
    const v = { name: p.name, lat: p.lat, lon: p.lon, chosen: true };
    this.place.set(v);
    try {
      localStorage.setItem(KEY, JSON.stringify(v));
    } catch {
      /* chosen for now only */
    }
  }

  private async locate(): Promise<void> {
    this.finding.set(true);
    try {
      const here = await this.pbs.currentPlace().catch(() => null);
      if (here) {
        this.place.set({ name: here.title || here.name.split(',')[0], lat: here.lat, lon: here.lon });
        return;
      }
      const b = await this.pbs.latestBirthDetails().catch(() => null);
      const lat = Number(b?.['latitude']);
      const lon = Number(b?.['longitude']);
      if (b && (lat || lon)) {
        this.place.set({ name: String(b['birth_place'] ?? '').split(',')[0] || 'Birth place', lat, lon });
        return;
      }
      this.place.set(HYDERABAD);
    } finally {
      this.finding.set(false);
    }
  }
}

function readSaved(): PanchangPlace | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return v && typeof v.lat === 'number' && typeof v.lon === 'number' ? v : null;
  } catch {
    return null;
  }
}
