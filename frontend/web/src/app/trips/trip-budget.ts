import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { CURRENCIES, currencyForCountry } from '../core/currencies';
import { Icon } from '../core/icon';
import { PluralPipe } from '../core/plural.pipe';
import { Budget, Expense, ExpenseCategory, Trip } from '../core/models';
import { TripService } from '../core/trip.service';

const CATEGORIES: ExpenseCategory[] = [
  'FLIGHT',
  'HOTEL',
  'FOOD',
  'TRANSPORT',
  'ACTIVITY',
  'SHOPPING',
  'OTHER',
];

/**
 * Таб «Бюджет». Усі зміни повертають ціле зведення з бекенда, тож локально
 * нічого не перераховуємо — один сигнал budget() і є єдиною правдою.
 */
@Component({
  selector: 'app-trip-budget',
  imports: [FormsModule, DatePipe, DecimalPipe, TranslatePipe, Icon, PluralPipe],
  template: `
    @if (budget(); as b) {
      <div class="bd">
        <div class="bd-top">
          <!-- план і прогрес -->
          <section class="card bd-plan">
            <div class="bd-plan-head">
              <span class="kicker">{{ 'budget.planned' | translate }}</span>
              @if (b.plannedAmount !== null && !editingPlan()) {
                <span class="bd-links">
                  <button type="button" class="link-btn" (click)="editingPlan.set(true)" [disabled]="busy()">{{ 'budget.edit_plan' | translate }}</button>
                  <button type="button" class="link-btn" (click)="clearPlan()" [disabled]="busy()">{{ 'budget.clear_plan' | translate }}</button>
                </span>
              }
            </div>

            @if (b.plannedAmount !== null && b.spent !== null && !editingPlan()) {
              <div class="bd-big">
                <span class="bd-amount num">{{ b.spent | number: '1.0-0' }} {{ sym(b.plannedCurrency) }}</span>
                <span class="bd-of num">{{ 'budget.of' | translate }} {{ b.plannedAmount | number: '1.0-0' }} {{ sym(b.plannedCurrency) }}</span>
              </div>
              <div class="bar" [class.over]="over()"><div class="bar-fill" [style.width.%]="progress()"></div></div>
              <div class="bd-legend">
                @if (over()) {
                  <span class="bd-rest over">{{ 'budget.over_by' | translate }} {{ -(b.remaining ?? 0) | number: '1.0-2' }} {{ sym(b.plannedCurrency) }}</span>
                } @else {
                  <span class="bd-rest"><app-icon name="check" [size]="15" [stroke]="2.2" />{{ 'budget.left' | translate }} {{ b.remaining | number: '1.0-2' }} {{ sym(b.plannedCurrency) }}</span>
                }
                <span class="bd-pct num">{{ 'budget.spent_pct' | translate: { p: spentPct() } }} · {{ 'budget.records' | plural: b.expenses.length }}</span>
              </div>
            } @else {
              <p class="bd-hint">{{ 'budget.set_plan_hint' | translate }}</p>
              <div class="plan-inputs">
                <input type="number" min="0" step="10" [(ngModel)]="planAmount" name="planAmount" [placeholder]="'budget.amount' | translate" />
                <select class="cur" [(ngModel)]="planCurrency" name="planCurrency" [attr.aria-label]="'budget.currency' | translate">
                  @for (c of currencies; track c.code) {
                    <option [value]="c.code">{{ c.code }} {{ c.symbol }}</option>
                  }
                </select>
                <button type="button" class="btn btn-primary btn-sm" (click)="savePlan()" [disabled]="busy() || planAmount === null">
                  {{ 'common.save' | translate }}
                </button>
                @if (b.plannedAmount !== null) {
                  <button type="button" class="btn btn-ghost btn-sm" (click)="editingPlan.set(false)">{{ 'common.cancel' | translate }}</button>
                }
              </div>
            }

            @if (otherTotals().length > 0) {
              <div class="bd-others">
                <div class="kicker">{{ 'budget.other_currencies' | translate }}</div>
                <div class="mono bd-others-list">
                  @for (t of otherTotals(); track t.currency; let last = $last) {
                    {{ t.amount | number: '1.0-2' }} {{ t.currency }}@if (!last) { · }
                  }
                </div>
              </div>
            }
          </section>

          <!-- розбивка по категоріях -->
          <section class="card bd-cats">
            <div class="kicker">{{ 'budget.by_category' | translate }}</div>
            @for (c of b.byCategory; track c.category + c.currency; let i = $index) {
              <div class="cat-row">
                <div class="cat-line">
                  <span class="cat-name">{{ 'budget.cat_' + c.category.toLowerCase() | translate }}</span>
                  <span class="cat-sum num">{{ c.amount | number: '1.0-2' }} {{ sym(c.currency) }}</span>
                </div>
                <span class="cat-bar"><span class="cat-fill" [class.teal]="i > 1" [style.width.%]="catWidth(c.amount, c.currency)"></span></span>
              </div>
            } @empty {
              <p class="bd-hint">{{ 'budget.empty' | translate }}</p>
            }
          </section>
        </div>

        <!-- додати витрату -->
        <section class="card bd-add" [attr.aria-label]="'budget.add' | translate">
          <div class="field f-title">
            <label class="field-cap" for="bd-title">{{ 'budget.title' | translate }}</label>
            <input id="bd-title" [(ngModel)]="form.title" name="title" (keydown.enter)="add()" />
          </div>
          <div class="field f-amount">
            <label class="field-cap" for="bd-amount">{{ 'budget.amount' | translate }}</label>
            <div class="amount-pair">
              <input id="bd-amount" type="number" min="0" step="1" placeholder="0" [(ngModel)]="form.amount" name="amount" (keydown.enter)="add()" />
              <select class="cur" [(ngModel)]="form.currency" name="currency" [attr.aria-label]="'budget.currency' | translate">
                @for (c of currencies; track c.code) {
                  <option [value]="c.code">{{ c.code }}</option>
                }
              </select>
            </div>
          </div>
          <div class="field f-cat">
            <label class="field-cap" for="bd-cat">{{ 'budget.category' | translate }}</label>
            <select id="bd-cat" [(ngModel)]="form.category" name="category">
              @for (c of categories; track c) {
                <option [value]="c">{{ 'budget.cat_' + c.toLowerCase() | translate }}</option>
              }
            </select>
          </div>
          <div class="field f-day">
            <label class="field-cap" for="bd-day">{{ 'budget.day' | translate }}</label>
            <select id="bd-day" [(ngModel)]="form.spentOn" name="spentOn">
              <option value="">{{ 'budget.whole_trip' | translate }}</option>
              @for (d of tripDays(); track d.date) {
                <option [value]="d.date">{{ 'detail.day_label' | translate }} {{ d.index }} · {{ d.date | date: 'd MMM' }}</option>
              }
            </select>
          </div>
          <button type="button" class="btn btn-primary f-btn" (click)="add()" [disabled]="busy() || !canAdd()">
            <app-icon name="plus" [size]="17" [stroke]="2" />{{ 'common.add' | translate }}
          </button>
        </section>

        @if (error()) { <p class="error">{{ error()! | translate }}</p> }

        <!-- список витрат -->
        <section class="card bd-list">
          <div class="card-head">
            <span class="card-title">{{ 'budget.expenses' | translate }}</span>
            <span class="bd-count">{{ 'budget.records' | plural: b.expenses.length }}</span>
          </div>
          @if (b.expenses.length === 0) {
            <p class="bd-hint bd-empty">{{ 'budget.empty' | translate }}</p>
          } @else {
            <div class="tbl-wrap">
              <table class="table">
                <thead>
                  <tr>
                    <th>{{ 'budget.title' | translate }}</th>
                    <th>{{ 'budget.category' | translate }}</th>
                    <th class="c-day">{{ 'budget.day' | translate }}</th>
                    <th class="r">{{ 'budget.amount' | translate }}</th>
                    <th class="c-del"><span class="sr-only">{{ 'common.delete' | translate }}</span></th>
                  </tr>
                </thead>
                <tbody>
                  @for (e of b.expenses; track e.id) {
                    <tr>
                      <td class="e-title">{{ e.title }}@if (e.note) { <span class="e-note">{{ e.note }}</span> }</td>
                      <td><span class="tag" [class.tag-teal]="!purpleCat(e.category)">{{ 'budget.cat_' + e.category.toLowerCase() | translate }}</span></td>
                      <td class="c-day muted">
                        @if (e.spentOn) { {{ 'detail.day_label' | translate }} {{ dayIndex(e.spentOn) }} · {{ e.spentOn | date: 'd MMM' }} }
                        @else { {{ 'budget.whole_trip' | translate }} }
                      </td>
                      <td class="r e-sum num">{{ e.amount | number: '1.0-2' }} {{ sym(e.currency) }}</td>
                      <td class="c-del">
                        <button type="button" class="icon-btn danger" (click)="remove(e)" [disabled]="busy()"
                                [title]="'common.delete' | translate" [attr.aria-label]="'common.delete' | translate">
                          <app-icon name="trash" [size]="15" />
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
      </div>
    } @else if (error()) {
      <p class="error bd-msg">{{ error()! | translate }}</p>
    } @else {
      <p class="muted bd-msg">{{ 'common.loading' | translate }}</p>
    }
  `,
  styles: [`
    .bd { display: flex; flex-direction: column; gap: 16px; padding: 22px var(--pad-x) 32px; }
    .bd-msg { padding: 22px var(--pad-x); }
    .bd-top { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
    .bd-plan, .bd-cats { padding: 22px 24px; }
    .bd-plan-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
    .bd-links { display: inline-flex; gap: 14px; }
    .link-btn { background: none; border: 0; padding: 0; cursor: pointer; font: 600 12px/1.2 var(--font); color: var(--purple-hi); }
    .link-btn:hover { color: var(--purple-hi-2); }
    .bd-big { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; margin: 12px 0 16px; }
    .bd-amount { font: 800 40px/1.05 var(--font-display); letter-spacing: -0.03em; }
    .bd-of { font-size: 14px; color: var(--text-3); }
    .bar { height: 10px; border-radius: 999px; background: var(--input); overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 999px; background: var(--purple); transition: width .3s; }
    .bar.over .bar-fill { background: var(--coral); }
    .bd-legend { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-top: 12px; font-size: 12.5px; }
    .bd-rest { display: inline-flex; align-items: center; gap: 6px; color: var(--teal-hi); font-weight: 600; }
    .bd-rest.over { color: var(--coral); }
    .bd-pct { color: var(--text-3); }
    .bd-hint { margin: 10px 0 12px; font-size: 13px; color: var(--text-2); }
    .plan-inputs { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .plan-inputs input { width: 150px; }
    .cur { width: 104px; }
    .bd-others { margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--line); }
    .bd-others-list { margin-top: 8px; font-size: 12px; color: var(--text-2); }

    .cat-row { margin-top: 14px; }
    .cat-line { display: flex; justify-content: space-between; gap: 10px; font-size: 13.5px; margin-bottom: 7px; }
    .cat-name { font-weight: 500; }
    .cat-sum { color: var(--text-2); }
    .cat-bar { display: block; height: 6px; border-radius: 999px; background: var(--input); overflow: hidden; }
    .cat-fill { display: block; height: 100%; border-radius: 999px; background: var(--purple); }
    .cat-fill.teal { background: var(--teal); }

    .bd-add { display: flex; align-items: flex-end; gap: 12px; flex-wrap: wrap; padding: 18px 20px; }
    .bd-add .field { gap: 8px; min-width: 0; }
    .bd-add input, .bd-add select { width: 100%; min-width: 0; }
    .f-title { flex: 2 1 200px; }
    .f-amount { flex: 1.3 1 190px; }
    .f-cat { flex: 1 1 150px; }
    .f-day { flex: 1.2 1 190px; }
    .amount-pair { display: flex; gap: 6px; }
    .amount-pair input { flex: 1; min-width: 70px; }
    .amount-pair .cur { width: 88px; flex: none; }
    .amount-pair input { width: auto; }
    .f-btn { flex: none; }

    .bd-list { overflow: hidden; }
    .bd-count { font-size: 12px; color: var(--text-3); }
    .bd-empty { padding: 0 20px 16px; }
    .tbl-wrap { overflow-x: auto; }
    .e-title { font-weight: 500; }
    .e-note { display: block; font-size: 11.5px; font-weight: 400; color: var(--text-3); }
    .e-sum { font-weight: 700; white-space: nowrap; }
    .c-day { white-space: nowrap; }
    .c-del { width: 1%; padding-left: 0 !important; }
    tr .icon-btn { opacity: 0.55; }
    tr:hover .icon-btn { opacity: 1; }

    @media (max-width: 900px) { .bd-top { grid-template-columns: 1fr; } }
    @media (max-width: 560px) {
      .bd-add .field, .f-btn { flex: 1 1 100%; }
      .c-day { display: none; }
      .bd-amount { font-size: 32px; }
    }
  `],
})
export class TripBudget implements OnInit {
  readonly trip = input.required<Trip>();
  private trips = inject(TripService);

  readonly categories = CATEGORIES;
  readonly currencies = CURRENCIES;

  budget = signal<Budget | null>(null);
  busy = signal(false);
  /** Показати форму плану поверх уже заданого бюджету. */
  editingPlan = signal(false);
  private currencyTouched = false;
  error = signal<string | null>(null);

  planAmount: number | null = null;
  planCurrency = '';
  form: { category: ExpenseCategory; title: string; amount: number | null; currency: string; spentOn: string } = {
    category: 'FOOD',
    title: '',
    amount: null,
    currency: '',
    spentOn: '',
  };

  /** Дні поїздки для селекта «День» у формі витрати. */
  tripDays = computed<{ index: number; date: string }[]>(() => {
    const t = this.trip();
    const out: { index: number; date: string }[] = [];
    const start = toLocalDate(t.startDate);
    const end = toLocalDate(t.endDate);
    for (let d = new Date(start), i = 1; d <= end && i <= 60; d.setDate(d.getDate() + 1), i++) {
      out.push({ index: i, date: isoDay(d) });
    }
    return out;
  });

  spentPct = computed(() => Math.round(this.progressRaw()));

  private progressRaw = computed(() => {
    const b = this.budget();
    if (!b || !b.plannedAmount || b.spent === null) return 0;
    return (b.spent / b.plannedAmount) * 100;
  });

  progress = computed(() => Math.min(this.progressRaw(), 100));

  over = computed(() => (this.budget()?.remaining ?? 0) < 0);

  /** Валюти, яких немає в плані — показуємо окремо, бо не конвертуємо. */
  otherTotals = computed(() => {
    const b = this.budget();
    if (!b) return [];
    return b.totals.filter((t) => t.currency !== b.plannedCurrency);
  });

  /**
   * Саме ngOnInit, а не конструктор: обовʼязковий input прив'язується вже після
   * створення компонента, і читання trip() у конструкторі падає з NG0950.
   */
  ngOnInit(): void {
    // Валюта за країною призначення — щоб форма відкривалась із розумним
    // значенням. Те, що прийде з бекенда, усе одно перекриє цей здогад.
    const guess = currencyForCountry(this.trip().destinationCountry) ?? 'EUR';
    this.planCurrency = guess;
    this.form.currency = guess;
    this.load();
  }

  canAdd(): boolean {
    return this.form.title.trim().length > 0
      && this.form.amount !== null
      && this.form.amount >= 0
      && /^[a-zA-Z]{3}$/.test(this.form.currency.trim());
  }

  /**
   * Довжина бару категорії — відносно найбільшої категорії У ТІЙ САМІЙ валюті:
   * порівнювати євро з гривнями бар не має права.
   */
  catWidth(amount: number, currency: string): number {
    const max = Math.max(0, ...(this.budget()?.byCategory ?? [])
      .filter((c) => c.currency === currency).map((c) => c.amount));
    return max > 0 ? (amount / max) * 100 : 0;
  }

  /** Житло й переліт — фіолетові, решта — бірюзові (як у дизайні). */
  purpleCat(c: ExpenseCategory): boolean {
    return c === 'HOTEL' || c === 'FLIGHT';
  }

  /** Символ валюти замість коду, якщо він є в довіднику. */
  sym(code: string | null): string {
    if (!code) return '';
    return CURRENCIES.find((c) => c.code === code)?.symbol ?? code;
  }

  /** Номер дня поїздки для дати витрати. */
  dayIndex(date: string): number {
    const ms = toLocalDate(date).getTime() - toLocalDate(this.trip().startDate).getTime();
    return Math.round(ms / 86400000) + 1;
  }

  savePlan(): void {
    const amount = this.planAmount;
    if (amount === null || amount < 0) return;
    this.apply(
      this.trips.setBudget(this.trip().id, {
        amount,
        currency: this.planCurrency.trim() || this.budget()?.plannedCurrency || null,
      }),
      () => this.editingPlan.set(false),
    );
  }

  clearPlan(): void {
    this.planAmount = null;
    this.apply(this.trips.setBudget(this.trip().id, { amount: null }));
  }

  add(): void {
    if (!this.canAdd()) return;
    this.apply(
      this.trips.addExpense(this.trip().id, {
        category: this.form.category,
        title: this.form.title.trim(),
        amount: this.form.amount!,
        currency: this.form.currency.trim().toUpperCase(),
        spentOn: this.form.spentOn || null,
      }),
      () => {
        this.form.title = '';
        this.form.amount = null;
      },
    );
  }

  remove(e: Expense): void {
    this.apply(this.trips.removeExpense(this.trip().id, e.id));
  }

  private load(): void {
    this.trips.budget(this.trip().id).subscribe({
      next: (b) => this.accept(b),
      error: () => this.error.set('budget.error'),
    });
  }

  private apply(obs: ReturnType<TripService['budget']>, after?: () => void): void {
    this.busy.set(true);
    this.error.set(null);
    obs.subscribe({
      next: (b) => {
        this.accept(b);
        this.busy.set(false);
        after?.();
      },
      error: (e: HttpErrorResponse) => {
        // 403 — роль понизили, поки сторінка була відкрита: кнопки ще на місці,
        // а прав уже немає. Загальне «не вдалося» тут нічого не пояснює.
        this.error.set(e?.status === 403 ? 'common.forbidden' : 'budget.error');
        this.busy.set(false);
      },
    });
  }

  /** Поля форми підтягуємо під те, що прийшло: валюту вгадувати користувачу не треба. */
  private accept(b: Budget): void {
    this.budget.set(b);
    this.planAmount = b.plannedAmount;
    this.planCurrency = b.plannedCurrency ?? this.planCurrency;
    // Валюту форми підтягуємо лише раз, при першому завантаженні: інакше після
    // кожної збереженої витрати селект стрибав би назад на валюту плану, хоча
    // користувач свідомо вибрав іншу.
    if (!this.currencyTouched && b.plannedCurrency) {
      this.form.currency = b.plannedCurrency;
      this.currencyTouched = true;
    }
  }
}

function toLocalDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

function isoDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
