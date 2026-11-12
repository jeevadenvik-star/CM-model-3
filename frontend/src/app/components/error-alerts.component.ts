
import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SensorService } from '../core/services/sensor.service';

@Component({
  selector: 'app-error-alerts',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="card-container" [class.has-errors]="errors().length > 0">
      <div class="section-header">
        <div class="header-left">
          <div class="icon-wrap" [class.danger]="errors().length > 0">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="8" x2="12" y2="12"/>
              <line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
          </div>
          <div>
            <h3>Active Diagnostic Faults & Safety Alarms</h3>
            <p class="subtitle">Hardware error codes transmitted from the microcontroller [Protocol 4,x]</p>
          </div>
        </div>

        <div class="header-right">
          @if (errors().length > 0) {
            <span class="alarm-count-badge">{{ errors().length }} Fault{{ errors().length > 1 ? 's' : '' }} Active</span>
          } @else {
            <span class="healthy-badge">All Systems Nominal</span>
          }
        </div>
      </div>

      @if (errors().length > 0) {
        <div class="errors-list">
          @for (err of errors(); track err.code) {
            <div class="error-item">
              <div class="error-left">
                <span class="error-code-badge">CODE {{ err.code }}</span>
                <div class="error-text-wrap">
                  <span class="error-title">{{ err.text || 'Microcontroller fault condition reported' }}</span>
                  <span class="error-time">Active since: {{ formatSince(err.since) }}</span>
                </div>
              </div>

              <div class="error-right">
                <button
                  class="ack-btn"
                  (click)="onAckError(err.code)"
                  [disabled]="isAcknowledging() === err.code"
                  title="Acknowledge fault and send Clear Error command to controller"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="20 6 9 17 4 12"/>
                  </svg>
                  {{ isAcknowledging() === err.code ? 'Clearing...' : 'Clear Error' }}
                </button>
              </div>
            </div>
          }
        </div>
      } @else {
        <div class="nominal-banner">
          <div class="check-circle">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
          </div>
          <div>
            <span class="nominal-title">Zero Faults Detected</span>
            <span class="nominal-sub">All thermal limits, flow meters, boiler valves and pressure transducers operating within parameters.</span>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    :host {
      display: block;
      min-width: 0;
    }

    /* Main orange glass container */
    .card-container {
      background: var(--glass-background, rgba(244, 126, 90, 0.477));
      border: 1px solid rgba(255, 255, 255, 0.35);
      border-radius: var(--radius-lg, 18px);
      padding: 24px;
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      box-shadow: 0 10px 30px rgba(80, 38, 12, 0.16);
      transition: border-color 0.3s ease, box-shadow 0.3s ease;
    }

    .card-container.has-errors {
      border-color: rgba(239, 68, 68, 0.65);
      box-shadow: 0 0 22px rgba(239, 68, 68, 0.16);
    }

    .section-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      margin-bottom: 18px;
      padding-bottom: 16px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.35);
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }

    .header-right {
      flex-shrink: 0;
    }

    .icon-wrap {
      width: 40px;
      height: 40px;
      flex-shrink: 0;
      border-radius: var(--radius-md, 12px);
      background: rgba(255, 255, 255, 0.22);
      color: #087d50;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 1px solid rgba(255, 255, 255, 0.4);
    }

    .icon-wrap.danger {
      background: rgba(239, 68, 68, 0.17);
      color: #991b1b;
      border-color: rgba(239, 68, 68, 0.45);
    }

    h3 {
      font-size: 1.15rem;
      font-weight: 700;
      color: var(--text-main, #ffffff);
      margin: 0;
    }

    .subtitle {
      font-size: 0.82rem;
      color: var(--text-muted, #fff7ed);
      margin: 4px 0 0;
    }

    /* Status badges */
    .alarm-count-badge,
    .healthy-badge {
      display: inline-block;
      font-size: 0.76rem;
      font-weight: 800;
      padding: 5px 12px;
      border-radius: var(--radius-pill, 999px);
      letter-spacing: 0.04em;
      text-align: center;
    }

    .alarm-count-badge {
      background: rgba(239, 68, 68, 0.18);
      color: #991b1b;
      border: 1px solid rgba(239, 68, 68, 0.45);
    }

    .healthy-badge {
      background: rgba(16, 185, 129, 0.18);
      color: #075c3b;
      border: 1px solid rgba(16, 185, 129, 0.4);
    }

    /* Error list */
    .errors-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .error-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: rgba(244, 126, 90, 0.22);
      border: 1px solid rgba(239, 68, 68, 0.42);
      border-radius: var(--radius-md, 12px);
      padding: 16px 20px;
      gap: 16px;
      flex-wrap: wrap;
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      transition: background 0.2s ease, box-shadow 0.2s ease;
    }

    .error-item:hover {
      background: rgba(244, 126, 90, 0.32);
      box-shadow: 0 5px 16px rgba(80, 38, 12, 0.10);
    }

    .error-left {
      display: flex;
      align-items: center;
      gap: 16px;
      min-width: 0;
    }

    .error-code-badge {
      flex-shrink: 0;
      font-family: var(--font-mono, monospace);
      font-size: 0.8rem;
      font-weight: 800;
      background: #dc2626;
      color: #fff;
      padding: 5px 10px;
      border-radius: var(--radius-sm, 8px);
      box-shadow: 0 3px 8px rgba(220, 38, 38, 0.2);
    }

    .error-text-wrap {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .error-title {
      font-size: 0.95rem;
      font-weight: 700;
      color: #8f1d1d;
      overflow-wrap: anywhere;
    }

    .error-time {
      font-size: 0.75rem;
      color: #754323;
      margin-top: 4px;
    }

    .error-right {
      flex-shrink: 0;
    }

    /* Clear Error button retains red warning color */
    .ack-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      background: rgba(220, 38, 38, 0.88);
      color: #fff;
      border: 1px solid rgba(185, 28, 28, 0.65);
      font-size: 0.82rem;
      font-weight: 700;
      padding: 9px 16px;
      border-radius: var(--radius-sm, 8px);
      cursor: pointer;
      transition: all 0.2s ease;
    }

    .ack-btn:hover:not(:disabled) {
      background: #b91c1c;
      transform: translateY(-1px);
      box-shadow: 0 4px 12px rgba(239, 68, 68, 0.3);
    }

    .ack-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
      transform: none;
    }

    /* Healthy state glass panel */
    .nominal-banner {
      display: flex;
      align-items: center;
      gap: 16px;
      background: rgba(255, 255, 255, 0.22);
      border: 1px solid rgba(16, 185, 129, 0.4);
      border-radius: var(--radius-md, 12px);
      padding: 16px 20px;
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }

    .check-circle {
      width: 36px;
      height: 36px;
      flex-shrink: 0;
      border-radius: 50%;
      background: rgba(16, 185, 129, 0.2);
      color: #087d50;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .nominal-title {
      display: block;
      font-size: 0.95rem;
      font-weight: 700;
      color: #075c3b;
    }

    .nominal-sub {
      display: block;
      font-size: 0.78rem;
      color: #754323;
      margin-top: 3px;
    }

    @media (max-width: 600px) {
      .card-container {
        padding: 16px;
      }

      .section-header {
        align-items: flex-start;
        flex-direction: column;
      }

      .header-right {
        align-self: flex-start;
      }

      h3 {
        font-size: 1rem;
      }

      .subtitle {
        font-size: 0.75rem;
      }

      .error-item {
        padding: 14px;
        align-items: flex-start;
      }

      .error-left {
        align-items: flex-start;
        gap: 10px;
      }

      .error-right {
        width: 100%;
      }

      .ack-btn {
        width: 100%;
      }

      .nominal-banner {
        align-items: flex-start;
        padding: 14px;
      }
    }
  `]
})
export class ErrorAlertsComponent {
  private sensorService = inject(SensorService);

  errors = this.sensorService.errors;
  isAcknowledging = signal<number | null>(null);

  formatSince(epoch: number): string {
    if (!epoch) return 'Just now';

    const d = new Date(epoch * 1000);
    return d.toLocaleTimeString();
  }

  onAckError(code: number) {
    this.isAcknowledging.set(code);

    this.sensorService.acknowledgeError(code).subscribe({
      next: () => {
        this.isAcknowledging.set(null);
      },
      error: (err) => {
        console.error('Failed to ack error:', err);
        this.isAcknowledging.set(null);
        alert('Could not clear error. Ensure controller is connected.');
      }
    });
  }
}
