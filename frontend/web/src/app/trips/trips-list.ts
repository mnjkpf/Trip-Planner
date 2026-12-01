import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { TranslatePipe } from '@ngx-translate/core';
import { TripService } from '../core/trip.service';
import { WishlistService } from '../core/wishlist.service';
import { Icon } from '../core/icon';
import { PluralPipe } from '../core/plural.pipe';
import { Trip } from '../core/models';

const DAY_MS = 24 * 60 * 60 * 1000;

@Component({
  selector: 'app-trips-list',
  imports: [RouterLink, DatePipe, TranslatePipe, Icon, PluralPipe],
  template: `
    <div class="page">
      <header class="page-head">
        <div class="grow">
          <h1>{{ 'trips.title' | translate }}</h1>
          @if (!loading()) {
            <p class="page-sub">
              {{ 'trips.count' | plural: trips().length }}
              <span class="sep-dot">·</span> {{ 'trips.ready_count' | translate: { n: readyCount() } }}
              @if (planningCount() > 0) {
                <span class="sep-dot">·</span> {{ 'trips.planning_count' | translate: { n: planningCount() } }}
              }
            </p>
          }
        </div>
        <div class="head-actions">
          <label class="search-box">
            <app-icon name="search" [size]="17" />
            <span class="sr-only">{{ 'trips.search' | translate }}</span>
            <input type="search" [placeholder]="'trips.search' | translate"
                   [value]="query()" (input)="query.set($any($event.target).value)" />
          </label>
          <a class="btn btn-primary" routerLink="/trips/new">
            <app-icon name="plus" [size]="18" [stroke]="2" />{{ 'trips.new' | translate }}
          </a>
        </div>
      </header>

      @if (!loading() && trips().length > 0) {
        <div class="tiles">
          <div class="stat-tile">
            <span class="stat-ic"><app-icon name="clock" [size]="19" [stroke]="1.6" /></span>
            <span class="stat-txt">
              <span class="stat-label">{{ 'trips.tile_next' | translate }}</span>
              <span class="stat-value">
                @if (next(); as n) {
                  @if (n.days > 0) {
                    {{ 'trips.next_in' | plural: n.days : { city: n.trip.destinationName } }}
                  } @else if (n.days === 0) {
                    {{ 'trips.next_today' | translate: { city: n.trip.destinationName } }}
                  } @else {
                    {{ 'trips.next_now' | translate: { city: n.trip.destinationName } }}
                  }
                } @else {
                  {{ 'trips.next_none' | translate }}
                }
              </span>
            </span>
          </div>
          <a class="stat-tile tile-link" routerLink="/wishlist">
            <span class="stat-ic teal"><app-icon name="heart" [size]="19" [stroke]="1.6" /></span>
            <span class="stat-txt">
              <span class="stat-label">{{ 'trips.tile_wishlist' | translate }}</span>
              <span class="stat-value">{{ 'trips.places' | plural: wishlist.savedIds().size }}</span>
            </span>
          </a>
          <button type="button" class="stat-tile tile-link" (click)="filter.set('DRAFT')">
            <span class="stat-ic neutral"><app-icon name="file" [size]="19" [stroke]="1.6" /></span>
            <span class="stat-txt">
              <span class="stat-label">{{ 'trips.tile_drafts' | translate }}</span>
              <span class="stat-value">{{ 'trips.unfinished' | plural: draftCount() }}</span>
            </span>
          </button>
        </div>
      }

      <div class="toolbar">
        <div class="seg" role="tablist">
          @for (f of filters; track f.key) {
            <button type="button" role="tab" [class.on]="filter() === f.key"
                    [attr.aria-selected]="filter() === f.key" (click)="filter.set(f.key)">
              {{ f.labelKey | translate }}
            </button>
          }
        </div>
        <span class="count-note num">{{ filtered().length }} / {{ trips().length }}</span>
      </div>

      <div class="trip-list">
        @if (loading()) {
          @for (s of [1, 2, 3]; track s) { <div class="trip-card skeleton"></div> }
        } @else if (filtered().length === 0) {
          <div class="empty-card card">
            <span class="stat-ic"><app-icon name="trips" [size]="20" [stroke]="1.6" /></span>
            <p>{{ 'trips.empty' | translate }}</p>
            <a class="btn btn-primary btn-sm" routerLink="/trips/new">
              <app-icon name="plus" [size]="17" [stroke]="2" />{{ 'trips.new' | translate }}
            </a>
          </div>
        } @else {
          @for (t of filtered(); track t.id) {
            <a class="trip-card" [routerLink]="['/trips', t.id]" [class.archived]="t.status === 'ARCHIVED'">
              <span class="code" [class]="'code code-' + t.status">{{ code(t) }}</span>
              <span class="tc-main">
                <span class="tc-title">{{ t.title }}</span>
                <span class="tc-meta">
                  <app-icon name="pin" [size]="15" />
                  {{ t.destinationName }}@if (t.destinationCountry) { · {{ t.destinationCountry }} }
                  <span class="sep-dot">·</span>
                  <span class="num">{{ t.startDate | date: 'd MMM' }} – {{ t.endDate | date: 'd MMM y' }}</span>
                </span>
              </span>
              <span class="tc-side">
                @if (t.status === 'PLANNING') {
                  <span class="working"><app-icon name="spark" [size]="14" [stroke]="2.4" />{{ 'trips.planner_working' | translate }}</span>
                } @else {
                  <span class="tc-days num">{{ 'trips.days' | plural: days(t) }}</span>
                }
                <span class="tag status" [class]="'tag status st-' + t.status">{{ statusLabelKey(t.status) | translate }}</span>
                <app-icon class="chev" name="chevron-right" [size]="18" [stroke]="1.8" />
              </span>
            </a>
          }
        }
      </div>
    </div>
  `,
  styles: [`
    .tiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; padding: 22px var(--pad-x) 6px; }
    .tile-link { text-decoration: none; cursor: pointer; text-align: left; font: inherit; color: inherit; transition: border-color .15s; }
    .tile-link:hover { border-color: var(--line-2); }
    .toolbar { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 20px var(--pad-x) 14px; }
    .count-note { margin-left: auto; font-size: 12px; color: var(--text-3); }

    .trip-list { display: flex; flex-direction: column; gap: 10px; padding: 0 var(--pad-x) 36px; }
    .trip-card {
      display: flex; align-items: center; gap: 16px; flex-wrap: wrap; padding: 16px 18px;
      border-radius: var(--r-card); background: var(--card); border: 1px solid var(--line);
      text-decoration: none; color: inherit; transition: border-color .15s, background-color .15s;
    }
    .trip-card:hover { border-color: var(--line-2); color: inherit; }
    .trip-card:hover .chev { color: var(--text-2); transform: translateX(2px); }
    .trip-card.archived { background: var(--sidebar); border-style: dashed; border-color: var(--line-2); opacity: 0.78; }
    .trip-card.archived .tc-title { color: var(--text-2); }
    .code {
      width: 52px; height: 52px; flex: none; display: inline-flex; align-items: center; justify-content: center;
      border-radius: 14px; font: 600 13px/1 var(--mono); letter-spacing: 0.04em;
      background: var(--purple-wash); color: var(--purple-hi-2);
    }
    .code-PLANNED { background: var(--teal-wash); color: var(--teal-hi); }
    .code-DRAFT { background: var(--neutral-wash); color: var(--text-2); }
    .code-ARCHIVED { background: var(--input); color: var(--text-3); }
    .tc-main { flex: 1 1 200px; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
    .tc-title { font: 700 16px/1.3 var(--font-display); color: var(--text); }
    .tc-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 12.5px; color: var(--text-2); }
    .tc-meta app-icon { color: var(--text-3); }
    .tc-side { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
    .tc-days { font-size: 12px; color: var(--text-3); }
    .working { display: inline-flex; align-items: center; gap: 7px; font-size: 12px; color: var(--purple-hi); }
    .working app-icon { animation: wl-spin 2.4s linear infinite; }
    .chev { color: var(--text-4); transition: transform .15s, color .15s; }

    .skeleton { height: 86px; animation: wl-pulse 1.4s ease-in-out infinite; }
    .empty-card { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; padding: 28px; }
    .empty-card p { margin: 0; color: var(--text-2); }

    @media (max-width: 900px) { .tiles { grid-template-columns: 1fr; } }
    @media (max-width: 560px) {
      .head-actions, .search-box { width: 100%; }
      .search-box input { width: 100%; }
      .head-actions .btn { flex: 1; }
      .tc-side { width: 100%; padding-left: 68px; gap: 10px; }
      .chev { margin-left: auto; }
    }
  `],
})
export class TripsList {
  private tripService = inject(TripService);
  protected wishlist = inject(WishlistService);
  trips = signal<Trip[]>([]);
  loading = signal(true);
  filter = signal<string>('ALL');
  query = signal('');

  // Фільтри — кожен має свій i18n-ключ; переклад через | translate у шаблоні
  filters = [
    { key: 'ALL', labelKey: 'trips.filter_all' },
    { key: 'DRAFT', labelKey: 'trips.filter_drafts' },
    { key: 'PLANNED', labelKey: 'trips.filter_ready' },
    { key: 'ARCHIVED', labelKey: 'trips.filter_archive' },
  ];

  filtered = computed(() => {
    const f = this.filter();
    const q = this.query().trim().toLowerCase();
    return this.trips().filter(
      (t) =>
        (f === 'ALL' || t.status === f) &&
        (!q || [t.title, t.destinationName, t.destinationCountry ?? ''].some((s) => s.toLowerCase().includes(q))),
    );
  });

  readyCount = computed(() => this.trips().filter((t) => t.status === 'PLANNED').length);
  planningCount = computed(() => this.trips().filter((t) => t.status === 'PLANNING').length);
  draftCount = computed(() => this.trips().filter((t) => t.status === 'DRAFT').length);

  /** Найближча подорож, що ще не закінчилась: days < 0 — уже в дорозі. */
  next = computed<{ trip: Trip; days: number } | null>(() => {
    const today = startOfDay(new Date());
    const upcoming = this.trips()
      .filter((t) => t.status !== 'ARCHIVED' && parseDay(t.endDate) >= today)
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
    const t = upcoming[0];
    if (!t) return null;
    const start = parseDay(t.startDate);
    const days = start > today ? Math.round((start - today) / DAY_MS) : start === today ? 0 : -1;
    return { trip: t, days };
  });

  constructor() {
    this.reload();
  }

  reload() {
    this.loading.set(true);
    this.tripService.list().subscribe({
      next: (t) => {
        this.trips.set(t);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  /** Три літери напрямку для плитки: «Рим» → «РИМ», «Kraków» → «KRA». */
  code(t: Trip): string {
    const letters = t.destinationName.normalize('NFD').replace(/[^\p{L}]/gu, '');
    return (letters.slice(0, 3) || '···').toUpperCase();
  }

  /** Кількість днів поїздки включно з першим і останнім. */
  days(t: Trip): number {
    return Math.round((parseDay(t.endDate) - parseDay(t.startDate)) / DAY_MS) + 1;
  }

  statusLabelKey(s: string): string {
    const m: Record<string, string> = {
      DRAFT: 'trips.status_draft',
      PLANNING: 'trips.status_planning',
      PLANNED: 'trips.status_planned',
      ARCHIVED: 'trips.status_archived',
    };
    return m[s] ?? s;
  }
}

/** "2026-03-12" → полуночі за місцевим часом, щоб різниця днів не плавала. */
function parseDay(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}
