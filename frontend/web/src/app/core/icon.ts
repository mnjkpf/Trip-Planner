import { Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

/**
 * Лінійні іконки дизайн-системи (24×24, stroke = currentColor). Колір береться
 * з тексту батька, тож іконка сама підлаштовується під кнопку, чип чи пункт меню.
 * Рядки статичні й наші — тому bypassSecurityTrustHtml тут безпечний.
 */
const ICONS = {
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.6 8.4-2.1 5.1-5.1 2.1 2.1-5.1 5.1-2.1Z"/>',
  trips: '<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M8.5 7V5.6A1.6 1.6 0 0 1 10.1 4h3.8a1.6 1.6 0 0 1 1.6 1.6V7"/>',
  pin: '<path d="M12 21s7-5.2 7-11a7 7 0 1 0-14 0c0 5.8 7 11 7 11Z"/><circle cx="12" cy="10" r="2.6"/>',
  heart: '<path d="M12 20.3s-7.6-4.7-7.6-9.7A4.6 4.6 0 0 1 12 7.7a4.6 4.6 0 0 1 7.6 2.9c0 5-7.6 9.7-7.6 9.7Z"/>',
  user: '<circle cx="12" cy="8.5" r="3.6"/><path d="M4.8 20a7.2 7.2 0 0 1 14.4 0"/>',
  users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.6 19.5a5.6 5.6 0 0 1 10.8 0"/><path d="M16.2 6.2a3 3 0 0 1 0 5.4M18 19.5a5.7 5.7 0 0 0-1.6-3.9"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-3.6-3.6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  check: '<path d="m5 12.5 4.2 4.2L19 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  'chevron-left': '<path d="m14 5-7 7 7 7"/>',
  'chevron-right': '<path d="m9 5 7 7-7 7"/>',
  'arrow-up': '<path d="M12 19V5m0 0-6 6m6-6 6 6"/>',
  'arrow-down': '<path d="M12 5v14m0 0-6-6m6 6 6-6"/>',
  logout: '<path d="M15 7.5V6a1.6 1.6 0 0 0-1.6-1.6H6.6A1.6 1.6 0 0 0 5 6v12a1.6 1.6 0 0 0 1.6 1.6h6.8A1.6 1.6 0 0 0 15 18v-1.5"/><path d="M10.5 12H20m0 0-2.8-2.8M20 12l-2.8 2.8"/>',
  login: '<path d="M9 7.5V6a1.6 1.6 0 0 1 1.6-1.6h6.8A1.6 1.6 0 0 1 19 6v12a1.6 1.6 0 0 1-1.6 1.6h-6.8A1.6 1.6 0 0 1 9 18v-1.5"/><path d="M3.5 12H14m0 0-2.8-2.8M14 12l-2.8 2.8"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.4V12l3.1 1.9"/>',
  file: '<path d="M14 4H7.6A1.6 1.6 0 0 0 6 5.6v12.8A1.6 1.6 0 0 0 7.6 20h8.8a1.6 1.6 0 0 0 1.6-1.6V8l-4-4Z"/><path d="M14 4v4h4"/>',
  spark: '<path d="M12 3.5v4M12 16.5v4M3.5 12h4M16.5 12h4"/>',
  share: '<circle cx="17.5" cy="6" r="2.6"/><circle cx="6.5" cy="12" r="2.6"/><circle cx="17.5" cy="18" r="2.6"/><path d="m8.9 10.7 6.2-3.4M8.9 13.3l6.2 3.4"/>',
  edit: '<path d="M16.3 4.9a2.3 2.3 0 0 1 3.3 3.3L9 18.8l-4.3 1 1-4.3 10.6-10.6Z"/>',
  trash: '<path d="M4.5 6.5h15M9.5 6.5V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v1.5"/><path d="M6.5 6.5 7.4 19a1.6 1.6 0 0 0 1.6 1.5h6a1.6 1.6 0 0 0 1.6-1.5l.9-12.5"/>',
  umbrella: '<path d="M12 12.5V19a2 2 0 0 0 4 0"/><path d="M3.5 12.5a8.5 8.5 0 0 1 17 0Z"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>',
  walk: '<path d="M5 7v6a4 4 0 0 0 4 4h8"/><path d="m14 14 3 3-3 3"/>',
  drag: '<circle cx="9" cy="6" r="1.3"/><circle cx="15" cy="6" r="1.3"/><circle cx="9" cy="12" r="1.3"/><circle cx="15" cy="12" r="1.3"/><circle cx="9" cy="18" r="1.3"/><circle cx="15" cy="18" r="1.3"/>',
  more: '<circle cx="12" cy="5.5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="18.5" r="1.7"/>',
  wand: '<path d="m4 20 10-10"/><path d="m14 10 2-2"/><path d="M17 3.5v3M15.5 5h3M19.5 9.5v2M18.5 10.5h2M10 3.5v2M9 4.5h2"/>',
  camera: '<path d="M4 8.6A1.6 1.6 0 0 1 5.6 7h2.2l1.4-2h5.6l1.4 2h2.2A1.6 1.6 0 0 1 20 8.6v9.8A1.6 1.6 0 0 1 18.4 20H5.6A1.6 1.6 0 0 1 4 18.4Z"/><circle cx="12" cy="13" r="3.4"/>',
  plane: '<path d="M10.5 13.5 4 12l-1-2.5 8 .5 4-5.5c.7-.9 2.3-1 2.9-.4.6.6.5 2.2-.4 2.9L12 11l.5 8-2.5-1Z"/>',
  wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="4" y="8" width="16" height="11" rx="2.5"/><path d="M16 13.5h1.5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.3 2.4 3.4 5.2 3.4 8.5s-1.1 6.1-3.4 8.5c-2.3-2.4-3.4-5.2-3.4-8.5S9.7 5.9 12 3.5Z"/>',
  google: '<path fill="currentColor" stroke="none" d="M12 4.8a7.2 7.2 0 1 0 6.9 9.3h-6.9v-3.6h10.6c.1.6.2 1.2.2 1.9 0 6.1-4.1 10.4-10.8 10.4A10.8 10.8 0 1 1 12 1.2c2.9 0 5.3 1.1 7.1 2.8l-2.9 2.8A6.9 6.9 0 0 0 12 4.8Z"/>',
  // ── категорії місць ──
  landmark: '<path d="M4 20V9.5L12 4l8 5.5V20"/><path d="M9 20v-5h6v5"/>',
  museum: '<path d="M3.5 9.5 12 5l8.5 4.5"/><path d="M6 10.5V18M10 10.5V18M14 10.5V18M18 10.5V18M3.5 20h17"/>',
  restaurant: '<path d="M7 3v8a2.5 2.5 0 0 0 5 0V3"/><path d="M9.5 11v10"/><path d="M17.5 3c-1.4 1.4-2 3.3-2 5.5s.6 3.4 2 3.4V21"/>',
  hotel: '<path d="M4 19v-9.5A1.5 1.5 0 0 1 5.5 8h13A1.5 1.5 0 0 1 20 9.5V19"/><path d="M4 15h16M8.5 8V5.5h7V8"/>',
  cafe: '<path d="M5 9h11v5.5A4.5 4.5 0 0 1 11.5 19h-2A4.5 4.5 0 0 1 5 14.5Z"/><path d="M16 10.5h1.2a2.3 2.3 0 0 1 0 4.6H16"/><path d="M8.5 3.5v2.5M12 3.5v2.5"/>',
  bar: '<path d="M5 4.5h14l-7 8Z"/><path d="M12 12.5V20M8 20h8"/>',
  park: '<path d="M12 3.5 6.5 11h3L6 15.5h12L14.5 11h3Z"/><path d="M12 15.5V20.5"/>',
  beach: '<path d="M4 18.5c2.7-1.4 5.3-1.4 8 0s5.3 1.4 8 0"/><path d="M12.5 15 9 5.5"/><path d="M4.5 8.5C6.5 4.6 11.4 3.5 15 5.4L4.5 8.5Z"/>',
  shop: '<path d="M5 8h14l-1.2 11a1.6 1.6 0 0 1-1.6 1.5H7.8A1.6 1.6 0 0 1 6.2 19Z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>',
  place: '<circle cx="12" cy="12" r="2.8"/><circle cx="12" cy="12" r="8.5"/>',
} as const;

export type IconName = keyof typeof ICONS;

/** Іконка для категорії місця з каталогу (HOTEL, MUSEUM, …). */
export function categoryIcon(category: string | null | undefined): IconName {
  const m: Record<string, IconName> = {
    HOTEL: 'hotel', RESTAURANT: 'restaurant', CAFE: 'cafe', BAR: 'bar', MUSEUM: 'museum',
    ATTRACTION: 'landmark', PARK: 'park', BEACH: 'beach', SHOP: 'shop',
  };
  return (category && m[category]) || 'place';
}

@Component({
  selector: 'app-icon',
  template: '',
  host: { class: 'ic', 'aria-hidden': 'true', '[innerHTML]': 'svg()' },
  styles: [`:host { display: inline-flex; flex: none; line-height: 0; } :host ::ng-deep svg { display: block; }`],
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly size = input(18);
  readonly stroke = input(1.7);
  private sanitizer = inject(DomSanitizer);

  protected svg = computed<SafeHtml>(() => {
    const s = this.size();
    return this.sanitizer.bypassSecurityTrustHtml(
      `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" ` +
        `stroke-width="${this.stroke()}" stroke-linecap="round" stroke-linejoin="round">${ICONS[this.name()]}</svg>`,
    );
  });
}
