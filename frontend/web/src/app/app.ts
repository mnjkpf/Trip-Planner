import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { filter, map, startWith } from 'rxjs';
import { AuthService } from './core/auth.service';
import { Icon } from './core/icon';
import { DraftService } from './core/draft.service';
import { LangService } from './core/lang.service';
import { UserService } from './core/user.service';
import { WishlistService } from './core/wishlist.service';

/** Сторінки, що показуються на весь екран — без сайдбара. */
const STANDALONE_PREFIXES = ['/login', '/register'];

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TranslatePipe, Icon],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected auth = inject(AuthService);
  protected wishlist = inject(WishlistService);
  protected drafts = inject(DraftService);
  protected lang = inject(LangService);
  private users = inject(UserService);
  private router = inject(Router);

  /** Імʼя для картки користувача в сайдбарі; email — запасний варіант. */
  protected displayName = signal<string | null>(null);
  protected initials = computed(() => initialsOf(this.displayName()));

  /** Поточний URL як сигнал — щоб шаблон знав, чи малювати оболонку. */
  private url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** Логін/реєстрація та друк — на весь екран; решта — в оболонці з сайдбаром. */
  protected standalone = computed(() => {
    const path = this.url().split('?')[0];
    return STANDALONE_PREFIXES.some((p) => path.startsWith(p)) || path.endsWith('/print');
  });

  constructor() {
    // як тільки користувач залогінений — тягнемо вішліст для лічильника в сайдбарі
    effect(() => {
      if (this.auth.isLoggedIn()) {
        this.wishlist.load();
        // після логіну підтягуємо збережену мову користувача з бекенду
        this.users.me().subscribe({
          next: (u) => {
            this.displayName.set(u.displayName?.trim() || u.email);
            if (u.preferredLanguage && u.preferredLanguage !== this.lang.current()) {
              this.lang.use(u.preferredLanguage);
            }
          },
          error: () => { /* профіль не критичний для роботи */ },
        });
      }
    });
  }

  onLangChange(ev: Event): void {
    const code = (ev.target as HTMLSelectElement).value;
    this.lang.use(code);
  }

  logout(): void {
    this.auth.logout();
    this.displayName.set(null);
    this.router.navigate(['/places']);
  }
}

/** «Роман Нікул» → «РН», «roman@x.com» → «RO». */
function initialsOf(name: string | null): string {
  if (!name) return 'W';
  const words = name.split('@')[0].split(/[\s._-]+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return (words[0] ?? name).slice(0, 2).toUpperCase();
}
