import { Component, ElementRef, OnDestroy, computed, effect, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { clearOverlays, createMap, fit, loadMaps, numberedMarker, routeByRoads, routePolyline } from '../core/map';
import { Observable, switchMap, take, takeWhile, timer } from 'rxjs';
import { TripBudget } from './trip-budget';
import { TripFlights } from './trip-flights';
import { TripMembers } from './trip-members';
import { PhotoPlace, TripPhotos } from './trip-photos';
import { TripHotels } from './trip-hotels';
import { TripService } from '../core/trip.service';
import { AuthService } from '../core/auth.service';
import { WishlistService } from '../core/wishlist.service';
import {
  ExpenseRequest,
  Itinerary,
  ItineraryDay,
  ItineraryItem,
  ShareLink,
  TravelContext,
  Trip,
  TripRole,
  WeatherAlert,
  WishlistItem,
} from '../core/models';
import { preferenceChipKeys } from './plan-preferences-editor';
import { Icon, IconName, categoryIcon } from '../core/icon';
import { PluralPipe } from '../core/plural.pipe';

type TabKey = 'route' | 'hotels' | 'flights' | 'budget' | 'photos';

@Component({
  selector: 'app-trip-detail',
  imports: [DatePipe, RouterLink, TripHotels, TripFlights, TripBudget, TripMembers, TripPhotos, TranslatePipe, Icon, PluralPipe],
  template: `
    @if (trip(); as t) {
      <div class="page">
        <header class="td-head">
          <div class="td-head-main">
            <a class="back" routerLink="/trips">
              <app-icon name="chevron-left" [size]="15" [stroke]="1.8" />{{ 'detail.back_to_trips' | translate }}
            </a>
            <h1 class="td-title">{{ t.title }}</h1>
            <div class="td-meta">
              <span class="td-dest">
                <app-icon name="pin" [size]="15" />{{ t.destinationName }}@if (t.destinationCountry) {, {{ t.destinationCountry }}}
              </span>
              <span class="sep-dot">·</span>
              <span class="num">{{ t.startDate | date: 'd MMM' }} – {{ t.endDate | date: 'd MMM y' }}</span>
              <span class="tag status" [class]="'tag status st-' + t.status">{{ statusLabel(t.status) }}</span>
            </div>
            @if (prefChips().length > 0) {
              <div class="td-prefs" [title]="'prefs.title' | translate">
                @for (c of prefChips(); track $index) {
                  <span class="chip-ro">{{ c | translate }}</span>
                }
              </div>
            }
          </div>
          <div class="td-actions">
            @if (t.status === 'PLANNED') {
              <a class="btn btn-secondary btn-sm" [routerLink]="['/trips', t.id, 'print']" target="_blank">
                <app-icon name="file" [size]="16" />{{ 'export.pdf' | translate }}
              </a>
              @if (canEdit()) {
                <button type="button" class="btn btn-secondary btn-sm" [class.is-on]="sharePanel()" (click)="toggleShare()">
                  <app-icon name="share" [size]="16" />{{ 'share.btn' | translate }}
                </button>
              }
            }
            @if (t.status !== 'PLANNING' && canEdit()) {
              <a class="btn btn-secondary btn-sm" [routerLink]="['/trips', t.id, 'edit']">
                <app-icon name="edit" [size]="16" />{{ 'detail.edit_btn' | translate }}
              </a>
            }
            @if (isOwner()) {
              <button type="button" class="btn btn-secondary btn-sm" [class.is-on]="membersOpen()" (click)="membersOpen.set(!membersOpen())">
                <app-icon name="users" [size]="16" />{{ 'members.btn' | translate }}
              </button>
            } @else {
              <span class="tag tag-accent role-chip">{{ 'members.role_' + role().toLowerCase() | translate }}</span>
            }
            @if (isOwner() && !confirmingDelete()) {
              <button type="button" class="btn btn-danger btn-sm btn-icon" (click)="confirmingDelete.set(true)"
                      [title]="'detail.delete_btn' | translate" [attr.aria-label]="'detail.delete_btn' | translate">
                <app-icon name="trash" [size]="17" />
              </button>
            } @else if (isOwner()) {
              <span class="td-confirm">
                {{ 'detail.confirm_delete' | translate }}
                <button type="button" class="btn btn-danger btn-xs" (click)="remove()" [disabled]="deleting()">{{ deleting() ? '…' : ('common.yes' | translate) }}</button>
                <button type="button" class="btn btn-secondary btn-xs" (click)="confirmingDelete.set(false)" [disabled]="deleting()">{{ 'common.no' | translate }}</button>
              </span>
            }
          </div>
        </header>

        @if (membersOpen() || !isOwner()) {
          <div class="td-block">
            <div class="card td-panel"><app-trip-members [trip]="t" (left)="onLeft()" /></div>
          </div>
        }

        @if (sharePanel()) {
          <div class="td-block">
            <div class="card td-panel td-share">
              <div class="kicker">{{ 'share.title' | translate }}</div>
              @if (shareLink(); as link) {
                <p class="muted td-share-desc">{{ 'share.desc' | translate }}</p>
                <div class="td-share-row">
                  <input class="share-url mono" readonly [value]="shareUrl(link)" (focus)="selectAll($event)" />
                  <button type="button" class="btn btn-secondary btn-sm" (click)="copyShare(link)">
                    <app-icon [name]="copied() ? 'check' : 'link'" [size]="16" />
                    {{ copied() ? ('share.copied' | translate) : ('share.copy' | translate) }}
                  </button>
                  <button type="button" class="btn btn-danger btn-sm" (click)="revokeShare()" [disabled]="shareBusy()">
                    {{ 'share.revoke' | translate }}
                  </button>
                </div>
              } @else {
                <p class="muted td-share-desc">{{ 'share.empty' | translate }}</p>
                <button type="button" class="btn btn-primary btn-sm" (click)="createShare()" [disabled]="shareBusy()">
                  <app-icon name="link" [size]="16" />{{ shareBusy() ? '…' : ('share.create' | translate) }}
                </button>
              }
            </div>
          </div>
        }

        @if (t.status !== 'PLANNED') {
          <div class="td-block">
            <div class="card td-plan">
              <span class="stat-ic"><app-icon name="spark" [size]="19" [stroke]="2" /></span>
              <div class="td-plan-body">
                <h3>{{ 'detail.not_planned_title' | translate }}</h3>
                <p class="muted">{{ 'detail.not_planned_desc' | translate }}</p>
                @if (planning()) {
                  <div class="td-plan-run"><span class="spinner"></span><span class="mono">{{ 'detail.plan_pipeline' | translate }}</span></div>
                }
              </div>
              <button type="button" class="btn btn-primary" (click)="plan()" [disabled]="planning() || !canEdit()">
                <app-icon name="spark" [size]="17" [stroke]="2" />
                {{ planning() ? ('detail.planning' | translate) : ('detail.plan_btn' | translate) }}
              </button>
            </div>
          </div>
        }

        @if (error()) { <div class="td-block"><p class="error">{{ error()! | translate }}</p></div> }

        @if (ctx(); as c) {
          <div class="td-block">
            <div class="card wx-strip">
              <div class="wx-season">
                <div class="kicker">{{ 'detail.season' | translate }}</div>
                <div class="wx-season-name">{{ seasonLabel(c.season) }}</div>
                @if (climateHint(c); as hint) { <div class="wx-hint">{{ hint }}</div> }
              </div>
              <div class="wx-days">
                @for (d of c.days; track d.date) {
                  <div class="wx-day" [class.rain]="(d.precipitationMm ?? 0) > 0">
                    <div class="kicker">{{ d.date | date: 'd MMM' }}</div>
                    @if (d.tempMaxC != null) {
                      <div class="wx-temp num">{{ d.tempMinC }}° / {{ d.tempMaxC }}°</div>
                    } @else { <div class="wx-temp muted">{{ 'detail.only_season' | translate }}</div> }
                    @if ((d.precipitationMm ?? 0) > 0) { <div class="wx-rain">{{ 'detail.rain' | translate }} {{ d.precipitationMm }} mm</div> }
                  </div>
                }
              </div>
            </div>
          </div>
        }

        @if (weatherAlerts().length > 0) {
          <!-- Лише порада: маршрут не змінюється, рішення за людиною. -->
          @for (a of weatherAlerts(); track a.id) {
            <div class="td-block">
              <div class="wx-alert" [class.heavy]="a.level === 'HEAVY_RAIN'">
                <span class="wx-ic"><app-icon name="umbrella" [size]="18" /></span>
                <div class="wx-body">
                  <div class="wx-title">
                    {{ (a.level === 'HEAVY_RAIN' ? 'weather.heavy_rain_on' : 'weather.rain_on') | translate: { day: a.dayIndex, date: (a.date | date: 'dd.MM'), mm: a.precipitationMm } }}
                  </div>
                  @if (a.outdoorPlaces.length > 0) {
                    <div class="wx-text">{{ 'weather.outdoor_plan' | translate: { places: a.outdoorPlaces.join(', ') } }}</div>
                  }
                  @if (a.swapDate) {
                    <div class="wx-text">
                      {{ 'weather.swap_hint' | translate: { day: a.swapDayIndex, date: (a.swapDate | date: 'dd.MM'), mm: a.swapPrecipitationMm } }}
                    </div>
                  } @else {
                    <div class="wx-text">{{ 'weather.no_swap' | translate }}</div>
                  }
                  <div class="wx-note">{{ 'weather.only_advice' | translate }}</div>
                </div>
                <div class="wx-actions">
                  <button type="button" class="btn btn-xs wx-show" (click)="showDay(a)">{{ 'weather.show_day' | translate }}</button>
                  <button type="button" class="btn btn-xs wx-dismiss" (click)="dismissAlert(a)" [disabled]="dismissing() === a.id">
                    {{ 'weather.dismiss' | translate }}
                  </button>
                </div>
              </div>
            </div>
          }
        }

        <nav class="td-tabs" role="tablist">
          @for (tb of tabs; track tb.key) {
            <button type="button" role="tab" class="td-tab" [class.on]="tab() === tb.key"
                    [attr.aria-selected]="tab() === tb.key" (click)="tab.set(tb.key)">
              {{ tb.label | translate }}
            </button>
          }
        </nav>

        @if (tab() === 'hotels') {
          <app-trip-hotels [trip]="t" (addToBudget)="saveExpense($event)" />
        }

        @if (tab() === 'flights') {
          <app-trip-flights [trip]="t" (addToBudget)="saveExpense($event)" />
        }

        @if (tab() === 'budget') {
          <app-trip-budget [trip]="t" />
        }

        @if (tab() === 'photos') {
          <app-trip-photos [trip]="t" [canEdit]="canEdit()" [places]="photoPlaces()" [version]="photoVersion()" />
        }

        @if (tab() === 'route' && itinerary(); as it) {
          <div class="day-bar">
            <div class="day-tabs">
              @for (d of it.days; track d.dayIndex) {
                <button type="button" class="day-tab" [class.on]="openDay() === d.dayIndex" [class.rain]="alertDates().has(d.date)"
                        [attr.aria-current]="openDay() === d.dayIndex ? 'true' : null"
                        (click)="openDay.set(d.dayIndex)"
                        (dragover)="edit() && onDragOver($event)"
                        (drop)="edit() && onDropTab(d.dayIndex, $event)">
                  <span class="dt-n">{{ d.dayIndex }}@if (alertDates().has(d.date)) {<app-icon name="umbrella" [size]="13" [stroke]="2" [title]="'weather.day_mark' | translate" />}</span>
                  <span class="dt-date">{{ d.date | date: 'd MMM' }}</span>
                </button>
              }
            </div>
            @if (canEdit()) {
              <button type="button" class="btn btn-sm" [class.btn-primary]="edit()" [class.btn-secondary]="!edit()" (click)="toggleEdit()">
                <app-icon [name]="edit() ? 'check' : 'edit'" [size]="16" />
                {{ edit() ? ('edit.toggle_done' | translate) : ('edit.toggle_edit' | translate) }}
              </button>
            }
          </div>

          <div class="trip-split">
            <div class="trip-map-wrap">
              <div #mapEl class="trip-map"></div>
              <div class="map-legend"><span><i class="lg-line"></i>{{ 'detail.legend_route' | translate }}</span></div>
            </div>
            <div class="trip-day">
              @if (activeDay(); as day) {
                <div class="card-head">
                  <span class="card-title dh-title">{{ 'detail.day_label' | translate }} {{ day.dayIndex }} · {{ day.date | date: 'EEEE, d MMM' }}</span>
                  @if (day.items.length) { <span class="dh-stats num">{{ 'day.stats' | translate: {km: day.distanceKm, min: day.walkMinutes} }}</span> }
                </div>

                <div class="it-list">
                  @if (day.items.length === 0) {
                    <div class="muted no-items">{{ 'edit.no_items' | translate }}@if (edit()) { {{ 'edit.add_hint' | translate }} }</div>
                  } @else {
                    @for (item of day.items; track item.id) {
                      <div class="it-item" [class.locked]="item.locked" [class.editing]="edit()"
                           (dragover)="edit() && onDragOver($event)"
                           (drop)="edit() && onDropItem(item, $event)">
                        @if (edit()) {
                          <span class="drag-handle" draggable="true" (dragstart)="onDragStart(item, $event)" [title]="'edit.drag' | translate">
                            <app-icon name="drag" [size]="16" />
                          </span>
                        }
                        <span class="it-ord">{{ item.order }}</span>
                        <span class="it-thumb">
                          <app-icon [name]="catIcon(item.placeCategory)" [size]="20" [stroke]="1.6" />
                          @if (item.imageUrl) {
                            <!-- Фото місця з каталогу. Падіння завантаження ховаємо:
                                 зовнішні посилання з часом протухають. -->
                            <img [src]="item.imageUrl" [alt]="item.placeName" loading="lazy" (error)="hideImage($event)" />
                          }
                        </span>
                        <div class="it-body">
                          <div class="it-top">
                            <span class="it-name">{{ item.placeName }}</span>
                            @if (item.placeCategory) { <span class="tag">{{ catLabel(item.placeCategory) | translate }}</span> }
                            @if (item.locked) { <span class="tag lock-tag"><app-icon name="lock" [size]="11" [stroke]="2" />{{ 'edit.pinned' | translate }}</span> }
                          </div>
                          @if (item.travelMinutesFromPrev) {
                            <div class="it-sub"><app-icon name="walk" [size]="13" />{{ 'edit.walk_min' | translate: {n: item.travelMinutesFromPrev} }}</div>
                          }
                          @if (item.note && !edit()) { <div class="it-sub it-note">{{ item.note }}</div> }
                          @if (edit()) {
                            <div class="it-edit">
                              <input type="time" class="it-in it-time-in" [value]="item.time ?? ''" (change)="setTime(item, $event)" />
                              <input class="it-in it-note-in" [placeholder]="'edit.note_hint' | translate" [value]="item.note ?? ''" (change)="setNote(item, $event)" />
                              <button type="button" class="icon-btn" [class.on]="item.locked" (click)="toggleLock(item)" [title]="'edit.pin' | translate"><app-icon name="lock" [size]="15" /></button>
                              <button type="button" class="icon-btn" (click)="moveWithin(item, -1)" [disabled]="item.order === 1" [title]="'edit.move_up' | translate"><app-icon name="arrow-up" [size]="15" /></button>
                              <button type="button" class="icon-btn" (click)="moveWithin(item, 1)" [disabled]="item.order === day.items.length" [title]="'edit.move_down' | translate"><app-icon name="arrow-down" [size]="15" /></button>
                              <button type="button" class="icon-btn danger" (click)="removeItem(item)" [title]="'edit.remove' | translate"><app-icon name="trash" [size]="15" /></button>
                            </div>
                          }
                        </div>
                        @if (item.time) { <span class="it-time num">{{ item.time }}</span> }
                      </div>
                    }
                  }
                </div>

                @if (edit()) {
                  <div class="add-panel">
                    <div class="add-head">
                      <span class="kicker">{{ 'edit.add_to_day' | translate: {n: openDay()} }}</span>
                      @if (day.items.length > 1) {
                        <button type="button" class="btn btn-ghost btn-xs" (click)="optimize()"><app-icon name="wand" [size]="15" />{{ 'edit.optimize_btn' | translate }}</button>
                      }
                    </div>
                    @if (addCandidates().length === 0) {
                      <div class="muted add-empty">{{ 'edit.all_in_route' | translate }} <a routerLink="/places">{{ 'edit.find_more' | translate }}</a></div>
                    } @else {
                      @for (w of addCandidates(); track w.placeId) {
                        <div class="add-row">
                          <span class="aw-name">{{ w.placeName }}</span>
                          <button type="button" class="btn btn-secondary btn-xs" (click)="addFromWishlist(w)">
                            <app-icon name="plus" [size]="15" [stroke]="2" />{{ 'edit.add_btn' | translate: {n: openDay()} }}
                          </button>
                        </div>
                      }
                    }
                  </div>
                } @else if (canEdit() && addCandidates().length > 0) {
                  <div class="day-foot">
                    <span>{{ 'edit.wishlist_hint' | plural: addCandidates().length }}</span>
                    <button type="button" class="btn btn-secondary btn-xs" (click)="toggleEdit()">
                      <app-icon name="plus" [size]="15" [stroke]="2" />{{ 'edit.add_btn' | translate: {n: openDay()} }}
                    </button>
                  </div>
                }
              }
            </div>
          </div>
        }
      </div>
    } @else if (error()) {
      <div class="td-block"><p class="error">{{ error()! | translate }}</p></div>
    } @else {
      <div class="td-block"><p class="muted">{{ 'common.loading' | translate }}</p></div>
    }
  `,
  // Основні стилі сторінки — у src/styles/_trip.scss (спільні з публічним маршрутом).
  styles: [`
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
  `],
})
export class TripDetail implements OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private trips = inject(TripService);
  private i18n = inject(TranslateService);
  private auth = inject(AuthService);
  protected wishlist = inject(WishlistService);

  id = this.route.snapshot.paramMap.get('id')!;
  trip = signal<Trip | null>(null);
  /** Вибрані фільтри планування — чипами «тільки читати» у шапці. */
  prefChips = computed(() => preferenceChipKeys(this.trip()?.preferences));
  itinerary = signal<Itinerary | null>(null);
  tab = signal<TabKey>('route');
  readonly tabs: { key: TabKey; label: string }[] = [
    { key: 'route', label: 'tabs.route' },
    { key: 'hotels', label: 'tabs.hotels' },
    { key: 'flights', label: 'tabs.flights' },
    { key: 'budget', label: 'tabs.budget' },
    { key: 'photos', label: 'tabs.photos' },
  ];
  ctx = signal<TravelContext | null>(null);
  planning = signal(false);
  sharePanel = signal(false);
  membersOpen = signal(false);
  shareLink = signal<ShareLink | null>(null);
  shareBusy = signal(false);
  copied = signal(false);
  error = signal<string | null>(null);
  confirmingDelete = signal(false);
  deleting = signal(false);
  openDay = signal(1);
  edit = signal(false);
  /** Погодні попередження (без тих, що я вже сховав). */
  weatherAlerts = signal<WeatherAlert[]>([]);
  /** Зростає на SSE-події «photos» — галерея перечитує себе сама. */
  photoVersion = signal(0);
  dismissing = signal<string | null>(null);
  alertDates = computed(() => new Set(this.weatherAlerts().map((a) => a.date)));

  private mapEl = viewChild<ElementRef<HTMLDivElement>>('mapEl');
  private map: google.maps.Map | null = null;
  private overlays: (google.maps.marker.AdvancedMarkerElement | google.maps.Polyline)[] = [];
  private routeToken = 0;
  private mapsReady = false;
  private dragId: string | null = null;
  private live: AbortController | null = null;
  private destroyed = false;

  activeDay = computed<ItineraryDay | null>(() => {
    const it = this.itinerary();
    if (!it || it.days.length === 0) return null;
    return it.days.find((d) => d.dayIndex === this.openDay()) ?? it.days[0];
  });

  private itineraryPlaceIds = computed(() => {
    const set = new Set<string>();
    this.itinerary()?.days.forEach((d) => d.items.forEach((i) => set.add(i.placeId)));
    return set;
  });
  addCandidates = computed<WishlistItem[]>(() =>
    this.wishlist.items().filter((w) => !this.itineraryPlaceIds().has(w.placeId)),
  );

  /** Плаский список пунктів маршруту — галерея дає прив'язати фото до місця. */
  photoPlaces = computed<PhotoPlace[]>(() =>
    (this.itinerary()?.days ?? []).flatMap((d) =>
      d.items.map((i) => ({ id: i.id, dayIndex: d.dayIndex, placeName: i.placeName })),
    ),
  );


  constructor() {
    this.load();
    effect(() => {
      const it = this.itinerary();
      const el = this.mapEl()?.nativeElement;
      this.openDay();
      if (it && el) {
        this.ensureMap(el);
        this.drawDay();
      }
    });
  }

  /** Зовнішнє фото не завантажилось — прибираємо, щоб не світити «битою» іконкою. */
  hideImage(ev: Event): void {
    (ev.target as HTMLImageElement).style.display = 'none';
  }

  catIcon(c: string | null): IconName {
    return categoryIcon(c);
  }

  catLabel(c: string): string {
    const m: Record<string, string> = { HOTEL:'category.HOTEL',RESTAURANT:'category.RESTAURANT',CAFE:'category.CAFE',BAR:'category.BAR',MUSEUM:'category.MUSEUM',ATTRACTION:'category.ATTRACTION',PARK:'category.PARK',BEACH:'category.BEACH',SHOP:'category.SHOP',OTHER:'category.OTHER' };
    return m[c] ?? c;
  }

  // ── editing ──
  toggleEdit(): void {
    this.edit.update((v) => !v);
    if (this.edit()) this.wishlist.load();
  }

  private apply(obs: Observable<Itinerary>): void {
    obs.subscribe({
      next: (it) => this.itinerary.set(it),
      // 403 означає, що роль понизили вже після відкриття сторінки.
      error: (e) => this.error.set(e?.status === 403 ? 'common.forbidden' : 'edit.update_error'),
    });
  }

  removeItem(item: ItineraryItem): void {
    this.apply(this.trips.itinRemove(this.id, item.id));
  }
  toggleLock(item: ItineraryItem): void {
    this.apply(this.trips.itinPatch(this.id, item.id, { locked: !item.locked }));
  }
  setTime(item: ItineraryItem, ev: Event): void {
    const v = (ev.target as HTMLInputElement).value;
    this.apply(this.trips.itinPatch(this.id, item.id, { plannedStart: v || '' }));
  }
  setNote(item: ItineraryItem, ev: Event): void {
    const v = (ev.target as HTMLInputElement).value;
    this.apply(this.trips.itinPatch(this.id, item.id, { note: v }));
  }
  moveWithin(item: ItineraryItem, delta: number): void {
    this.apply(this.trips.itinMove(this.id, item.id, this.openDay(), item.order + delta));
  }
  optimize(): void {
    this.apply(this.trips.itinOptimize(this.id, this.openDay()));
  }
  addFromWishlist(w: WishlistItem): void {
    this.apply(
      this.trips.itinAdd(this.id, this.openDay(), {
        placeId: w.placeId,
        placeName: w.placeName,
        category: null,
        lat: w.placeLat ?? 0,
        lon: w.placeLon ?? 0,
      }),
    );
  }

  // drag & drop
  onDragStart(item: ItineraryItem, ev: DragEvent): void {
    this.dragId = item.id;
    ev.dataTransfer?.setData('text/plain', item.id);
    if (ev.dataTransfer) ev.dataTransfer.effectAllowed = 'move';
  }
  onDragOver(ev: DragEvent): void {
    ev.preventDefault();
  }
  onDropItem(target: ItineraryItem, ev: DragEvent): void {
    ev.preventDefault();
    const id = this.dragId;
    this.dragId = null;
    if (id && id !== target.id) {
      this.apply(this.trips.itinMove(this.id, id, this.openDay(), target.order));
    }
  }
  onDropTab(dayIndex: number, ev: DragEvent): void {
    ev.preventDefault();
    const id = this.dragId;
    this.dragId = null;
    if (id) {
      this.apply(this.trips.itinMove(this.id, id, dayIndex, 999));
    }
  }

  private async ensureMap(el: HTMLDivElement): Promise<void> {
    // DOM-елемент може перестворитись при зміні табу — тоді стара мапа мертва.
    if (this.map && this.map.getDiv() !== el) {
      clearOverlays(this.overlays); this.overlays = []; this.map = null;
    }
    if (this.map) return;
    if (!this.mapsReady && !(await this.initMaps())) return;
    this.map = createMap(el, { lat: 41.9028, lng: 12.4964 }, 13);
    this.drawDay();
  }

  private async initMaps(): Promise<boolean> {
    try { await loadMaps(); this.mapsReady = true; return true; }
    catch { return false; }
  }

  private drawDay(): void {
    if (!this.map) return;
    clearOverlays(this.overlays);
    this.overlays = [];
    const day = this.activeDay();
    if (!day || day.items.length === 0) return;
    const info = new google.maps.InfoWindow();
    const pts: google.maps.LatLngLiteral[] = day.items.map((i) => ({ lat: i.lat, lng: i.lon }));
    day.items.forEach((i, idx) => {
      const m = numberedMarker(this.map!, pts[idx], i.order, i.placeName);
      m.addListener('click', () => {
        info.setContent('<b>' + this.escape(i.placeName) + '</b>' + (i.time ? '<br>' + this.escape(i.time) : ''));
        info.open({ map: this.map!, anchor: m });
      });
      this.overlays.push(m);
    });
    fit(this.map, pts, 15);
    if (pts.length > 1) this.drawRoute(pts);
  }

  /** Малює маршрут по дорогах; на провал Directions API — пунктирна пряма. */
  private async drawRoute(pts: google.maps.LatLngLiteral[]): Promise<void> {
    const token = ++this.routeToken;
    const path = await routeByRoads(pts);
    if (!this.map || token !== this.routeToken) return; // перемкнули день / закрили
    if (path && path.length > 1) {
      this.overlays.push(
        new google.maps.Polyline({
          map: this.map,
          path,
          strokeColor: '#8b6cf6',
          strokeOpacity: 0.95,
          strokeWeight: 4,
        }),
      );
    } else {
      this.overlays.push(routePolyline(this.map, pts));
    }
  }

  private escape(s: string): string {
    const m: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
    return s.replace(/[&<>"]/g, (ch) => m[ch]);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.live?.abort();
    clearOverlays(this.overlays);
    this.overlays = [];
  }

  private load() {
    this.trips.get(this.id).subscribe({
      next: (t) => {
        this.trip.set(t);
        this.loadWeatherAlerts();
        this.watchLive();
        if (t.status === 'PLANNED') {
          this.loadItinerary();
          this.loadContext(t);
        } else if (t.status === 'PLANNING') {
          // планування вже запущене (напр. автоматично після створення) — підхоплюємо SSE
          this.planning.set(true);
          this.streamEvents(this.id);
        }
      },
      error: () => this.error.set('detail.load_error'),
    });
  }

  remove() {
    this.deleting.set(true);
    this.error.set(null);
    this.trips.remove(this.id).subscribe({
      next: () => this.router.navigate(['/trips']),
      error: () => {
        this.deleting.set(false);
        this.confirmingDelete.set(false);
        this.error.set('detail.delete_error');
      },
    });
  }

  plan() {
    this.planning.set(true);
    this.error.set(null);
    this.trips.plan(this.id).subscribe({
      next: () => this.streamEvents(this.id),
      error: () => {
        this.planning.set(false);
        this.error.set('detail.plan_start_error');
      },
    });
  }

  private poll() {
    timer(0, 2000)
      .pipe(
        switchMap(() => this.trips.get(this.id)),
        takeWhile((t) => t.status !== 'PLANNED', true),
        take(30),
      )
      .subscribe({
        next: (t) => {
          this.trip.set(t);
          if (t.status === 'PLANNED') {
            this.planning.set(false);
            this.loadItinerary();
            this.loadContext(t);
          }
        },
        error: () => {
          this.planning.set(false);
          this.error.set('detail.plan_error');
        },
        complete: () => this.planning.set(false),
      });
  }

  private async streamEvents(id: string): Promise<void> {
    const token = this.auth.token;
    try {
      const res = await fetch(`/api/trips/${id}/plan-events`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok || !res.body) {
        this.poll();
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      let planned = false;
      for (;;) {
        const { done, value } = await reader.read();
        if (value) {
          buf += decoder.decode(value, { stream: true });
        }
        if (buf.includes('PLANNED')) {
          planned = true;
          break;
        }
        if (done) {
          break;
        }
      }
      reader.cancel().catch(() => undefined);
      if (planned) {
        this.onPlanned(id);
      } else {
        this.poll();
      }
    } catch {
      this.poll();
    }
  }

  private onPlanned(id: string): void {
    this.trips.get(id).subscribe({
      next: (t) => {
        this.trip.set(t);
        this.planning.set(false);
        this.loadItinerary();
        this.loadContext(t);
        this.loadWeatherAlerts();
      },
      error: () => this.planning.set(false),
    });
  }

  /**
   * «+ до бюджету» з карток рейсу чи готелю. Витрату пише цей компонент, а не
   * дочірній: таб бюджету створюється заново при кожному відкритті й тягне
   * свіже зведення сам, тож достатньо просто переключитись на нього.
   */
  saveExpense(e: ExpenseRequest): void {
    this.trips.addExpense(this.id, e).subscribe({
      next: () => this.tab.set('budget'),
      error: () => this.error.set('budget.error'),
    });
  }

  /**
   * Роль викликача. Якщо бекенд поля ще не віддає (стара версія trip-service),
   * вважаємо OWNER: до появи учасників доступ до подорожі мав лише її автор,
   * тож це і є правильна поведінка для перехідного стану — і UI не падає на
   * undefined замість того, щоб просто не показати кілька кнопок.
   */
  role(): TripRole {
    return this.trip()?.role ?? 'OWNER';
  }

  isOwner(): boolean {
    return this.role() === 'OWNER';
  }

  /** Глядач не редагує нічого: ні подорож, ні маршрут, ні бюджет. */
  canEdit(): boolean {
    return this.role() !== 'VIEWER';
  }

  /** Сам вийшов зі спільної подорожі — доступу більше немає, вертаємось до списку. */
  onLeft(): void {
    this.router.navigate(['/trips']);
  }

  // ── публічне посилання ──
  /** Відкриваючи панель уперше, підтягуємо вже створене посилання (404 = немає). */
  toggleShare(): void {
    const open = !this.sharePanel();
    this.sharePanel.set(open);
    if (!open || this.shareLink()) return;
    this.trips.shareCurrent(this.id).subscribe({
      next: (l) => this.shareLink.set(l),
      error: () => this.shareLink.set(null),
    });
  }

  createShare(): void {
    this.shareBusy.set(true);
    this.trips.share(this.id).subscribe({
      next: (l) => {
        this.shareLink.set(l);
        this.shareBusy.set(false);
      },
      error: () => {
        this.error.set('share.error');
        this.shareBusy.set(false);
      },
    });
  }

  revokeShare(): void {
    this.shareBusy.set(true);
    this.trips.shareRevoke(this.id).subscribe({
      next: () => {
        this.shareLink.set(null);
        this.copied.set(false);
        this.shareBusy.set(false);
      },
      error: () => {
        this.error.set('share.error');
        this.shareBusy.set(false);
      },
    });
  }

  /** Бекенд віддає лише шлях — домен знає тільки браузер. */
  shareUrl(link: ShareLink): string {
    return window.location.origin + link.path;
  }

  async copyShare(link: ShareLink): Promise<void> {
    const url = this.shareUrl(link);
    try {
      // clipboard API є лише в secure context (https або localhost)
      await navigator.clipboard.writeText(url);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      // не вийшло — просто виділяємо текст, щоб користувач скопіював вручну
      const input = document.querySelector<HTMLInputElement>('.share-url');
      input?.select();
    }
  }

  selectAll(ev: Event): void {
    (ev.target as HTMLInputElement).select();
  }

  // ── погодні попередження ──

  private loadWeatherAlerts(): void {
    this.trips.weatherAlerts(this.id).subscribe({
      next: (list) => this.weatherAlerts.set(list),
      // Необовʼязковий шар: якщо бекенд старий чи недоступний, сторінка працює як раніше.
      error: () => this.weatherAlerts.set([]),
    });
  }

  dismissAlert(a: WeatherAlert): void {
    this.dismissing.set(a.id);
    this.trips.dismissWeatherAlert(this.id, a.id).subscribe({
      next: () => {
        this.weatherAlerts.update((list) => list.filter((x) => x.id !== a.id));
        this.dismissing.set(null);
      },
      error: () => this.dismissing.set(null),
    });
  }

  /** Відкрити день попередження. Шукаємо за датою: номер дня міг змінитись після правок. */
  showDay(a: WeatherAlert): void {
    const day = this.itinerary()?.days.find((d) => d.date === a.date);
    this.tab.set('route');
    this.openDay.set(day?.dayIndex ?? a.dayIndex);
    setTimeout(() => document.querySelector('.day-bar')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  /**
   * Живий канал сторінки: коли context-service надішле нову пораду, trip-service
   * штовхне сюди подію weather-alerts — і список перечитується без перезавантаження.
   * fetch, а не EventSource, бо EventSource не вміє заголовок Authorization.
   * Після обриву перепідключаємось із наростаючою паузою.
   */
  private async watchLive(): Promise<void> {
    let delay = 3000;
    let first = true;
    while (!this.destroyed) {
      const ctrl = new AbortController();
      this.live = ctrl;
      try {
        const token = this.auth.token;
        const res = await fetch(`/api/trips/${this.id}/events`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          signal: ctrl.signal,
        });
        // Немає доступу або бекенд без цього каналу — перепідключення не допоможе.
        if (res.status === 401 || res.status === 403 || res.status === 404) return;
        if (!res.ok || !res.body) throw new Error(String(res.status));
        delay = 3000;
        // Поки канал був закритий, подію могли пропустити — перечитуємо.
        if (!first) this.loadWeatherAlerts();
        first = false;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          let end = buf.indexOf('\n\n');
          while (end >= 0) {
            const block = buf.slice(0, end);
            buf = buf.slice(end + 2);
            if (/^event:\s*weather-alerts\s*$/m.test(block)) this.loadWeatherAlerts();
            if (/^event:\s*photos\s*$/m.test(block)) this.photoVersion.update((v) => v + 1);
            end = buf.indexOf('\n\n');
          }
        }
      } catch {
        if (this.destroyed) return;
        delay = Math.min(delay * 2, 60000);
      }
      if (this.destroyed) return;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  private loadItinerary() {
    this.trips.itinerary(this.id).subscribe({ next: (it) => this.itinerary.set(it) });
  }

  private loadContext(t: Trip) {
    this.trips
      .context(t.destinationLat, t.destinationLon, t.startDate, t.endDate)
      .subscribe({ next: (c) => this.ctx.set(c) });
  }

  statusLabel(s: string): string {
    const key = 'trips.status_' + s.toLowerCase();
    const label = this.i18n.instant(key);
    return label === key ? s : label;
  }

  /**
   * Підказку віддає context-service кодом (climateHintCode) — перекладаємо його.
   * Якщо код новий і фронт його ще не знає, показуємо англійський фолбек з API.
   */
  climateHint(c: TravelContext): string {
    if (c.climateHintCode) {
      const key = 'detail.climate_' + c.climateHintCode.toLowerCase();
      const text = this.i18n.instant(key);
      if (text !== key) return text;
    }
    return c.climateHint ?? '';
  }

  seasonLabel(s: string): string {
    const key = 'detail.season_' + s.toLowerCase();
    const label = this.i18n.instant(key);
    return label === key ? s : label;
  }
}
