import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal
} from '@angular/core';
import { Router } from '@angular/router';

import { StoreService } from '../../core/store.service';

type FactorySectionId =
  | 'coffee'
  | 'black_coffee'
  | 'milk'
  | 'hot_water'
  | 'temperature'
  | 'timing'
  | 'general'
  | 'all';

interface FactorySection {
  id: FactorySectionId;
  icon: string;
  title: string;
  description: string;
  details: string[];
}

@Component({
  selector: 'app-factory-reset',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,

  template: `
    <main class="factory-page">
      <header class="gemini-header">
        <div class="gemini-brand">
          <span class="icon-tile brand-icon" aria-hidden="true">☕</span>
          <div class="brand-details">
            <h1>GEMINI</h1>
            <span>AUTOMATIC COFFEE MACHINE</span>
          </div>
        </div>

        <div class="header-clock">
          <strong>{{ timeText() }}</strong>
          <span>{{ dateText() }}</span>
        </div>

        <div class="header-right">
          <span
            class="machine-status"
            [class.online]="store.controllerOnline()"
            [class.offline]="!store.controllerOnline()">
            <span class="status-dot" aria-hidden="true"></span>
            {{ store.controllerOnline() ? 'CONNECTED' : 'DISCONNECTED' }}
          </span>
          <span class="header-label">FACTORY CONTROL</span>
        </div>
      </header>

      <div class="factory-content">
        <div class="page-heading">
          <div class="heading-left">
            <span class="icon-tile" aria-hidden="true">🏭</span>
            <div>
              <span class="eyebrow">SYSTEM CONFIGURATION</span>
              <h2>Factory Settings</h2>
              <p>Review the machine settings included in a factory reset.</p>
            </div>
          </div>
          <span class="section-count">{{ sections.length }} SECTIONS</span>
        </div>

        <section class="panel protection-panel" aria-labelledby="protection-title">
          <span class="icon-tile" aria-hidden="true">🔒</span>
          <div class="panel-copy">
            <h3 id="protection-title">Factory Reset Protection</h3>
            <p>
              Reset previews are available. Applying a reset requires verified
              factory defaults and a connected reset endpoint.
            </p>
          </div>
          <span class="preview-badge">PREVIEW ONLY</span>
        </section>

        <section aria-labelledby="categories-title">
          <div class="section-heading">
            <h3 id="categories-title">Restore Factory Defaults</h3>
            <span>Select a category to review</span>
          </div>

          <div class="reset-grid">
            @for (section of sections; track section.id) {
              <article class="panel reset-card">
                <div class="card-heading">
                  <span class="icon-tile" aria-hidden="true">
                    {{ section.icon }}
                  </span>
                  <h4>{{ section.title }}</h4>
                </div>

                <p>{{ section.description }}</p>

                <ul class="parameter-tags" aria-label="Settings included">
                  @for (detail of section.details; track detail) {
                    <li>{{ detail }}</li>
                  }
                </ul>

                <button
                  class="review-button"
                  type="button"
                  [attr.aria-label]="'Review factory reset for ' + section.title"
                  (click)="openConfirmation(section, previewDialog)">
                  ↻ Review Reset
                </button>
              </article>
            }
          </div>
        </section>

        <section class="panel full-reset-panel" aria-labelledby="full-reset-title">
          <div class="heading-left">
            <span class="icon-tile warning-icon" aria-hidden="true">⚠</span>
            <div>
              <h3 id="full-reset-title">Restore All Factory Settings</h3>
              <p>Review all configuration categories together.</p>
            </div>
          </div>

          <button
            class="full-reset-button"
            type="button"
            (click)="openConfirmation(restoreAllSection, previewDialog)">
            ↻ Review Full Reset
          </button>
        </section>

        <section class="panel information-panel" aria-labelledby="information-title">
          <h3 id="information-title">Factory Reset Information</h3>
          <ul class="information-list">
            <li>You can review each configuration category independently.</li>
            <li>The backend must supply the verified factory values.</li>
            <li>The intended reset scope excludes sales and maintenance history.</li>
            <li>Applying a reset requires controller validation.</li>
          </ul>
        </section>
      </div>

      <footer class="menu-footer">
        <button type="button" (click)="back()">← Back</button>
        <span>GEMINI • COFFEE SYSTEM</span>
        <button type="button" (click)="home()">⌂ Home</button>
      </footer>

      <dialog
        #previewDialog
        class="preview-dialog"
        aria-labelledby="reset-dialog-title"
        aria-describedby="reset-dialog-description"
        (close)="selectedSection.set(null)"
        (click)="onDialogClick($event, previewDialog)">

        <div class="dialog-content">
          <div class="dialog-heading">
            <div>
              <span class="eyebrow">FACTORY RESET PREVIEW</span>
              <h2 id="reset-dialog-title">{{ selectedSection()?.title }}</h2>
            </div>

            <button
              type="button"
              class="close-button"
              aria-label="Close reset preview"
              autofocus
              (click)="previewDialog.close()">
              ×
            </button>
          </div>

          <p id="reset-dialog-description">
            {{ selectedSection()?.description }}
          </p>

          @if (selectedSection(); as selected) {
            <div class="dialog-details">
              <h3>Settings included</h3>
              <ul>
                @for (detail of selected.details; track detail) {
                  <li>{{ detail }}</li>
                }
              </ul>
            </div>
          }

          <p class="dialog-note">
            This preview is read-only. Factory reset is unavailable until the
            backend reset endpoint and its default values are verified.
          </p>

          <div class="dialog-actions">
            <button type="button" (click)="previewDialog.close()">Close</button>
            <button type="button" disabled>🔒 Reset Unavailable</button>
          </div>
        </div>
      </dialog>
    </main>
  `,

  styles: [`
    :host {
      position: fixed;
      inset: 0;
      display: block;
      overflow: hidden;
      color-scheme: light;
    }

    *, *::before, *::after {
      box-sizing: border-box;
    }

    .factory-page {
      --ink: #20242a;
      --muted: #46515c;
      --edge: #828c96;
      --line: #c8cfd5;
      --soft: #f5f7f8;
      --raised: 0 2px 0 #68727d, 0 4px 7px rgba(28, 38, 48, .24);

      display: flex;
      flex-direction: column;
      gap: 9px;
      width: 100%;
      height: 100%;
      min-height: 0;
      padding: 9px 12px 8px;
      overflow: hidden;
      background: white;
      color: var(--ink);
      font: 14px/1.4 "Segoe UI", Arial, sans-serif;
    }

    .gemini-header, .panel, button, .preview-dialog {
      border: 2px solid var(--edge);
      border-radius: 12px;
      background: white;
      color: var(--ink);
      box-shadow: var(--raised);
    }

    h1, h2, h3, h4, p, ul {
      margin: 0;
    }

    h1, h2, h3, h4 {
      font-weight: 800;
      line-height: 1.18;
    }

    h2 { font-size: 23px; }
    h3 { font-size: 18px; }
    h4 { font-size: 16px; }

    p {
      margin-top: 4px;
      color: var(--muted);
      overflow-wrap: anywhere;
    }

    button {
      min-width: 60px;
      min-height: 60px;
      padding: 8px 15px;
      font: inherit;
      font-weight: 750;
      line-height: 1.2;
      cursor: pointer;
      touch-action: manipulation;
    }

    @media (hover: hover) {
      button:hover:not(:disabled) {
        border-color: #616d78;
        background: var(--soft);
      }
    }

    button:active:not(:disabled) {
      transform: translateY(1px);
      box-shadow: 0 1px 0 #68727d;
    }

    button:focus-visible {
      outline: 3px solid #2565a0;
      outline-offset: 2px;
    }

    button:disabled {
      background: var(--soft);
      color: #58626d;
      border-color: #a9b1b8;
      box-shadow: none;
      cursor: not-allowed;
    }

    /* Header */

    .gemini-header {
      flex: none;
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      align-items: center;
      gap: 10px;
      min-height: 62px;
      padding: 6px 12px;
    }

    .gemini-brand, .heading-left, .header-right,
    .card-heading, .protection-panel {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }

    .icon-tile {
      display: grid;
      flex: none;
      width: 42px;
      height: 42px;
      place-items: center;
      border: 1px solid var(--line);
      border-radius: 11px;
      background: var(--soft);
      font-size: 22px;
      line-height: 1;
    }

    .brand-icon { background: #f6efe9; }

    .brand-details, .header-clock {
      display: grid;
      gap: 2px;
    }

    .brand-details h1 {
      color: #38251c;
      -webkit-text-fill-color: currentColor;
      font-size: 21px;
      letter-spacing: 1.5px;
    }

    .brand-details span, .eyebrow, .menu-footer > span {
      color: var(--muted);
      font-size: 11px;
      font-weight: 750;
      letter-spacing: .7px;
    }

    .header-clock {
      text-align: center;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }

    .header-clock strong { font-size: 19px; }
    .header-clock span { color: var(--muted); font-size: 12px; }

    .header-right {
      justify-self: end;
      gap: 8px;
    }

    .machine-status, .header-label, .section-count, .preview-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 9px;
      border: 1px solid var(--line);
      border-radius: 16px;
      background: var(--soft);
      color: var(--muted);
      font-size: 11px;
      font-weight: 800;
      white-space: nowrap;
    }

    .machine-status.online {
      border-color: #b4d4bd;
      background: #eef8f1;
      color: #175e39;
    }

    .machine-status.offline {
      border-color: #e5bebf;
      background: #fff1f1;
      color: #982e32;
    }

    .status-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: currentColor;
    }

    /* Scrollable content */

    .factory-content {
      flex: 1 1 0;
      min-height: 0;
      min-width: 0;
      padding: 4px 7px 14px;
      overflow-y: auto;
      scrollbar-width: thin;
      scrollbar-color: #8b969f transparent;
    }

    .page-heading, .section-heading, .full-reset-panel,
    .menu-footer, .dialog-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .page-heading, .section-heading { margin-bottom: 12px; }

    .eyebrow {
      display: block;
      margin-bottom: 3px;
    }

    .panel {
      min-width: 0;
      padding: 14px;
    }

    .protection-panel, .reset-grid, .full-reset-panel {
      margin-bottom: 16px;
    }

    .panel-copy {
      flex: 1;
      min-width: 0;
    }

    .preview-badge, .warning-icon {
      border-color: #d9bb81;
      background: #fff5df;
      color: #795000;
    }

    .section-heading > span {
      color: var(--muted);
      font-size: 13px;
    }

    .reset-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
    }

    .reset-card {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .reset-card p {
      margin: 0;
      font-size: 13px;
    }

    .parameter-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      padding: 0 0 2px;
      list-style: none;
    }

    .parameter-tags li {
      padding: 3px 7px;
      border: 1px solid var(--line);
      border-radius: 7px;
      background: var(--soft);
      color: var(--muted);
      font-size: 12px;
    }

    .review-button {
      width: 100%;
      margin-top: auto;
    }

    .full-reset-button {
      flex: none;
      border-color: #9a763c;
      color: #704900;
    }

    .information-list {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      column-gap: 32px;
      row-gap: 8px;
      margin-top: 10px;
      padding-left: 20px;
      color: var(--muted);
    }

    .menu-footer {
      flex: none;
      padding-top: 5px;
      border-top: 1px solid var(--line);
    }

    .menu-footer button { min-width: 115px; }

    /* Reset preview */

    .preview-dialog {
      width: min(480px, calc(100% - 24px));
      max-height: calc(100% - 24px);
      max-height: calc(100dvh - 24px);
      margin: auto;
      padding: 0;
      overflow-y: auto;
      font: inherit;
      box-shadow: 0 12px 36px rgba(28, 38, 48, .3);
    }

    .preview-dialog::backdrop {
      background: rgba(25, 32, 40, .48);
    }

    .dialog-content {
      display: grid;
      gap: 14px;
      padding: 18px;
    }

    .dialog-content p { margin: 0; }
    .dialog-heading h2 { font-size: 20px; }

    .close-button {
      flex: none;
      width: 60px;
      padding: 4px;
      font-size: 24px;
    }

    .dialog-details, .dialog-note {
      padding: 12px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--soft);
    }

    .dialog-details h3 { font-size: 15px; }

    .dialog-details ul {
      display: grid;
      gap: 5px;
      margin-top: 8px;
      padding-left: 20px;
    }

    .dialog-note {
      background: #fff8e9;
      border-color: #d9bb81;
      color: #704900;
    }

    .dialog-actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }

    @media (max-width: 850px) {
      .reset-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .header-label { display: none; }
    }

    @media (max-width: 600px) {
      .factory-page { padding: 6px; }

      .gemini-header {
        grid-template-columns: minmax(0, 1fr) auto;
      }

      .header-right {
        grid-column: 1 / -1;
        justify-self: start;
      }

      .section-count, .section-heading > span { display: none; }
      .protection-panel { flex-wrap: wrap; }
      .full-reset-panel { flex-direction: column; align-items: stretch; }
      .information-list { grid-template-columns: 1fr; }
      .menu-footer button { min-width: 95px; }
    }

    @media (max-width: 440px) {
      .reset-grid { grid-template-columns: 1fr; }
      .menu-footer > span { display: none; }
      .dialog-content { padding: 12px; }
    }
  `]
})
export class FactoryReset {
  protected readonly store = inject(StoreService);

  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly currentTime = signal(new Date());

  readonly timeText = computed(() =>
    this.currentTime().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    })
  );

  readonly dateText = computed(() =>
    this.currentTime().toLocaleDateString('en-IN', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })
  );

  readonly selectedSection = signal<FactorySection | null>(null);

  readonly sections: FactorySection[] = [
    {
      id: 'coffee',
      icon: '☕',
      title: 'Coffee Settings',
      description: 'Standard coffee preparation parameters.',
      details: ['Coffee quantity', 'Strength ratio', 'Preparation settings']
    },
    {
      id: 'black_coffee',
      icon: '🫘',
      title: 'Black Coffee',
      description: 'Black coffee preparation parameters.',
      details: ['Decoction strength', 'Coffee quantity', 'Brewing settings']
    },
    {
      id: 'milk',
      icon: '🥛',
      title: 'Milk Settings',
      description: 'Milk preparation and dispensing settings.',
      details: ['Milk quantity', 'Milk temperature', 'Milk timing']
    },
    {
      id: 'hot_water',
      icon: '💧',
      title: 'Hot Water',
      description: 'Hot water preparation and dispensing settings.',
      details: ['Water quantity', 'Water temperature', 'Dispensing duration']
    },
    {
      id: 'temperature',
      icon: '🌡️',
      title: 'Temperature',
      description: 'Machine temperature limits and thermal settings.',
      details: ['Minimum limits', 'Maximum limits', 'Thermal parameters']
    },
    {
      id: 'timing',
      icon: '⏱️',
      title: 'Timing Settings',
      description: 'Dispensing times for machine operations.',
      details: ['Coffee timing', 'Milk timing', 'Water timing']
    },
    {
      id: 'general',
      icon: '⚙️',
      title: 'General Settings',
      description: 'Display and system preferences.',
      details: ['Display brightness', 'Screen timeout', 'Standby configuration']
    }
  ];

  readonly restoreAllSection: FactorySection = {
    id: 'all',
    icon: '🏭',
    title: 'Restore All Factory Settings',
    description: 'This preview includes all seven configuration categories.',
    details: this.sections.map(section => section.title)
  };

  constructor() {
    const clock = setInterval(() => this.currentTime.set(new Date()), 1000);
    this.destroyRef.onDestroy(() => clearInterval(clock));
  }

  protected openConfirmation(
    section: FactorySection,
    dialog: HTMLDialogElement
  ): void {
    this.selectedSection.set(section);
    dialog.showModal();
  }

  protected onDialogClick(event: MouseEvent, dialog: HTMLDialogElement): void {
    // The content wrapper fills the dialog. Backdrop clicks target the dialog.
    if (event.target === dialog) {
      dialog.close();
    }
  }

  protected back(): void {
    void this.router.navigateByUrl('/settings');
  }

  protected home(): void {
    void this.router.navigateByUrl('/');
  }
}