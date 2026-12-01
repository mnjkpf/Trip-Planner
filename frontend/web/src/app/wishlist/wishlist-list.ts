import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { Icon } from '../core/icon';
import { TranslatePipe } from '@ngx-translate/core';
import { OwnPlacePreview } from '../core/models';
import { PlaceService } from '../core/place.service';
import { WishlistService } from '../core/wishlist.service';

@Component({
  selector: 'app-wishlist-list',
  imports: [Icon, RouterLink, DatePipe, FormsModule, TranslatePipe],
  template: `
    <div class="page">
      <div class="page-head">
        <div class="grow"><div class="kicker">{{ 'wishlist.kicker' | translate }}</div><h1>{{ 'wishlist.title' | translate }}</h1></div>
        <a class="btn btn-secondary" routerLink="/places"><app-icon name="search" [size]="16" />{{ 'wishlist.find_places' | translate }}</a>
      </div>

      <div class="wl-block">
      <div class="card own-section">
        <div class="own-head">
          <div class="kicker">{{ 'own.kicker' | translate }}</div>
          <h3>{{ 'own.title' | translate }}</h3>
          <p class="hint">
            {{ 'own.hint_prefix' | translate }} <span class="mono">https://maps.app.goo.gl/XYZ</span>) {{ 'own.hint_suffix' | translate }}
          </p>
        </div>
        <div class="own-row">
          <input
            class="own-url"
            type="url"
            [placeholder]="'own.url_placeholder' | translate"
            [(ngModel)]="url"
            name="url"
            (keydown.enter)="resolve()"
          />
          <button class="btn btn-secondary btn-sm" (click)="resolve()" [disabled]="loading() || !url.trim()">
            {{ loading() ? ('own.resolving' | translate) : ('own.preview' | translate) }}
          </button>
        </div>
        @if (error()) { <div class="own-err">{{ error()! | translate }}</div> }
        @if (preview(); as p) {
          <div class="own-preview">
            <div class="own-pv-main">
              <div class="own-pv-name">{{ p.name }}</div>
              <div class="own-pv-coords mono">{{ p.lat.toFixed(5) }}, {{ p.lon.toFixed(5) }}</div>
            </div>
            <div class="own-pv-actions">
              <input class="own-note" [placeholder]="'own.note_placeholder' | translate" [(ngModel)]="note" name="note" />
              <button class="btn btn-primary btn-sm" (click)="add()" [disabled]="adding()">
                {{ adding() ? ('own.adding' | translate) : ('own.add_btn' | translate) }}
              </button>
              <button class="btn btn-ghost btn-sm" (click)="reset()">{{ 'own.cancel' | translate }}</button>
            </div>
          </div>
        }
      </div>
      </div>

      <div class="wl-body">
        @if (wishlist.loading()) {
          <p class="muted">{{ 'common.loading' | translate }}</p>
        } @else if (wishlist.items().length === 0) {
          <div class="empty card wl-empty">{{ 'wishlist.empty' | translate }}</div>
        } @else {
          @for (w of wishlist.items(); track w.placeId) {
            <div class="wl-row">
              <span class="wl-ic"><app-icon name="heart" [size]="19" [stroke]="1.6" /></span>
              <div class="wl-main" [routerLink]="['/places', w.placeId]">
                <span class="wl-name">{{ w.placeName }}</span>
                @if (w.placeId.startsWith('custom:')) { <span class="own-chip">{{ 'own.chip' | translate }}</span> }
                @if (w.note) { <div class="wl-note muted">{{ w.note }}</div> }
                <div class="wl-meta mono">{{ 'wishlist.added_on' | translate }} {{ w.createdAt | date: 'd MMM y' }}</div>
              </div>
              <button class="btn btn-secondary btn-sm wl-remove" (click)="remove(w.placeId)"><app-icon name="trash" [size]="15" />{{ 'wishlist.remove' | translate }}</button>
            </div>
          }
        }
      </div>
    </div>
  `,
  styles: [`
    .wl-block { padding: 22px var(--pad-x) 0; }
    .own-section { padding: 20px 22px; }
    .own-head h3 { font-size: 17px; margin: 6px 0 6px; }
    .own-head .hint { font-size: 12.5px; color: var(--text-2); margin: 0 0 14px; max-width: 680px; line-height: 1.55; }
    .own-head .mono { background: var(--input); border-radius: 6px; padding: 1px 6px; font-size: 11px; }
    .own-row { display: flex; gap: 10px; max-width: 760px; flex-wrap: wrap; }
    .own-url { flex: 1 1 280px; }
    .own-row .btn { height: 40px; }
    .own-err { margin-top: 10px; color: var(--coral); font-size: 13px; font-weight: 600; max-width: 760px; }
    .own-preview {
      margin-top: 14px; display: flex; gap: 20px; align-items: center; flex-wrap: wrap;
      padding: 14px 16px; border-radius: 14px; border: 1px solid var(--line-2); background: var(--purple-wash);
      max-width: 760px;
    }
    .own-pv-main { flex: 1; min-width: 180px; }
    .own-pv-name { font: 700 15px/1.3 var(--font-display); color: var(--text); }
    .own-pv-coords { font-size: 11px; color: var(--text-3); margin-top: 4px; }
    .own-pv-actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .own-note { min-height: 36px; width: 220px; font-size: 13px; }

    .wl-body { display: flex; flex-direction: column; gap: 10px; padding: 16px var(--pad-x) 36px; }
    .wl-empty { padding: 28px; }
    .wl-row {
      display: flex; flex-wrap: wrap; gap: 16px; align-items: center; padding: 16px 18px;
      border-radius: var(--r-card); background: var(--card); border: 1px solid var(--line); transition: border-color .15s;
    }
    .wl-row:hover { border-color: var(--line-2); }
    .wl-ic {
      width: 46px; height: 46px; flex: none; display: inline-flex; align-items: center; justify-content: center;
      border-radius: 13px; background: var(--teal-wash); color: var(--teal-hi);
    }
    .wl-main { flex: 1 1 240px; min-width: 0; cursor: pointer; }
    .wl-main:hover .wl-name { color: var(--purple-hi-2); }
    .wl-name { font: 700 16px/1.3 var(--font-display); color: var(--text); transition: color .15s; }
    .own-chip { display: inline-block; margin-left: 8px; background: var(--purple-wash); color: var(--purple-hi);
      font: 600 10.5px/1 var(--font); letter-spacing: 0.04em; text-transform: uppercase; padding: 4px 8px; border-radius: 999px;
      vertical-align: middle; }
    .wl-note { font-size: 12.5px; margin-top: 4px; }
    .wl-meta { font-size: 11px; color: var(--text-3); margin-top: 4px; }
    .wl-remove:hover { color: var(--coral) !important; border-color: var(--coral) !important; }
  `],
})
export class WishlistList {
  protected wishlist = inject(WishlistService);
  private places = inject(PlaceService);

  url = '';
  note = '';
  preview = signal<OwnPlacePreview | null>(null);
  loading = signal(false);
  adding = signal(false);
  error = signal<string | null>(null);

  constructor() {
    this.wishlist.load(true);
  }

  resolve(): void {
    const trimmed = this.url.trim();
    if (!trimmed) return;
    this.loading.set(true); this.error.set(null); this.preview.set(null);
    this.places.resolveLink(trimmed).subscribe({
      next: (p) => { this.preview.set(p); this.loading.set(false); },
      error: (e) => {
        this.loading.set(false);
        // У error() кладемо КЛЮЧ — шаблон проганяє його через | translate.
        // Текст від бекенда не показуємо: він одномовний. 400 — посилання
        // не розпізнали, решта — щось зламалось на нашому боці.
        this.error.set(e?.status === 400 ? 'own.error' : 'own.add_error');
      },
    });
  }

  add(): void {
    const p = this.preview(); if (!p) return;
    this.adding.set(true); this.error.set(null);
    // Унікальний placeId для власних місць — нічого не ламає, бо trip-service
    // приймає placeId як string і не намагається його знайти у place-service.
    const placeId = 'custom:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    this.wishlist.add({
      placeId,
      placeName: p.name,
      placeLat: p.lat,
      placeLon: p.lon,
      note: this.note.trim() || undefined,
    }).subscribe({
      next: () => { this.reset(); this.adding.set(false); },
      error: () => {
        this.adding.set(false);
        this.error.set('own.add_error');
      },
    });
  }

  reset(): void {
    this.url = ''; this.note = '';
    this.preview.set(null);
    this.error.set(null);
  }

  remove(placeId: string): void {
    this.wishlist.remove(placeId).subscribe();
  }
}
