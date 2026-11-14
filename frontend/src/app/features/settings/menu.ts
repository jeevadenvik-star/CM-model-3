
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input
} from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';

interface Item {
  label: string;
  path: string;
}

/** Reusable coffee-themed menu screen. */
@Component({
  selector: 'app-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,

  template: `
    <section class="menu-screen">

      <!-- HEADER -->
      <header class="menu-header">

        <div class="header-brand">
          <div class="brand-icon">☕</div>

          <div class="brand-details">
            <span class="eyebrow">GEMINI AUTOMATIC COFFEE MACHINE</span>
            <h1>{{ title() }}</h1>
            <p>Manage your machine configuration</p>
          </div>
        </div>

        <div class="header-label">
          <span class="status-dot"></span>
          SYSTEM CONTROL
        </div>

      </header>

      <!-- MENU CONTENT -->
      <main class="menu-content">

        <div class="section-heading">
          <div>
            <span class="section-eyebrow">CONFIGURATION</span>
            <h2>Select an option</h2>
          </div>

          <span class="item-count">
            {{ items().length }} OPTIONS
          </span>
        </div>

        <div class="menu-grid">

          @for (i of items(); track i.path; let index = $index) {

            <button
              class="menu-card"
              type="button"
              (click)="go(i.path)"
            >

              <div class="card-icon">
                {{ iconFor(i.label) }}
              </div>

              <div class="card-details">
                <strong>{{ i.label }}</strong>
                <span>Configure settings</span>
              </div>

              <span class="card-arrow">›</span>

            </button>

          }

        </div>

      </main>

      <!-- FOOTER -->
      <footer class="menu-footer">

        <button
          class="footer-button"
          type="button"
          (click)="go(back())"
        >
          <span class="footer-icon">←</span>
          Back
        </button>

        <span class="footer-brand">
          GEMINI <span>•</span> COFFEE SYSTEM
        </span>

        <button
          class="footer-button home-button"
          type="button"
          (click)="home()"
        >
          <span class="footer-icon">⌂</span>
          Home
        </button>

      </footer>

    </section>
  `,

  styles: [`

    :host {
      display: block;
      width: 100%;
      height: 100%;
    }

    * {
      box-sizing: border-box;
    }

    .menu-screen {
      width: 100%;
      height: 100vh;
      min-height: 0;
      padding: 17px 25px 12px;

      display: flex;
      flex-direction: column;
      gap: 17px;

      overflow: hidden;

      color: #fff8ef;
      background:
        radial-gradient(circle at 85% 0%, #69452c 0%, transparent 38%),
        linear-gradient(135deg, #21150f, #382419 65%, #24170f);

      font-family: "Segoe UI", Arial, sans-serif;
    }

    /* HEADER */

    .menu-header {
      min-height: 82px;
      display: flex;
      align-items: center;
      justify-content: space-between;

      padding: 0 5px 12px;
      border-bottom: 1px solid #ffffff20;
    }

    .header-brand {
      display: flex;
      align-items: center;
      gap: 13px;
    }

    .brand-icon {
      width: 49px;
      height: 49px;
      display: grid;
      place-items: center;

      border-radius: 14px;
      background: linear-gradient(145deg, #e4a66c, #9c6035);

      font-size: 27px;
      box-shadow: 0 4px 15px #0005;
    }

    .eyebrow {
      color: #d49a68;
      font-size: 9px;
      font-weight: 850;
      letter-spacing: 1.5px;
    }

    .brand-details h1 {
      margin: 3px 0;
      color: #fff8ef;
      font-size: 23px;
      font-weight: 850;
    }

    .brand-details p {
      margin: 0;
      color: #c8ad97;
      font-size: 11px;
    }

    .header-label {
      display: flex;
      align-items: center;
      gap: 8px;

      color: #d8b99e;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 1px;
    }

    .status-dot {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: #65d69a;
      box-shadow: 0 0 9px #65d69a;
    }

    /* CONTENT */

    .menu-content {
      flex: 1;
      min-height: 0;

      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .section-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .section-eyebrow {
      color: #d49a68;
      font-size: 9px;
      font-weight: 850;
      letter-spacing: 1.5px;
    }

    .section-heading h2 {
      margin: 3px 0 0;
      color: #fff6eb;
      font-size: 19px;
      font-weight: 800;
    }

    .item-count {
      padding: 7px 12px;
      border: 1px solid #d58b4d55;
      border-radius: 20px;
      background: #ffffff0b;
      color: #e5bd99;
      font-size: 9px;
      font-weight: 800;
      letter-spacing: 1px;
    }

    /* SETTING CARDS */

    .menu-grid {
      flex: 1;
      min-height: 0;

      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      grid-auto-rows: minmax(85px, 1fr);
      gap: 13px;
      align-content: start;
    }

    .menu-card {
      min-width: 0;
      min-height: 85px;
      padding: 12px 15px;

      display: flex;
      align-items: center;
      gap: 12px;

      border: 1px solid #d58b4d50;
      border-radius: 14px;

      background: linear-gradient(135deg, #67432c, #432819);
      color: #fff8ef;

      text-align: left;
      cursor: pointer;

      box-shadow: 0 4px 12px #0002;
      transition: transform 0.2s ease, background 0.2s ease;
    }

    .menu-card:hover {
      background: linear-gradient(135deg, #805638, #563522);
      border-color: #e4a66c;
    }

    .menu-card:active {
      transform: scale(0.97);
    }

    .card-icon {
      width: 45px;
      height: 45px;
      flex-shrink: 0;

      display: grid;
      place-items: center;

      border: 1px solid #ffffff18;
      border-radius: 12px;
      background: #ffffff12;

      font-size: 23px;
    }

    .card-details {
      flex: 1;
      min-width: 0;

      display: flex;
      flex-direction: column;
      gap: 5px;
    }

    .card-details strong {
      overflow: hidden;
      color: #fff8ef;
      font-size: 13px;
      font-weight: 800;
      text-overflow: ellipsis;
    }

    .card-details span {
      color: #d8bda5;
      font-size: 10px;
    }

    .card-arrow {
      color: #e4b68b;
      font-size: 27px;
      font-weight: 400;
    }

    /* FOOTER */

    .menu-footer {
      min-height: 54px;
      display: flex;
      align-items: center;
      justify-content: space-between;

      border-top: 1px solid #ffffff20;
      padding-top: 9px;
    }

    .footer-button {
      min-width: 115px;
      min-height: 44px;
      padding: 0 15px;

      display: flex;
      align-items: center;
      justify-content: center;
      gap: 9px;

      border: 1px solid #d58b4d70;
      border-radius: 11px;

      background: linear-gradient(135deg, #67432c, #432819);
      color: #fff8ef;

      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
    }

    .footer-button:active {
      transform: scale(0.96);
    }

    .footer-icon {
      font-size: 20px;
    }

    .footer-brand {
      color: #a98b73;
      font-size: 9px;
      font-weight: 800;
      letter-spacing: 1.3px;
    }

    .footer-brand span {
      color: #d58b4d;
    }

    /* RESPONSIVE */

    @media (max-width: 850px) {
      .menu-screen {
        padding: 12px;
        gap: 12px;
      }

      .menu-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 9px;
      }

      .menu-card {
        padding: 9px;
      }

      .card-details strong {
        font-size: 11px;
      }
    }

    @media (max-height: 650px) {
      .menu-screen {
        padding-top: 10px;
        gap: 10px;
      }

      .menu-header {
        min-height: 65px;
      }

      .menu-card {
        min-height: 75px;
      }

      .card-icon {
        width: 39px;
        height: 39px;
      }

      .menu-grid {
        gap: 9px;
      }
    }

  `]
})
export class Menu {

  readonly title = input.required<string>();
  readonly items = input.required<Item[]>();
  readonly back = input.required<string>();

  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  protected go(path: string): void {
    void this.router.navigateByUrl(path);
  }

  protected async home(): Promise<void> {
    await this.auth.logout();
    void this.router.navigateByUrl('/');
  }

  protected iconFor(label: string): string {
    const value = label.toLowerCase();

    if (value.includes('coffee')) return '☕';
    if (value.includes('milk')) return '🥛';
    if (value.includes('water')) return '💧';
    if (value.includes('factory')) return '⚙️';
    if (value.includes('maintenance')) return '🛠️';
    if (value.includes('general')) return '🔧';
    if (value.includes('time')) return '🕒';
    if (value.includes('temp')) return '🌡️';

    return '⚙️';
  }
}
