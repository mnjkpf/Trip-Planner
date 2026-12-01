import { AfterViewInit, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { AuthService } from '../core/auth.service';
import { DraftService } from '../core/draft.service';
import { GoogleAuthService } from '../core/google-auth.service';
import { LangService } from '../core/lang.service';
import { Icon } from '../core/icon';
import { AuthPoster } from './auth-poster';

@Component({
  selector: 'app-register',
  imports: [FormsModule, RouterLink, TranslatePipe, Icon, AuthPoster],
  template: `
    <div class="auth-split">
      <app-auth-poster />
      <section class="auth-form">
        <div class="auth-inner">
          <div class="kicker">{{ (drafts.hasDraft() ? 'auth.claim_kicker' : 'auth.register_subtitle') | translate }}</div>
          <h1>{{ (drafts.hasDraft() ? 'auth.claim_title' : 'auth.register_title') | translate }}</h1>
          @if (drafts.hasDraft()) { <p class="auth-sub">{{ 'auth.claim_subtitle' | translate }}</p> }
          <form (ngSubmit)="submit()" #f="ngForm">
            <div class="field">
              <label for="reg-name">{{ 'auth.name' | translate }}</label>
              <input id="reg-name" name="displayName" [(ngModel)]="displayName" required autocomplete="name" />
            </div>
            <div class="field">
              <label for="reg-email">{{ 'auth.email' | translate }}</label>
              <input id="reg-email" type="email" name="email" [(ngModel)]="email" required autocomplete="email"
                     placeholder="you@example.com" />
            </div>
            <div class="field">
              <label for="reg-password">{{ 'auth.password' | translate }}</label>
              <input id="reg-password" type="password" name="password" [(ngModel)]="password" required minlength="8"
                     autocomplete="new-password" [placeholder]="'auth.password_min' | translate" />
            </div>
            @if (error()) { <p class="error">{{ error()! | translate }}</p> }
            <button class="btn btn-primary btn-lg btn-block" type="submit" [disabled]="loading() || f.invalid">
              {{ loading()
                ? ('common.sending' | translate)
                : ((drafts.hasDraft() ? 'auth.claim_btn' : 'auth.register_btn') | translate) }}
            </button>
          </form>
          @if (google.enabled()) {
            <div class="oauth-split">{{ 'auth.or' | translate }}</div>
            <div #googleBtn class="oauth-btn"></div>
            @if (googleErr()) { <p class="error">{{ googleErr()! | translate }}</p> }
          }
          <p class="auth-foot">{{ 'auth.have_account' | translate }}
            <a routerLink="/login">{{ 'auth.login_link' | translate }}</a>
          </p>
          <div class="guest-box">
            <p>{{ 'auth.guest_box' | translate }}</p>
            <a routerLink="/places">{{ 'auth.browse_as_guest' | translate }}<app-icon name="chevron-right" [size]="15" [stroke]="2" /></a>
          </div>
        </div>
      </section>
    </div>
  `,
  styles: [`
    :host { display: flex; flex: 1; min-width: 0; }
  `],
})
export class Register implements AfterViewInit {
  protected auth = inject(AuthService);
  private router = inject(Router);
  protected drafts = inject(DraftService);
  protected google = inject(GoogleAuthService);
  private lang = inject(LangService);
  private googleBtn = viewChild<ElementRef<HTMLDivElement>>('googleBtn');
  googleErr = signal<string | null>(null);

  async ngAfterViewInit(): Promise<void> {
    const host = this.googleBtn()?.nativeElement;
    if (!host || !this.google.enabled()) return;
    try {
      await this.google.renderButton(host, (idToken) => this.onGoogle(idToken), this.lang.current());
    } catch {
      this.googleErr.set('auth.google_load_error');
    }
  }

  private onGoogle(idToken: string): void {
    this.googleErr.set(null);
    this.auth.loginWithGoogle(idToken).subscribe({
      next: () => this.afterAuth(),
      error: () => this.googleErr.set('auth.google_error'),
    });
  }
  displayName = '';
  email = '';
  password = '';
  error = signal<string | null>(null);
  loading = signal(false);

  submit() {
    this.loading.set(true);
    this.error.set(null);
    this.auth.register(this.email, this.password, this.displayName).subscribe({
      next: () => this.afterAuth(),
      error: () => {
        this.error.set('auth.register_error');
        this.loading.set(false);
      },
    });
  }

  /**
   * Куди вести після входу. Якщо людина прийшла сюди саме щоб зберегти
   * спланований маршрут — повертаємо її до нього, а не в порожній список.
   */
  private afterAuth(): void {
    this.router.navigate([this.drafts.hasDraft() ? '/preview' : '/trips']);
  }
}
