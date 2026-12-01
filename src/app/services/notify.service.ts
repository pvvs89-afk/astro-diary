import { Injectable, effect, inject, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { ToastController } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { close } from 'ionicons/icons';
import { RecordModel } from 'pocketbase';
import { I18nService } from '../i18n/i18n.service';
import { NOTIFY_TEXT } from '../notify/notify-text';
import { NOTIFY_KIND_NAMES, notifyKind } from '../notify/notify-kinds';
import { PbService } from './pb.service';

/**
 * In-app notifications from Astro Diary (sent by the super admin): unread count for
 * the menu, the list, read / unread, and a small banner when one arrives while the app is
 * open. Ones sent "as a pop-up" wait in `popups` and show in the middle of the screen
 * (notify-popup.component) until the customer closes them - also unread ones from when
 * the app was closed. Optional picture `image` and video file `video` ("notifications/<id>/<file>"), and a
 * YouTube video id `youtube`.
 * Also keeps the customer's app language on their account ("by language").
 */
@Injectable({ providedIn: 'root' })
export class NotifyService {
  private pbs = inject(PbService);
  private pb = this.pbs.pb;
  private i18n = inject(I18nService);
  private toasts = inject(ToastController);
  private router = inject(Router);
  private sanitizer = inject(DomSanitizer);
  private ytCache = new Map<string, SafeResourceUrl>();

  readonly unread = signal(0);
  /** Pop-up notifications not closed yet, oldest first. */
  readonly popups = signal<RecordModel[]>([]);
  /** Tooltips for the Home screen not closed yet, newest first. */
  readonly homeTips = signal<RecordModel[]>([]);
  private started = false;

  constructor() {
    addIcons({ close });
    // Logged out: nothing pops up for the next person.
    this.pb.authStore.onChange((token) => {
      if (!token) {
        this.popups.set([]);
        this.homeTips.set([]);
        this.started = false;
      }
    });
    // Save the app language on the account whenever it changes.
    effect(() => {
      const lang = this.i18n.lang();
      void this.saveLanguage(lang);
    });
  }

  /** After login: unread count, live updates, language. Safe to call more than once. */
  start(): void {
    if (this.started || !this.pbs.isLoggedIn) return;
    this.started = true;
    void this.refreshUnread();
    void this.loadPopups();
    void this.loadHomeTips();
    void this.saveLanguage(this.i18n.lang());
    void this.pb
      .collection('inbox')
      .subscribe('*', (e: { action: string; record: RecordModel }) => {
        void this.refreshUnread();
        if (e.action === 'update') {
          // Edited by the super admin (or read): an open pop-up shows the new text / media,
          // or goes away once read or no longer a pop-up.
          const r = e.record;
          const show = !!r['popup'] && !r['read'];
          this.popups.update((l) =>
            !show ? l.filter((x) => x.id !== r.id) : l.some((x) => x.id === r.id) ? l.map((x) => (x.id === r.id ? r : x)) : [...l, r],
          );
          const tip = !!r['home'] && !r['read'];
          this.homeTips.update((l) =>
            !tip ? l.filter((x) => x.id !== r.id) : l.some((x) => x.id === r.id) ? l.map((x) => (x.id === r.id ? r : x)) : [r, ...l],
          );
          return;
        }
        if (e.action !== 'create') return;
        if (e.record['popup']) this.queuePopup(e.record);
        else if (e.record['home']) this.homeTips.update((l) => [e.record, ...l.filter((x) => x.id !== e.record.id)]);
        else void this.popup(e.record);
      })
      .catch(() => (this.started = false));
  }

  async refreshUnread(): Promise<void> {
    if (!this.pbs.isLoggedIn) return;
    try {
      const r = await this.pb.collection('inbox').getList(1, 1, { filter: 'read = false', fields: 'id', requestKey: null });
      this.unread.set(r.totalItems);
    } catch {
      /* keep the last count */
    }
  }

  /** Unread pop-ups (sent while the app was closed): shown once the customer opens the app. */
  private async loadPopups(): Promise<void> {
    try {
      const items = await this.pb.collection('inbox').getFullList({ filter: 'popup = true && read = false', sort: 'created', requestKey: null });
      for (const n of items) this.queuePopup(n);
    } catch {
      /* shown next time */
    }
  }

  /** Unread Home-screen tooltips (also ones sent while the app was closed). */
  private async loadHomeTips(): Promise<void> {
    try {
      this.homeTips.set(await this.pb.collection('inbox').getFullList({ filter: 'home = true && read = false', sort: '-created', requestKey: null }));
    } catch {
      /* shown next time */
    }
  }

  /** Closes a Home-screen tooltip; it counts as read. */
  async closeHomeTip(n: RecordModel): Promise<void> {
    this.homeTips.update((l) => l.filter((x) => x.id !== n.id));
    try {
      await this.markRead(n.id);
    } catch {
      /* stays unread in the list */
    }
  }

  private queuePopup(n: RecordModel): void {
    this.popups.update((l) => (l.some((x) => x.id === n.id) ? l : [...l, n]));
  }

  /** Closes a pop-up; it counts as read so it does not pop up again. */
  async closePopup(n: RecordModel): Promise<void> {
    this.popups.update((l) => l.filter((x) => x.id !== n.id));
    try {
      await this.markRead(n.id);
    } catch {
      /* stays unread in the list */
    }
  }

  /** Picture of a notification (if any), sized for phones. */
  imageUrl(n: RecordModel): string {
    const path = String(n['image'] ?? '');
    return path ? this.pb.buildURL('/api/files/' + path) + '?thumb=800x0' : '';
  }

  /** Video file of a notification (if any). */
  videoUrl(n: RecordModel): string {
    const path = String(n['video'] ?? '');
    return path ? this.pb.buildURL('/api/files/' + path) : '';
  }

  /**
   * YouTube player address for a notification's video id (only an 11-character id is
   * accepted; privacy-enhanced youtube-nocookie.com). Cached so the player is not reloaded.
   */
  youtubeUrl(n: RecordModel): SafeResourceUrl | null {
    const id = String(n['youtube'] ?? '');
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
    let u = this.ytCache.get(id);
    if (!u) {
      u = this.sanitizer.bypassSecurityTrustResourceUrl('https://www.youtube-nocookie.com/embed/' + id + '?rel=0&playsinline=1');
      this.ytCache.set(id, u);
    }
    return u;
  }

  list(): Promise<RecordModel[]> {
    return this.pb.collection('inbox').getFullList({ sort: '-created', requestKey: null });
  }

  async markRead(id: string): Promise<void> {
    await this.pb.collection('inbox').update(id, { read: true });
    await this.refreshUnread();
  }

  async markAllRead(items: RecordModel[]): Promise<void> {
    await Promise.all(items.filter((n) => !n['read']).map((n) => this.pb.collection('inbox').update(n.id, { read: true })));
    await this.refreshUnread();
  }

  /** Opens the screen the notification points to (if any). */
  open(n: RecordModel): void {
    const link = String(n['link'] ?? '');
    if (link.startsWith('/')) void this.router.navigateByUrl(link);
  }

  private async popup(n: RecordModel): Promise<void> {
    const tx = NOTIFY_TEXT[this.i18n.lang()];
    const k = notifyKind(n['kind']);
    const toast = await this.toasts.create({
      // Coloured by type (styles in theme/variables.scss: .nk-toast.nk-<type>)
      cssClass: ['nk-toast', 'nk-' + k.id],
      // Small tooltip at the top right: type · title, one or two lines of the message,
      // "Open" and an X to close it (it also goes away by itself).
      header: NOTIFY_KIND_NAMES[this.i18n.lang()][k.id] + ' · ' + String(n['title'] || tx.n_new),
      message: String(n['body'] ?? '').slice(0, 100),
      duration: k.id === 'alert' ? 12000 : 8000,
      position: 'top',
      icon: k.icon,
      swipeGesture: 'vertical',
      buttons: [
        { text: tx.n_open, handler: () => void this.router.navigateByUrl('/notifications') },
        { icon: 'close', role: 'cancel', htmlAttributes: { 'aria-label': tx.n_close } },
      ],
    });
    await toast.present();
  }

  private async saveLanguage(lang: string): Promise<void> {
    const u = this.pbs.user;
    if (!u || u['language'] === lang) return;
    try {
      await this.pb.collection('users').update(u.id, { language: lang });
    } catch {
      /* tried again next time */
    }
  }
}
