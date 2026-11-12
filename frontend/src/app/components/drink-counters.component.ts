
import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SensorService } from '../core/services/sensor.service';

interface DrinkConfig {
  id: number;
  key: 'coffee' | 'black_coffee' | 'milk' | 'hot_water';
  name: string;
  category: string;
  color: string;
  glowColor: string;
  icon: string;
}

@Component({
  selector: 'app-drink-counters',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="card-container">
      <div class="section-header">
        <div class="header-left">
          <div class="icon-wrap">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M18 8h1a4 4 0 0 1 0 8h-1"/>
              <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/>
              <line x1="6" y1="1" x2="6" y2="4"/>
              <line x1="10" y1="1" x2="10" y2="4"/>
              <line x1="14" y1="1" x2="14" y2="4"/>
            </svg>
          </div>
          <div>
            <h3>Drink Dispense & Readiness Telemetry</h3>
            <p class="subtitle">Hardware flow meters, optical actuator monitors & beverage counters</p>
          </div>
        </div>

        <div class="header-actions">
          <div class="total-badge">
            <span class="label">Total Dispensed</span>
            <span class="count">{{ totalDispensed() }}</span>
          </div>

          <button class="reset-btn" (click)="onResetCounts()" [disabled]="isResetting()" title="Reset hardware beverage counts">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/>
              <path d="M21 3v5h-5"/>
              <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/>
              <path d="M8 16H3v5"/>
            </svg>
            {{ isResetting() ? 'Resetting...' : 'Reset Counts' }}
          </button>
        </div>
      </div>

      <div class="drinks-grid">
        @for (drink of drinks; track drink.key) {
          @let count = counts()[drink.key] || 0;
          @let isReady = ready()[drink.key];
          @let isDispensing = dispensing()[drink.key];
          @let share = totalDispensed() > 0 ? (count / totalDispensed()) * 100 : 0;

          <div
            class="drink-card"
            [class.is-dispensing]="isDispensing"
            [style.--drink-color]="drink.color"
            [style.--drink-glow]="drink.glowColor"
          >
            @if (isDispensing) {
              <div class="dispensing-pulse-banner">
                <span class="dispense-dot"></span>
                <span>DISPENSING IN PROGRESS...</span>
              </div>
            }

            <div class="drink-card-top">
              <div class="drink-icon-box">
                <span class="emoji-icon">{{ drink.icon }}</span>
              </div>

              <div class="status-indicators">
                @if (isReady === true) {
                  <span class="badge ready">
                    <span class="dot green"></span> Ready
                  </span>
                } @else if (isReady === false) {
                  <span class="badge not-ready">
                    <span class="dot yellow"></span> Heating
                  </span>
                } @else {
                  <span class="badge standby">
                    <span class="dot gray"></span> Standby
                  </span>
                }
              </div>
            </div>

            <div class="drink-info">
              <h4 class="drink-name">{{ drink.name }}</h4>
              <span class="drink-category">{{ drink.category }}</span>
            </div>

            <div class="metric-block">
              <div class="metric-top">
                <span class="metric-label">Dispense Count</span>
                <span class="metric-share">{{ share | number: '1.0-0' }}% share</span>
              </div>

              <div class="metric-val-row">
                <span class="big-count">{{ count }}</span>
                <span class="unit-text">servings</span>
              </div>

              <div class="ratio-bar">
                <div class="ratio-fill" [style.width.%]="share" [style.background]="drink.color"></div>
              </div>
            </div>

            <div class="card-footer-action">
              <button class="sim-btn" (click)="onSimulate(drink.id)" title="Simulate machine drink button press">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <polygon points="5 3 19 12 5 21 5 3"/>
                </svg>
                Simulate Button Press
              </button>
            </div>
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    /* Main Coffee Glass Container */
    .card-container {
      background: var(--glass-background, rgba(244, 126, 90, 0.477));
      border: 1px solid var(--border-bright, rgba(244, 163, 83, 0.85));
      border-radius: var(--radius-lg, 18px);
      padding: 24px;
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      box-shadow: var(--shadow-card, 0 8px 24px rgba(60, 30, 10, 0.16));
    }

    /* Section Header */
    .section-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 22px;
      padding-bottom: 16px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.4);
      flex-wrap: wrap;
      gap: 16px;
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .icon-wrap {
      width: 40px;
      height: 40px;
      border-radius: var(--radius-md);
      background: rgba(244, 163, 83, 0.3);
      color: var(--accent-navy);
      display: flex;
      align-items: center;
      justify-content: center;
      border: 1px solid rgba(255, 255, 255, 0.45);
      flex-shrink: 0;
    }

    h3 {
      font-size: 1.15rem;
      font-weight: 700;
      color: var(--text-main);
    }

    .subtitle {
      font-size: 0.82rem;
      color: var(--text-muted);
    }

    /* Header Actions */
    .header-actions {
      display: flex;
      align-items: center;
      gap: 14px;
      flex-wrap: wrap;
    }

    .total-badge {
      display: flex;
      align-items: center;
      gap: 8px;
      background: rgba(244, 163, 83, 0.3);
      border: 1px solid rgba(255, 255, 255, 0.45);
      padding: 6px 14px;
      border-radius: var(--radius-pill);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }

    .total-badge .label {
      font-size: 0.75rem;
      color: var(--text-muted);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    .total-badge .count {
      font-family: var(--font-mono);
      font-weight: 800;
      font-size: 0.95rem;
      color: var(--accent-navy);
    }

    /* Reset Button */
    .reset-btn {
      display: flex;
      align-items: center;
      gap: 6px;
      background: rgba(239, 68, 68, 0.13);
      color: #b91c1c;
      border: 1px solid rgba(239, 68, 68, 0.35);
      font-size: 0.78rem;
      font-weight: 600;
      padding: 7px 14px;
      border-radius: var(--radius-pill);
      transition: all 0.2s ease;
    }

    .reset-btn:hover:not(:disabled) {
      background: rgba(239, 68, 68, 0.25);
      color: #991b1b;
      border-color: rgba(239, 68, 68, 0.55);
    }

    .reset-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    /* Drink Cards Grid */
    .drinks-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 20px;
    }

    /* Individual Coffee Glass Cards */
    .drink-card {
      background: rgba(244, 126, 90, 0.38);
      border: 1px solid rgba(255, 255, 255, 0.42);
      border-radius: var(--radius-md);
      padding: 20px;
      display: flex;
      flex-direction: column;
      position: relative;
      overflow: hidden;
      transition: all 0.25s ease;
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      box-shadow: 0 4px 14px rgba(60, 30, 10, 0.1);
    }

    .drink-card:hover {
      background: rgba(244, 126, 90, 0.55);
      border-color: rgba(255, 255, 255, 0.8);
      transform: translateY(-2px);
      box-shadow: 0 8px 24px var(--drink-glow);
    }

    .drink-card.is-dispensing {
      border-color: var(--accent-cyan);
      box-shadow: 0 0 25px rgba(6, 182, 212, 0.35);
      animation: flashBorder 1.5s infinite;
    }

    @keyframes flashBorder {
      0%, 100% {
        border-color: var(--accent-cyan);
      }

      50% {
        border-color: rgba(6, 182, 212, 0.3);
      }
    }

    /* Dispensing Indicator */
    .dispensing-pulse-banner {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      background: linear-gradient(90deg, #0891b2, #06b6d4);
      color: #fff;
      font-size: 0.68rem;
      font-weight: 800;
      letter-spacing: 0.08em;
      padding: 4px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      z-index: 2;
    }

    .dispense-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #fff;
      animation: pulseSlow 1s infinite;
    }

    /* Drink Card Header */
    .drink-card-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 4px;
      margin-bottom: 14px;
      gap: 8px;
    }

    .drink-icon-box {
      width: 44px;
      height: 44px;
      border-radius: var(--radius-md);
      background: rgba(244, 163, 83, 0.3);
      border: 1px solid rgba(255, 255, 255, 0.45);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .emoji-icon {
      font-size: 1.4rem;
    }

    /* Readiness Badges */
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 0.72rem;
      font-weight: 700;
      padding: 3px 10px;
      border-radius: var(--radius-pill);
      text-transform: uppercase;
      letter-spacing: 0.04em;
      backdrop-filter: blur(6px);
      -webkit-backdrop-filter: blur(6px);
    }

    .badge.ready {
      background: rgba(16, 185, 129, 0.16);
      color: #047857;
      border: 1px solid rgba(16, 185, 129, 0.4);
    }

    .badge.not-ready {
      background: rgba(245, 158, 11, 0.18);
      color: #92400e;
      border: 1px solid rgba(245, 158, 11, 0.4);
    }

    .badge.standby {
      background: rgba(148, 163, 184, 0.2);
      color: var(--text-muted);
      border: 1px solid rgba(148, 163, 184, 0.35);
    }

    .dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
    }

    .dot.green {
      background: var(--accent-green);
      box-shadow: 0 0 6px var(--accent-green);
    }

    .dot.yellow {
      background: var(--accent-amber);
      box-shadow: 0 0 6px var(--accent-amber);
    }

    .dot.gray {
      background: var(--text-dim);
    }

    /* Drink Information */
    .drink-info {
      margin-bottom: 16px;
    }

    .drink-name {
      font-size: 1.05rem;
      font-weight: 700;
      color: var(--text-main);
    }

    .drink-category {
      font-size: 0.75rem;
      color: var(--text-dim);
    }

    /* Inner Glass Metric Panel */
    .metric-block {
      background: rgba(255, 255, 255, 0.18);
      border: 1px solid rgba(255, 255, 255, 0.38);
      border-radius: var(--radius-sm);
      padding: 12px;
      margin-bottom: 14px;
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }

    .metric-top {
      display: flex;
      justify-content: space-between;
      font-size: 0.72rem;
      margin-bottom: 4px;
    }

    .metric-label {
      color: var(--text-muted);
    }

    .metric-share {
      color: var(--text-dim);
      font-family: var(--font-mono);
    }

    .metric-val-row {
      display: flex;
      align-items: baseline;
      gap: 6px;
      margin-bottom: 8px;
    }

    .big-count {
      font-size: 1.55rem;
      font-weight: 800;
      font-family: var(--font-mono);
      color: var(--text-main);
      line-height: 1;
    }

    .unit-text {
      font-size: 0.75rem;
      color: var(--text-dim);
    }

    .ratio-bar {
      height: 5px;
      background: rgba(255, 255, 255, 0.35);
      border: 1px solid rgba(255, 255, 255, 0.2);
      border-radius: 999px;
      overflow: hidden;
    }

    .ratio-fill {
      height: 100%;
      border-radius: 999px;
      transition: width 0.4s ease;
    }

    /* Simulate Button */
    .card-footer-action {
      margin-top: auto;
    }

    .sim-btn {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      background: rgba(244, 163, 83, 0.28);
      border: 1px solid rgba(255, 255, 255, 0.45);
      color: var(--text-main);
      font-size: 0.75rem;
      font-weight: 600;
      padding: 8px 12px;
      border-radius: var(--radius-sm);
      transition: all 0.2s ease;
    }

    .sim-btn:hover {
      background: rgba(117, 67, 35, 0.85);
      color: #fff;
      border-color: rgba(255, 255, 255, 0.65);
    }

    /* Responsive Layout */
    @media (max-width: 600px) {
      .card-container {
        padding: 16px;
      }

      .section-header {
        align-items: flex-start;
        flex-direction: column;
      }

      .header-actions {
        width: 100%;
        justify-content: space-between;
      }

      .drinks-grid {
        grid-template-columns: 1fr;
      }

      .drink-card {
        padding: 16px;
      }
    }
  `]
})
export class DrinkCountersComponent {
  private sensorService = inject(SensorService);

  counts = this.sensorService.counts;
  ready = this.sensorService.ready;
  dispensing = this.sensorService.dispensing;
  totalDispensed = this.sensorService.totalDrinksDispensed;

  isResetting = signal<boolean>(false);

  drinks: DrinkConfig[] = [
    {
      id: 1,
      key: 'coffee',
      name: 'South Indian Filter Coffee',
      category: 'Decoction + Frothed Milk',
      color: '#d97706',
      glowColor: 'rgba(217, 119, 6, 0.25)',
      icon: '☕'
    },
    {
      id: 2,
      key: 'black_coffee',
      name: 'Black Coffee',
      category: 'Pure Decoction + Hot Water',
      color: '#78350f',
      glowColor: 'rgba(120, 53, 15, 0.25)',
      icon: '🫖'
    },
    {
      id: 3,
      key: 'milk',
      name: 'Pure Steamed Milk',
      category: 'Dairy Hot Reservoir',
      color: '#38bdf8',
      glowColor: 'rgba(56, 189, 248, 0.25)',
      icon: '🥛'
    },
    {
      id: 4,
      key: 'hot_water',
      name: 'Pure Hot Water',
      category: 'Filtered Boiler Line',
      color: '#06b6d4',
      glowColor: 'rgba(6, 182, 212, 0.25)',
      icon: '💧'
    }
  ];

  onResetCounts() {
    if (confirm('Are you sure you want to reset all drink dispense counters on the controller?')) {
      this.isResetting.set(true);
      this.sensorService.resetCounts().subscribe({
        next: () => {
          this.isResetting.set(false);
        },
        error: (err) => {
          console.error('Failed to reset counts:', err);
          this.isResetting.set(false);
          alert('Could not reset counts: Controller offline or scope unauthorized.');
        }
      });
    }
  }

  onSimulate(drinkId: number) {
    this.sensorService.devSimSelect(drinkId).subscribe({
      next: () => console.log(`Simulated drink select for id ${drinkId}`),
      error: (err) => console.warn('Sim select error (ensure CM_ENV=dev):', err)
    });
  }
}
