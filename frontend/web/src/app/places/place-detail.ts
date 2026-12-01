import { Component, ElementRef, OnDestroy, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { Icon } from '../core/icon';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { createMap, dotMarker, loadMaps } from '../core/map';
import { AuthService } from '../core/auth.service';
import { PlaceService } from '../core/place.service';
import { WishlistService } from '../core/wishlist.service';
import { Place } from '../core/models';

@Component({
  selector: 'app-place-detail',
  imports: [Icon, RouterLink, DecimalPipe, TranslatePipe],
  template: `
    <div class="page">
      <div class="pd-head">
        <a class="back" routerLink="/places"><app-icon name="chevron-left" [size]="15" [stroke]="1.8" />{{ 'places.back_to_search' | translate }}</a>
        @if (place(); as p) {
          <div class="pd-head-row">
            <div class="grow">
              <span class="tag tag-accent">{{ label(p.category) }}</span>
              <h1 class="pd-title">{{ p.name }}</h1>
            </div>
            <div class="pd-actions">
              @if (wishlist.savedIds().has(p.id)) {
                <button class="btn btn-sm saved-btn" (click)="toggleSave(p)">{{ 'places.in_wishlist' | translate }}</button>
              } @else {
                <button class="btn btn-secondary btn-sm" (click)="toggleSave(p)">{{ 'places.save' | translate }}</button>
              }
            </div>
          </div>
        }
      </div>

      @if (place(); as p) {
        <div class="pd-body">
          <div class="pd-left card">
            @if (p.imageUrl) { <img class="pd-hero" [src]="p.imageUrl" [alt]="p.name" /> }
            @if (p.description) { <p class="pd-lead">{{ p.description }}</p> }
            <table class="table pd-facts">
              <tbody>
                @if (p.address) { <tr><th>{{ 'places.address' | translate }}</th><td>{{ p.address }}</td></tr> }
                @if (p.city) { <tr><th>{{ 'places.city' | translate }}</th><td>{{ p.city }}@if (p.countryCode) { , {{ p.countryCode }} }</td></tr> }
                <tr><th>{{ 'places.coords' | translate }}</th><td class="mono">{{ p.lat | number: '1.4-4' }}, {{ p.lon | number: '1.4-4' }}</td></tr>
                @if (p.website) { <tr><th>{{ 'places.website' | translate }}</th><td><a [href]="p.website" target="_blank" rel="noopener">{{ p.website }} ↗</a></td></tr> }
              </tbody>
            </table>
            <div class="box pd-provider">
              <div class="box-title accent">{{ 'places.source' | translate }}</div>
              <div class="mono pd-pline">{{ 'places.source_line' | translate }}</div>
            </div>
          </div>
          <div class="pd-right"><div #mapEl class="map-fill-r"></div></div>
        </div>
      } @else if (error()) {
        <div class="section"><div class="empty">{{ 'places.not_found_full' | translate }}</div></div>
      } @else {
        <div class="section"><p class="muted">{{ 'common.loading' | translate }}</p></div>
      }
    </div>
  `,
  styles: [`
    .pd-head { padding: 24px var(--pad-x) 20px; border-bottom: 1px solid var(--line); }
    .pd-head-row { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-end; margin-top: 14px; }
    .pd-head-row .grow { flex: 1 1 280px; min-width: 0; }
    .pd-title { margin: 10px 0 0; font-size: clamp(24px, 3vw, 32px); }
    .pd-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .saved-btn { background: var(--teal-wash); border-color: var(--teal-line); color: var(--teal-hi); }
    .saved-btn:hover { border-color: var(--coral); color: var(--coral); background: var(--coral-wash); }
    .pd-body { display: flex; flex-wrap: wrap; gap: 16px; padding: 22px var(--pad-x) 32px; }
    .pd-left { flex: 1 1 380px; min-width: 280px; padding: 22px 24px; align-self: flex-start; }
    .pd-hero { width: 100%; max-height: 320px; object-fit: cover; margin-bottom: 18px; border-radius: 12px; }
    .pd-lead { font-size: 15.5px; line-height: 1.65; margin: 0 0 18px; max-width: 60ch; color: var(--text); }
    .pd-facts th { text-transform: none; letter-spacing: 0; font-size: 12.5px; font-weight: 500; color: var(--text-3); width: 34%; padding-left: 0; }
    .pd-facts td { padding-right: 0; }
    .pd-facts a { word-break: break-all; }
    .pd-provider { margin-top: 18px; background: var(--input); }
    .box-title.accent { color: var(--purple-hi); }
    .pd-pline { font-size: 11px; color: var(--text-3); margin-top: 6px; }
    .pd-right { flex: 1 1 320px; min-width: 260px; display: flex; min-height: 380px;
      border-radius: var(--r-card); border: 1px solid var(--line); overflow: hidden; background: var(--map-bg); }
    .map-fill-r { flex: 1; min-height: 380px; background: var(--map-bg); }
  `],
})
export class PlaceDetail implements OnDestroy {
  private route = inject(ActivatedRoute);
  private placesApi = inject(PlaceService);
  protected wishlist = inject(WishlistService);
  protected auth = inject(AuthService);
  private router = inject(Router);
  private mapEl = viewChild<ElementRef<HTMLDivElement>>('mapEl');
  private map: google.maps.Map | null = null;

  place = signal<Place | null>(null);
  error = signal(false);

  private i18n = inject(TranslateService);

  constructor() {
    this.wishlist.load();
    const id = this.route.snapshot.paramMap.get('id')!;
    this.placesApi.get(id).subscribe({
      next: (p) => {
        this.place.set(p);
        setTimeout(() => this.initMap(p), 0);
      },
      error: () => this.error.set(true),
    });
  }

  label(c: string): string { return this.i18n.instant('category.' + c) || c; }

  toggleSave(p: Place): void {
    // Гість не має вішлісту — відправляємо на логін замість 401.
    if (!this.auth.isLoggedIn()) {
      this.router.navigate(['/login']);
      return;
    }
    if (this.wishlist.savedIds().has(p.id)) {
      this.wishlist.remove(p.id).subscribe();
    } else {
      this.wishlist.add({ placeId: p.id, placeName: p.name, placeLat: p.lat, placeLon: p.lon }).subscribe();
    }
  }

  private async initMap(p: Place): Promise<void> {
    const el = this.mapEl()?.nativeElement;
    if (!el || this.map) return;
    try {
      await loadMaps();
    } catch {
      return;
    }
    this.map = createMap(el, { lat: p.lat, lng: p.lon }, 15);
    dotMarker(this.map, { lat: p.lat, lng: p.lon }, p.name);
  }

  ngOnDestroy(): void {
    /* google.maps сам прибирає ресурси, коли вузол зникає з DOM */
  }
}
