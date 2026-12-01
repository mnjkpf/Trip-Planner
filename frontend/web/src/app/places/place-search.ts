import { AfterViewInit, Component, ElementRef, OnDestroy, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Router } from '@angular/router';
import { createMap, dotMarker, fit, loadMaps } from '../core/map';
import { AuthService } from '../core/auth.service';
import { PlaceService } from '../core/place.service';
import { WishlistService } from '../core/wishlist.service';
import { Place } from '../core/models';
import { Icon } from '../core/icon';
import { PluralPipe } from '../core/plural.pipe';

@Component({
  selector: 'app-place-search',
  imports: [FormsModule, TranslatePipe, Icon, PluralPipe],
  template: `
    <div class="page places-page">
      <header class="page-head">
        <div class="grow">
          <div class="kicker">{{ 'places.kicker' | translate }}</div>
          <h1>{{ 'places.title' | translate }}</h1>
          <p class="page-sub">
            @if (loading()) { {{ 'places.searching' | translate }} }
            @else { {{ 'places.found_n' | plural: results().length : { r: searchedRadius() } }} }
          </p>
        </div>
        <form class="radius-form" (ngSubmit)="search()">
          <div class="field">
            <label class="field-cap" for="radius">{{ 'places.radius' | translate }}</label>
            <input id="radius" class="radius" type="number" [(ngModel)]="radius" name="radius" min="200" max="50000" step="200" />
          </div>
          <button class="btn btn-primary" type="submit" [disabled]="loading()">
            <app-icon name="search" [size]="17" [stroke]="2" />
            {{ loading() ? ('places.searching' | translate) : ('places.search_here' | translate) }}
          </button>
        </form>
      </header>

      <div class="cat-row">
        <button type="button" class="pill" [class.on]="category === ''" (click)="pickCat('')">{{ 'trips.filter_all' | translate }}</button>
        @for (c of categories; track c) {
          <button type="button" class="pill" [class.on]="category === c" (click)="pickCat(c)">{{ label(c) }}</button>
        }
      </div>

      <div class="split">
        <div class="split-map">
          <div #mapEl class="map-fill"></div>
          <div class="map-legend">
            <span><i class="lg-dot"></i>{{ 'places.legend_found' | translate }}</span>
            @if (auth.isLoggedIn()) { <span><i class="lg-dot teal"></i>{{ 'places.legend_saved' | translate }}</span> }
          </div>
        </div>
        <div class="split-list">
          @if (loading()) {
            <div class="list-pad muted">{{ 'common.loading' | translate }}</div>
          } @else if (results().length === 0) {
            <div class="list-pad">{{ 'places.not_found' | translate }}</div>
          } @else {
            @for (p of results(); track p.id) {
              @let saved = wishlist.savedIds().has(p.id);
              <div class="place-row" [class.saved]="saved">
                <div class="pr-main" (click)="open(p)" (keydown.enter)="open(p)" tabindex="0" role="link">
                  <div class="pr-head">
                    <span class="pr-name">{{ p.name }}</span>
                    <span class="tag" [class.tag-teal]="saved">{{ label(p.category) }}</span>
                  </div>
                  @if (p.description) { <div class="pr-desc">{{ p.description }}</div> }
                  <div class="pr-addr mono">
                    @if (p.address) { {{ p.address }} }
                    @if (distanceKm(p); as km) { @if (p.address) { · } {{ 'places.km' | translate: { n: km } }} }
                  </div>
                </div>
                <button
                  type="button"
                  class="heart"
                  [class.on]="saved"
                  [title]="(saved ? 'places.remove_tip' : 'places.save_tip') | translate"
                  [attr.aria-label]="(saved ? 'places.remove_tip' : 'places.save_tip') | translate"
                  [attr.aria-pressed]="saved"
                  (click)="toggleSave(p, $event)"
                ><app-icon name="heart" [size]="16" [stroke]="1.8" /></button>
              </div>
            }
          }
        </div>
      </div>
    </div>
  `,
  styles: [`
    .places-page { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    .radius-form { display: flex; align-items: flex-end; gap: 10px; }
    .radius { width: 140px; height: 42px; }
    .radius-form .btn { height: 42px; }
    .cat-row { display: flex; gap: 8px; flex-wrap: wrap; padding: 18px var(--pad-x); border-bottom: 1px solid var(--line); }

    .split { display: flex; flex-wrap: wrap; gap: 16px; flex: 1; min-height: 0; padding: 18px var(--pad-x) 32px; }
    .split-map {
      flex: 1 1 380px; min-width: 260px; position: relative; min-height: 560px;
      border-radius: var(--r-card); border: 1px solid var(--line); background: var(--map-bg); overflow: hidden;
    }
    .map-fill { position: absolute; inset: 0; }
    .split-list {
      flex: 1 1 420px; min-width: 260px; display: flex; flex-direction: column; align-self: flex-start;
      border-radius: var(--r-card); border: 1px solid var(--line); background: var(--card); overflow: hidden;
    }
    .list-pad { padding: 20px; color: var(--text-2); }

    .place-row { display: flex; gap: 14px; align-items: flex-start; padding: 16px 18px; border-bottom: 1px solid var(--row-line); }
    .place-row:last-child { border-bottom: 0; }
    .place-row:hover { background: var(--hover); }
    .pr-main { flex: 1; min-width: 0; cursor: pointer; }
    .pr-main:hover .pr-name { color: var(--purple-hi-2); }
    .pr-head { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .pr-name { font: 700 15px/1.3 var(--font-display); color: var(--text); transition: color .15s; }
    .pr-desc { font-size: 12.5px; color: var(--text-2); margin-top: 6px; line-height: 1.55; }
    .pr-addr { font-size: 11px; color: var(--text-3); margin-top: 6px; }
    .heart {
      width: 36px; height: 36px; flex: none; display: inline-flex; align-items: center; justify-content: center;
      border: 1px solid var(--line-2); border-radius: 10px; background: transparent; color: var(--text-2); cursor: pointer;
    }
    .heart:hover { color: var(--teal-hi); border-color: var(--teal-line); }
    .heart.on { color: var(--teal-hi); border-color: var(--teal-line); background: var(--teal-wash); }
    .heart.on ::ng-deep path { fill: currentColor; }

    @media (max-width: 760px) {
      .radius-form { width: 100%; }
      .radius-form .field { flex: 1; }
      .radius { width: 100%; }
      .cat-row { flex-wrap: nowrap; overflow-x: auto; }
      .split-map { min-height: 300px; flex-basis: 100%; }
    }
  `],
})
export class PlaceSearch implements AfterViewInit, OnDestroy {
  private places = inject(PlaceService);
  private router = inject(Router);
  protected wishlist = inject(WishlistService);
  protected auth = inject(AuthService);
  private mapEl = viewChild.required<ElementRef<HTMLDivElement>>('mapEl');
  private map: google.maps.Map | null = null;
  private markers: google.maps.marker.AdvancedMarkerElement[] = [];
  private radiusCircle: google.maps.Circle | null = null;
  /** Центр і радіус останнього пошуку — для відстаней у списку й підпису. */
  private center = signal<{ lat: number; lng: number } | null>(null);
  searchedRadius = signal(3000);
  private clickListener: google.maps.MapsEventListener | null = null;

  results = signal<Place[]>([]);
  loading = signal(false);
  category = '';
  radius = 3000;

  private i18n = inject(TranslateService);
  categories = ['HOTEL','RESTAURANT','CAFE','BAR','MUSEUM','ATTRACTION','PARK','BEACH','SHOP','OTHER'];

  constructor() {
    this.wishlist.load();
    // Збережене місце фарбується бірюзою — перемальовуємо піни, коли вішліст змінився.
    effect(() => {
      this.wishlist.savedIds();
      untracked(() => this.render(this.results(), false));
    });
  }

  /** Відстань від центру пошуку — у км з одним знаком; null, поки центру нема. */
  distanceKm(p: Place): string | null {
    const c = this.center();
    if (!c) return null;
    const R = 6371;
    const dLat = ((p.lat - c.lat) * Math.PI) / 180;
    const dLon = ((p.lon - c.lng) * Math.PI) / 180;
    const a = Math.sin(dLat / 2) ** 2 +
      Math.cos((c.lat * Math.PI) / 180) * Math.cos((p.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
    return (2 * R * Math.asin(Math.sqrt(a))).toFixed(1);
  }

  label(c: string): string { return this.i18n.instant('category.' + c) || c; }

  pickCat(c: string): void {
    this.category = c;
    this.search();
  }

  async ngAfterViewInit(): Promise<void> {
    try {
      await loadMaps();
    } catch {
      return;
    }
    this.map = createMap(this.mapEl().nativeElement, { lat: 41.9028, lng: 12.4964 }, 13);
    this.search();
  }

  ngOnDestroy(): void {
    this.clickListener?.remove();
    this.clearMarkers();
    this.radiusCircle?.setMap(null);
  }

  private clearMarkers(): void {
    for (const m of this.markers) m.map = null;
    this.markers = [];
  }

  search(): void {
    if (!this.map) return;
    this.loading.set(true);
    const c = this.map.getCenter();
    if (!c) { this.loading.set(false); return; }
    const radius = this.radius;
    this.places.search(c.lat(), c.lng(), radius, this.category || undefined).subscribe({
      next: (r) => {
        this.center.set({ lat: c.lat(), lng: c.lng() });
        this.searchedRadius.set(radius);
        this.drawRadius(c, radius);
        this.results.set(r);
        this.render(r);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  toggleSave(p: Place, ev: Event): void {
    ev.stopPropagation();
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

  /** Пунктирне коло зони пошуку — щоб було видно, де саме шукали. */
  private drawRadius(c: google.maps.LatLng, radius: number): void {
    if (!this.map) return;
    this.radiusCircle?.setMap(null);
    this.radiusCircle = new google.maps.Circle({
      map: this.map,
      center: c,
      radius,
      strokeColor: '#8b6cf6',
      strokeOpacity: 0.55,
      strokeWeight: 1.5,
      fillColor: '#8b6cf6',
      fillOpacity: 0.05,
      clickable: false,
    });
  }

  private render(list: Place[], refit = true): void {
    if (!this.map) return;
    this.clearMarkers();
    const info = new google.maps.InfoWindow();
    const saved = this.wishlist.savedIds();
    for (const p of list) {
      const m = dotMarker(this.map, { lat: p.lat, lng: p.lon }, p.name, saved.has(p.id) ? 'teal' : 'purple');
      m.addListener('click', () => {
        info.setContent('<b>' + this.escape(p.name) + '</b><br>' + this.escape(this.label(p.category)));
        info.open({ map: this.map!, anchor: m });
      });
      this.markers.push(m);
    }
    if (refit && list.length) fit(this.map, list.map((p) => ({ lat: p.lat, lng: p.lon })));
  }

  open(p: Place): void {
    this.router.navigate(['/places', p.id]);
  }

  private escape(s: string): string {
    const map: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
    return s.replace(/[&<>"]/g, (ch) => map[ch]);
  }
}
