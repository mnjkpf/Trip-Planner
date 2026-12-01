import { Pipe, PipeTransform, inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';

/**
 * Множина за правилами мови: `{{ 'trips.days' | plural: 7 }}` бере ключ
 * `trips.days.many` для української («7 днів»), `trips.days.other` для
 * англійської («7 days»). Категорію дає Intl.PluralRules, тож «1 день / 2 дні /
 * 5 днів» працюють без ICU-повідомлень. Якщо форми немає — береться `other`.
 *
 * Нечиста, бо залежить від поточної мови, а не лише від аргументів.
 */
@Pipe({ name: 'plural', pure: false })
export class PluralPipe implements PipeTransform {
  private i18n = inject(TranslateService);

  transform(key: string, n: number | null | undefined, params: Record<string, unknown> = {}): string {
    const count = n ?? 0;
    const lang = this.i18n.getCurrentLang() || 'en';
    let form = 'other';
    try {
      form = new Intl.PluralRules(lang).select(count);
    } catch {
      /* невідома мова — лишаємо other */
    }
    const args = { n: count, ...params };
    const exact = `${key}.${form}`;
    const text = this.i18n.instant(exact, args);
    return text !== exact ? text : this.i18n.instant(`${key}.other`, args);
  }
}
