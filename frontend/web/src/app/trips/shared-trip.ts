import { Component, ElementRef, OnDestroy, computed, effect, inject, signal, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { clearOverlays, createMap, fit, loadMaps, numberedMarker, routeByRoads, routePolyline } from '../core/map';
import { SharedTrip, SharedTripDay } from '../core/models';
import { Icon, IconName, categoryIcon } from '../core/icon';
import { TripService } from '../core/trip.service';

/**
 * Маршрут за публічним посиланням (/s/:token). Сторінка гостя: без логіну,
 * без редагування, без вішліста — тільки дні, точки й мапа. Дані бере з
 * /api/public/trips/{token}, який gateway пускає повз JWT.
 */
@Component({
  selector: 'app-shared-trip',
  imports: [DatePipe, TranslatePipe, RouterLink, Icon],
  template: `
    @if (trip(); as t) {
      <div class="page shared">
        <header class="td-head">
          <div class="td-head-main">
            <span class="tag tag-teal sh-badge"><app-icon name="share" [size]="12" [stroke]="2" />{{ 'share.guest_badge' | translate }}</span>
            <h1 class="td-title">{{ t.title }}</h1>
            <div class="td-meta">
              <span class="td-dest">
                <app-icon name="pin" [size]="15" />{{ t.destinationName }}@if (t.destinationCountry) {, {{ t.destinationCountry }}}
              </span>
              <span class="sep-dot">·</span>
              <span class="num">{{ t.startDate | date: 'd MMM' }} – {{ t.endDate | date: 'd MMM y' }}</span>
            </div>
          </div>
          @if (t.days.length > 0) {
            <div class="td-actions">
              <a class="btn btn-secondary btn-sm" [routerLink]="['/s', token, 'print']" target="_blank">
                <app-icon name="file" [size]="16" />{{ 'export.pdf' | translate }}
              </a>
            </div>
          }
        </header>

        @if (t.days.length === 0) {
          <div class="td-block"><div class="card td-panel muted">{{ 'share.no_route' | translate }}</div></div>
        } @else {
          <div class="day-bar">
            <div class="day-tabs">
              @for (d of t.days; track d.dayIndex) {
                <button type="button" class="day-tab" [class.on]="d.dayIndex === activeIndex()" (click)="pickDay(d.dayIndex)">
                  <span class="dt-n">{{ d.dayIndex }}</span>
                  <span class="dt-date">{{ d.date | date: 'd MMM' }}</span>
                </button>
              }
            </div>
          </div>

          <div class="trip-split">
            <div class="trip-map-wrap">
              <div #mapEl class="trip-map"></div>
              <div class="map-legend"><span><i class="lg-line"></i>{{ 'detail.legend_route' | translate }}</span></div>
            </div>
            <div class="trip-day">
              @if (activeDay(); as d) {
                <div class="card-head">
                  <span class="card-title dh-title">{{ 'detail.day_label' | translate }} {{ d.dayIndex }} · {{ d.date | date: 'EEEE, d MMM' }}</span>
                  <span class="dh-stats num">{{ 'day.stats' | translate: { km: d.distanceKm, min: d.walkMinutes } }}</span>
                </div>
                <div class="it-list">
                  @for (i of d.items; track $index) {
                    <div class="it-item">
                      <span class="it-ord">{{ i.order }}</span>
                      <span class="it-thumb">
                        <app-icon [name]="catIcon(i.placeCategory)" [size]="20" [stroke]="1.6" />
                        @if (i.imageUrl) {
                          <img [src]="i.imageUrl" [alt]="i.placeName" loading="lazy" (error)="hideImage($event)" />
                        }
                      </span>
                      <div class="it-body">
                        <div class="it-top">
                          <span class="it-name">{{ i.placeName }}</span>
                          @if (i.placeCategory) { <span class="tag">{{ 'category.' + i.placeCategory | translate }}</span> }
                        </div>
                        <div class="it-sub">
                          @if (i.travelMinutesFromPrev) { <app-icon name="walk" [size]="13" />{{ 'edit.walk_min' | translate: { n: i.travelMinutesFromPrev } }} · }
                          {{ i.dwellMinutes }} {{ 'flights.minutes_short' | translate }}
                        </div>
                        @if (i.note) { <div class="it-sub it-note">{{ i.note }}</div> }
                      </div>
                      @if (i.time) { <span class="it-time num">{{ i.time }}</span> }
                    </div>
                  } @empty {
                    <div class="muted no-items">{{ 'edit.no_items' | translate }}</div>
                  }
                </div>
              }
            </div>
          </div>
        }

        @if (t.photos.length > 0) {
          <section class="sh-photos">
            <div class="kicker">{{ 'photos.title' | translate }}</div>
            <div class="sh-grid">
              @for (p of t.photos; track p.url) {
                <!-- Повний розмір відкриваємо в новій вкладці: гостю не потрібен
                     повноцінний переглядач, а сторінка лишається простою. -->
                <a class="sh-photo" [href]="p.url" target="_blank" rel="noopener">
                  <img [src]="p.thumbUrl" [alt]="p.caption ?? p.placeName ?? ''" loading="lazy" />
                  @if (p.placeName || p.caption) {
                    <span class="sh-photo-cap">{{ p.placeName ?? p.caption }}</span>
                  }
                </a>
              }
            </div>
          </section>
        }
      </div>
    } @else if (error()) {
      <div class="page sh-error">
        <div class="kicker accent">{{ 'share.guest_badge' | translate }}</div>
        <h1>{{ 'share.invalid_title' | translate }}</h1>
        <p class="muted">{{ 'share.invalid_desc' | translate }}</p>
      </div>
    } @else {
      <div class="page sh-error"><p class="muted">{{ 'common.loading' | translate }}</p></div>
    }
  `,
  // Шапка, дні й маршрут — спільні класи з src/styles/_trip.scss.
  styles: [`
    :host { display: flex; flex: 1 1 auto; min-width: 0; }
    .shared { display: flex; flex-direction: column; flex: 1 1 auto; width: 100%; min-width: 0; min-height: 0; }
    .sh-badge { padding: 5px 11px; }
    .sh-photos { padding: 0 var(--pad-x) 32px; display: flex; flex-direction: column; gap: 12px; }
    .sh-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
    .sh-photo { position: relative; border: 1px solid var(--line); border-radius: 14px; overflow: hidden; background: var(--card); text-decoration: none; }
    .sh-photo img { display: block; width: 100%; aspect-ratio: 1 / 1; object-fit: cover; }
    .sh-photo-cap {
      position: absolute; left: 0; right: 0; bottom: 0; padding: 6px 9px;
      background: var(--overlay); color: var(--text); font-size: 11px;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    @media (max-width: 560px) {
      .sh-grid { grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); }
    }
    .sh-error { padding: 40px var(--pad-x); }
  `],
})
export class SharedTripView implements OnDestroy {
  private trips = inject(TripService);
  private route = inject(ActivatedRoute);
  private mapEl = viewChild<ElementRef<HTMLDivElement>>('mapEl');
  private map: google.maps.Map | null = null;
  private overlays: (google.maps.marker.AdvancedMarkerElement | google.maps.Polyline)[] = [];
  private routeToken = 0;
  private mapsReady = false;

  token = this.route.snapshot.paramMap.get('token') ?? '';
  trip = signal<SharedTrip | null>(null);
  error = signal(false);
  activeIndex = signal(1);

  activeDay = computed<SharedTripDay | null>(() => {
    const t = this.trip();
    if (!t) return null;
    return t.days.find((d) => d.dayIndex === this.activeIndex()) ?? t.days[0] ?? null;
  });

  constructor() {
    this.trips.sharedTrip(this.token).subscribe({
      next: (t) => {
        this.trip.set(t);
        if (t.days.length > 0) this.activeIndex.set(t.days[0].dayIndex);
      },
      error: () => this.error.set(true),
    });

    // Контейнер мапи живе всередині @if, тож з'являється лише після відповіді
    // сервера. viewChild — сигнал, тому ефект сам перезапуститься, щойно
    // елемент справді буде в DOM: чекати ngAfterViewInit тут марно.
    effect(() => {
      const t = this.trip();
      const el = this.mapEl()?.nativeElement;
      if (t && el) this.ensureMap(el);
    });
  }

  ngOnDestroy(): void {
    clearOverlays(this.overlays);
    this.overlays = [];
  }

  catIcon(c: string | null): IconName {
    return categoryIcon(c);
  }

  /** Зовнішнє посилання могло протухнути — тоді просто ховаємо картинку. */
  hideImage(ev: Event): void {
    (ev.target as HTMLImageElement).style.display = 'none';
  }

  pickDay(index: number): void {
    this.activeIndex.set(index);
    this.drawDay();
  }

  /** Створює мапу, щойно є і SDK, і сам контейнер у DOM. */
  private async ensureMap(el: HTMLDivElement): Promise<void> {
    if (this.map && this.map.getDiv() !== el) {
      clearOverlays(this.overlays);
      this.overlays = [];
      this.map = null;
    }
    if (this.map) return;
    if (!this.mapsReady && !(await this.initMaps())) return;
    const t = this.trip();
    if (!t) return;
    this.map = createMap(el, { lat: t.destinationLat, lng: t.destinationLon }, 13);
    this.drawDay();
  }

  private async initMaps(): Promise<boolean> {
    try {
      await loadMaps();
      this.mapsReady = true;
      return true;
    } catch {
      return false;
    }
  }

  private drawDay(): void {
    if (!this.map) return;
    clearOverlays(this.overlays);
    this.overlays = [];
    const day = this.activeDay();
    if (!day || day.items.length === 0) return;
    const pts: google.maps.LatLngLiteral[] = day.items.map((i) => ({ lat: i.lat, lng: i.lon }));
    day.items.forEach((i, idx) => {
      this.overlays.push(numberedMarker(this.map!, pts[idx], i.order, i.placeName));
    });
    fit(this.map, pts, 15);
    if (pts.length > 1) this.drawRoute(pts);
  }

  private async drawRoute(pts: google.maps.LatLngLiteral[]): Promise<void> {
    const token = ++this.routeToken;
    const path = await routeByRoads(pts);
    if (!this.map || token !== this.routeToken) return;
    if (path && path.length > 1) {
      this.overlays.push(
        new google.maps.Polyline({
          map: this.map,
          path,
          strokeColor: '#8b6cf6',
          strokeOpacity: 0.9,
          strokeWeight: 4,
        }),
      );
    } else {
      this.overlays.push(routePolyline(this.map, pts));
    }
  }
}
