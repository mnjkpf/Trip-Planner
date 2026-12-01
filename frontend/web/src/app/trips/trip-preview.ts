import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { AuthService } from '../core/auth.service';
import { DraftService } from '../core/draft.service';
import { TripService } from '../core/trip.service';
import { Icon, IconName, categoryIcon } from '../core/icon';

/**
 * Маршрут, який гість спланував без акаунта.
 *
 * Дані беруться з localStorage, а не з бекенда: до реєстрації подорожі не
 * існує ніде, крім цієї вкладки. Сторінка про це прямо каже — інакше людина
 * вважала б, що все вже збережено, і втратила б роботу при чистці браузера.
 *
 * Якщо людина вже залогінена (наприклад, щойно зареєструвалась і повернулась
 * сюди), замість попередження показуємо кнопку збереження: саме тут чернетка
 * перетворюється на справжню подорож через звичайний create + plan.
 */
@Component({
  selector: 'app-trip-preview',
  imports: [RouterLink, TranslatePipe, Icon],
  template: `
    @if (draftSvc.draft(); as d) {
      <div class="page">
        <header class="td-head">
          <div class="td-head-main">
            <div class="kicker accent">{{ 'preview.kicker' | translate }}</div>
            <h1 class="td-title">{{ d.request.title }}</h1>
            <div class="td-meta">
              <span class="td-dest"><app-icon name="pin" [size]="15" />{{ d.request.destinationName }}</span>
              <span class="sep-dot">·</span>
              <span class="num">{{ d.request.startDate }} → {{ d.request.endDate }}</span>
              @if (d.preview.season) { <span class="tag tag-neutral">{{ 'detail.season_' + d.preview.season.toLowerCase() | translate }}</span> }
            </div>
          </div>
        </header>

        <div class="td-block">
          <div class="pv-banner" [class.saved-path]="auth.isLoggedIn()">
            <span class="stat-ic" [class.teal]="auth.isLoggedIn()" [class.amber]="!auth.isLoggedIn()">
              <app-icon [name]="auth.isLoggedIn() ? 'check' : 'file'" [size]="18" />
            </span>
            @if (auth.isLoggedIn()) {
              <span class="pv-text">{{ 'preview.ready_to_save' | translate }}</span>
              <button class="btn btn-primary btn-sm" (click)="save()" [disabled]="saving()">
                {{ saving() ? ('preview.saving' | translate) : ('preview.save' | translate) }}
              </button>
            } @else {
              <span class="pv-text">{{ 'preview.not_saved' | translate }}</span>
              <a class="btn btn-primary btn-sm" routerLink="/register">{{ 'preview.create_account' | translate }}</a>
            }
          </div>
          @if (error()) { <p class="error">{{ error()! | translate }}</p> }
          @if (d.preview.climateHint) { <p class="pv-hint">{{ d.preview.climateHint }}</p> }
        </div>

        <div class="pv-days">
          @for (day of d.preview.days; track day.dayNumber) {
            <section class="card pv-day">
              <div class="card-head">
                <span class="card-title">{{ 'preview.day' | translate }} {{ day.dayNumber }}</span>
                <span class="mono pv-date">{{ day.date }}</span>
              </div>
              @if (day.items.length === 0) {
                <p class="muted no-items">{{ 'preview.empty_day' | translate }}</p>
              }
              <div class="it-list">
                @for (it of day.items; track it.placeId) {
                  <div class="it-item">
                    <span class="it-ord">{{ it.order }}</span>
                    <span class="it-thumb">
                      <app-icon [name]="catIcon(it.category)" [size]="20" [stroke]="1.6" />
                      @if (it.imageUrl) { <img [src]="it.imageUrl" [alt]="it.name" (error)="hideImage($event)" /> }
                    </span>
                    <div class="it-body">
                      <span class="it-name">{{ it.name }}</span>
                      <span class="it-sub">
                        {{ it.dwellMinutes }}{{ 'preview.min' | translate }}
                        @if (it.travelMinutesFromPrev > 0) { · +{{ it.travelMinutesFromPrev }}{{ 'preview.walk' | translate }} }
                      </span>
                    </div>
                    @if (it.plannedStart) { <span class="it-time num">{{ it.plannedStart }}</span> }
                  </div>
                }
              </div>
            </section>
          }
        </div>

        <div class="pv-foot">
          <a class="btn btn-secondary btn-sm" routerLink="/trips/new"><app-icon name="edit" [size]="15" />{{ 'preview.replan' | translate }}</a>
          <button class="btn btn-danger btn-sm" (click)="discard()"><app-icon name="trash" [size]="15" />{{ 'preview.discard' | translate }}</button>
        </div>
      </div>
    } @else {
      <div class="page pv-none">
        <h1>{{ 'preview.none_title' | translate }}</h1>
        <p class="muted">{{ 'preview.none_body' | translate }}</p>
        <a class="btn btn-primary" routerLink="/trips/new"><app-icon name="plus" [size]="17" [stroke]="2" />{{ 'nav.plan_trip' | translate }}</a>
      </div>
    }
  `,
  styles: [`
    .pv-banner {
      display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 14px 18px;
      border-radius: var(--r-card); background: var(--amber-card); border: 1px solid var(--amber-line); font-size: 13.5px;
    }
    .pv-banner.saved-path { background: var(--teal-wash); border-color: var(--teal-line); }
    .pv-text { flex: 1 1 260px; color: var(--text); }
    .pv-hint { font-size: 12.5px; color: var(--text-3); margin: 12px 0 0; }
    .pv-days { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 16px; padding: 18px var(--pad-x) 0; }
    .pv-day { overflow: hidden; align-self: start; }
    .pv-date { font-size: 11.5px; color: var(--text-3); }
    .pv-foot { display: flex; gap: 10px; flex-wrap: wrap; padding: 20px var(--pad-x) 36px; }
    .pv-none { padding: 40px var(--pad-x); }
    .pv-none .btn { margin-top: 8px; }
  `],
})
export class TripPreview {
  protected auth = inject(AuthService);
  protected draftSvc = inject(DraftService);
  private trips = inject(TripService);
  private router = inject(Router);

  saving = signal(false);
  error = signal<string | null>(null);

  /**
   * Перетворює чернетку на справжню подорож. Маршрут не переносимо, а
   * переплановуємо звичайним шляхом: збережена подорож має пройти ту саму
   * асинхронну гілку, що й будь-яка інша, інакше в неї не буде ні job'а,
   * ні подій, на які спирається решта системи. Прев'ю було прев'ю.
   */
  save(): void {
    const d = this.draftSvc.draft();
    if (!d || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.trips.create(d.request).subscribe({
      next: (t) => {
        this.draftSvc.clear();
        this.trips.plan(t.id).subscribe({
          next: () => this.router.navigate(['/trips', t.id]),
          error: () => this.router.navigate(['/trips', t.id]),
        });
      },
      error: () => {
        this.error.set('preview.save_error');
        this.saving.set(false);
      },
    });
  }

  discard(): void {
    this.draftSvc.clear();
    this.router.navigate(['/places']);
  }

  catIcon(c: string | null): IconName {
    return categoryIcon(c);
  }

  hideImage(ev: Event): void {
    (ev.target as HTMLImageElement).style.display = 'none';
  }
}
