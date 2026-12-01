import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Icon } from '../core/icon';

/** Ліва половина сторінок входу й реєстрації: бренд, обіцянка і мапа-ілюстрація. */
@Component({
  selector: 'app-auth-poster',
  imports: [RouterLink, TranslatePipe, Icon],
  template: `
    <svg class="ap-art" viewBox="0 0 560 860" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="560" height="860" fill="#1a1428" />
      <g stroke="#241c3a" stroke-width="1.4">
        <path d="M-10 160H570M-10 320H570M-10 480H570M-10 640H570M120-10V870M290-10V870M450-10V870" />
      </g>
      <ellipse cx="430" cy="610" rx="130" ry="86" fill="#1c2a28" />
      <path d="M-20 700C110 660 200 760 330 720 450 684 520 760 600 730V880H-20Z" fill="#161e28" />
      <path d="M92 236 214 300 196 452 330 520 300 664" fill="none" stroke="#8b6cf6" stroke-opacity=".2"
            stroke-width="16" stroke-linecap="round" stroke-linejoin="round" />
      <path class="ap-route" d="M92 236 214 300 196 452 330 520 300 664" fill="none" stroke="#8b6cf6"
            stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1 9" />
      <g fill="#8b6cf6">
        <circle cx="92" cy="236" r="6.5" /><circle cx="214" cy="300" r="6.5" />
        <circle cx="196" cy="452" r="6.5" /><circle cx="330" cy="520" r="6.5" />
      </g>
      <circle cx="300" cy="664" r="8" fill="#4fb3a5" />
    </svg>

    <a class="ap-brand" routerLink="/">
      <span class="logo-tile lg"><app-icon name="compass" [size]="21" [stroke]="1.9" /></span>
      <span class="brand-name">Waylo</span>
    </a>

    <div class="ap-copy">
      <h2>{{ 'auth.poster_title' | translate }}</h2>
      <p>{{ 'auth.poster_desc' | translate }}</p>
    </div>

    <ul class="ap-feats">
      @for (k of feats; track k) {
        <li><span class="ap-check"><app-icon name="check" [size]="13" [stroke]="2.6" /></span>{{ k | translate }}</li>
      }
    </ul>
  `,
  host: { class: 'auth-poster' },
})
export class AuthPoster {
  readonly feats = ['auth.feat_route', 'auth.feat_budget', 'auth.feat_share'];
}
