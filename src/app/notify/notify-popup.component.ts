import { Component, HostListener, computed, inject } from '@angular/core';
import { IonButton, IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { alarm, alertCircle, checkmarkCircle, close, informationCircle, pricetag, sparkles, warning } from 'ionicons/icons';
import { RecordModel } from 'pocketbase';
import { I18nService } from '../i18n/i18n.service';
import { NotifyService } from '../services/notify.service';
import { NOTIFY_KIND_NAMES, notifyKind } from './notify-kinds';
import { NOTIFY_TEXT } from './notify-text';

/**
 * Pop-up notification (the super admin ticked "Show as a pop-up"): a card in the middle
 * of the screen, coloured by its type, closed with ✕ / Close / tapping outside / Esc.
 * Closing marks it read, so it does not pop up again. Several wait in line, oldest first.
 * Shows the notification's picture, video file and / or YouTube video under the coloured band.
 */
@Component({
  selector: 'app-notify-popup',
  imports: [IonButton, IonIcon],
  template: `
    @if (current(); as n) {
      <div class="np-backdrop" (click)="close(n)" aria-hidden="true"></div>
      <div class="np" [class]="'np k-' + kind(n).id" [style.--k]="kind(n).color" role="dialog" aria-modal="true" aria-labelledby="np-title">
        <div class="np-band">
          <span class="np-ic" aria-hidden="true"><ion-icon [name]="kind(n).icon"></ion-icon></span>
          <span class="np-kind">{{ kindName(n) }}</span>
          <button type="button" class="np-x" (click)="close(n)" [attr.aria-label]="tx().n_close"><ion-icon name="close" aria-hidden="true"></ion-icon></button>
        </div>
        @if (n['image']) { <img class="np-img" [src]="img(n)" alt="" /> }
        @if (n['video']) { <video class="np-vid" [src]="vid(n)" controls playsinline preload="metadata"></video> }
        @if (yt(n); as y) {
          <div class="np-yt"><iframe [src]="y" title="YouTube video" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe></div>
        }
        <div class="np-body">
          <h2 id="np-title" class="no-gloss">{{ n['title'] || tx().n_new }}</h2>
          @if (n['body']) { <p>{{ n['body'] }}</p> }
          <div class="np-actions">
            @if (hasLink(n)) { <ion-button (click)="open(n)">{{ tx().n_open }}</ion-button> }
            <ion-button [fill]="hasLink(n) ? 'outline' : 'solid'" (click)="close(n)">{{ tx().n_close }}</ion-button>
          </div>
          @if (waiting() > 0) { <small class="np-more">+{{ waiting() }}</small> }
        </div>
      </div>
    }
  `,
  styles: [
    `
      .np-backdrop { position: fixed; inset: 0; z-index: 30000; background: rgba(10, 10, 20, 0.45); backdrop-filter: blur(2px); animation: np-fade 0.2s ease-out; }
      .np { --k: #2563EB; position: fixed; z-index: 30001; left: 50%; top: 50%; transform: translate(-50%, -50%);
        width: min(92vw, 380px); max-height: 80vh; overflow: auto; border-radius: 22px;
        background: var(--ion-card-background, #fff); color: var(--ion-text-color);
        box-shadow: 0 18px 50px rgba(0, 0, 0, 0.3), 0 0 0 1px color-mix(in srgb, var(--k) 25%, transparent);
        animation: np-pop 0.28s cubic-bezier(0.2, 1.2, 0.4, 1); }
      .np-band { display: flex; align-items: center; gap: 10px; padding: 14px 12px 14px 16px; color: #fff;
        background: radial-gradient(120% 140% at 0% 0%, rgba(255, 255, 255, 0.35), rgba(255, 255, 255, 0) 55%),
          linear-gradient(135deg, color-mix(in srgb, var(--k) 80%, #fff), var(--k) 55%, color-mix(in srgb, var(--k) 75%, #000)); }
      .k-festival .np-band { background: radial-gradient(90% 130% at 100% 0%, rgba(253, 224, 71, 0.55), transparent 60%),
          linear-gradient(135deg, color-mix(in srgb, var(--k) 80%, #fff), var(--k) 55%, color-mix(in srgb, var(--k) 75%, #000)); }
      .np-ic { width: 36px; height: 36px; border-radius: 11px; display: flex; align-items: center; justify-content: center; font-size: 21px;
        background: rgba(255, 255, 255, 0.22); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.5); }
      .np-kind { flex: 1; font-size: 12px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; }
      .np-x { width: 34px; height: 34px; border-radius: 50%; border: 0; cursor: pointer; display: flex; align-items: center; justify-content: center;
        font-size: 20px; color: #fff; background: rgba(0, 0, 0, 0.18); }
      .np-x:hover { background: rgba(0, 0, 0, 0.3); }
      .np-img { display: block; width: 100%; max-height: 260px; object-fit: cover; background: var(--ion-color-step-100, #eee); }
      .np-vid { display: block; width: 100%; max-height: 300px; background: #000; }
      .np-yt { position: relative; width: 100%; aspect-ratio: 16 / 9; background: #000; }
      .np-yt iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
      .np-body { padding: 16px 18px 18px; position: relative; }
      .np-body h2 { margin: 0 0 8px; font-size: 19px; line-height: 1.3; font-family: var(--ad-body-font); font-weight: 700; color: var(--ion-text-color); }
      .np-body p { margin: 0 0 14px; font-size: 15px; line-height: 1.5; white-space: pre-wrap; word-break: break-word; color: var(--ion-text-color); }
      .np-actions { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
      .np-actions ion-button { --border-radius: 12px; margin: 0; }
      .np-more { position: absolute; left: 18px; bottom: 22px; font-size: 12px; color: var(--ion-color-medium); }
      @keyframes np-fade { from { opacity: 0; } }
      @keyframes np-pop { from { opacity: 0; transform: translate(-50%, -46%) scale(0.92); } }
    `,
  ],
})
export class NotifyPopupComponent {
  private notify = inject(NotifyService);
  private i18n = inject(I18nService);
  readonly tx = computed(() => NOTIFY_TEXT[this.i18n.lang()]);
  readonly current = computed(() => this.notify.popups()[0] ?? null);
  readonly waiting = computed(() => Math.max(0, this.notify.popups().length - 1));

  constructor() {
    addIcons({ alarm, alertCircle, checkmarkCircle, close, informationCircle, pricetag, sparkles, warning });
  }

  kind(n: RecordModel) {
    return notifyKind(n['kind']);
  }

  kindName(n: RecordModel): string {
    return NOTIFY_KIND_NAMES[this.i18n.lang()][this.kind(n).id];
  }

  img(n: RecordModel): string {
    return this.notify.imageUrl(n);
  }

  vid(n: RecordModel): string {
    return this.notify.videoUrl(n);
  }

  yt(n: RecordModel) {
    return this.notify.youtubeUrl(n);
  }

  hasLink(n: RecordModel): boolean {
    return String(n['link'] ?? '').startsWith('/');
  }

  close(n: RecordModel): void {
    void this.notify.closePopup(n);
  }

  open(n: RecordModel): void {
    void this.notify.closePopup(n);
    this.notify.open(n);
  }

  @HostListener('document:keydown.escape')
  onEsc(): void {
    const n = this.current();
    if (n) this.close(n);
  }
}
