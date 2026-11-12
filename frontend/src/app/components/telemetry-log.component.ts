
import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SensorService } from '../core/services/sensor.service';
import { RawTelemetryPacket } from '../core/models/machine-sensors.model';

@Component({
  selector: 'app-telemetry-log',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="card-container">
      <div class="section-header">
        <div class="header-left">
          <div class="icon-wrap">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="4 17 10 11 4 5"/>
              <line x1="12" y1="19" x2="20" y2="19"/>
            </svg>
          </div>
          <div>
            <h3>Live Sensor Telemetry Feed</h3>
            <p class="subtitle">Real-time WebSocket & ZeroMQ payload stream from controller gateway</p>
          </div>
        </div>

        <div class="header-controls">
          <button class="filter-pill" [class.active]="filter() === 'all'" (click)="setFilter('all')">All</button>
          <button class="filter-pill" [class.active]="filter() === 'counts'" (click)="setFilter('counts')">Counts/Temp</button>
          <button class="filter-pill" [class.active]="filter() === 'status'" (click)="setFilter('status')">Status</button>
          <button class="filter-pill" [class.active]="filter() === 'errors'" (click)="setFilter('errors')">Errors</button>

          <button class="action-btn" (click)="togglePause()">
            {{ isPaused() ? '▶ Resume' : '⏸ Pause' }}
          </button>
          <button class="action-btn clear-btn" (click)="clearLogs()">Clear</button>
        </div>
      </div>

      <div class="terminal-box">
        <div class="terminal-header">
          <div class="terminal-dots">
            <span class="dot red"></span>
            <span class="dot yellow"></span>
            <span class="dot green"></span>
          </div>
          <span class="terminal-title">ws://localhost:8000/ws &bull; Inbound Telemetry Stream</span>
          <span class="packet-count">{{ filteredPackets().length }} packets</span>
        </div>

        <div class="terminal-body">
          @if (filteredPackets().length === 0) {
            <div class="empty-stream">
              <span>Awaiting telemetry packets from backend...</span>
            </div>
          } @else {
            @for (packet of filteredPackets(); track packet.id) {
              <div class="log-line">
                <span class="log-time">{{ packet.timestamp }}</span>
                <span class="log-type" [class]="getTypeClass(packet.type)">{{ packet.type }}</span>
                <span class="log-payload">{{ formatPayload(packet.payload) }}</span>
              </div>
            }
          }
        </div>
      </div>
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
    }

    .section-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 18px;
      padding-bottom: 16px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.35);
      flex-wrap: wrap;
      gap: 14px;
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }

    .icon-wrap {
      width: 40px;
      height: 40px;
      flex-shrink: 0;
      border-radius: var(--radius-md, 12px);
      background: rgba(255, 255, 255, 0.22);
      color: #087e9b;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 1px solid rgba(255, 255, 255, 0.4);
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

    /* Filter and action controls */
    .header-controls {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .filter-pill {
      font-size: 0.74rem;
      font-weight: 600;
      padding: 6px 12px;
      border-radius: var(--radius-pill, 999px);
      background: rgba(255, 255, 255, 0.20);
      color: #754323;
      border: 1px solid rgba(255, 255, 255, 0.38);
      cursor: pointer;
      transition: all 0.2s ease;
    }

    .filter-pill:hover {
      background: rgba(255, 255, 255, 0.34);
      transform: translateY(-1px);
    }

    .filter-pill.active {
      background: rgba(117, 67, 35, 0.85);
      color: #ffffff;
      border-color: rgba(117, 67, 35, 0.9);
      box-shadow: 0 3px 10px rgba(80, 38, 12, 0.16);
    }

    .action-btn {
      font-size: 0.74rem;
      font-weight: 700;
      padding: 6px 12px;
      border-radius: var(--radius-sm, 8px);
      background: rgba(255, 255, 255, 0.24);
      color: #754323;
      border: 1px solid rgba(255, 255, 255, 0.42);
      cursor: pointer;
      transition: all 0.2s ease;
    }

    .action-btn:hover {
      background: rgba(255, 255, 255, 0.42);
      transform: translateY(-1px);
    }

    .clear-btn {
      background: rgba(239, 68, 68, 0.16);
      color: #991b1b;
      border-color: rgba(239, 68, 68, 0.35);
    }

    .clear-btn:hover {
      background: rgba(239, 68, 68, 0.28);
    }

    /* Dark terminal retained for readability */
    .terminal-box {
      background: #17120f;
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: var(--radius-md, 12px);
      overflow: hidden;
      font-family: var(--font-mono, monospace);
      box-shadow: 0 8px 22px rgba(50, 25, 10, 0.2);
    }

    .terminal-header {
      background: rgba(255, 255, 255, 0.06);
      border-bottom: 1px solid rgba(255, 255, 255, 0.10);
      padding: 10px 16px;
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 0.72rem;
      min-width: 0;
    }

    .terminal-dots {
      display: flex;
      gap: 6px;
      flex-shrink: 0;
    }

    .dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
    }

    .dot.red {
      background: #ef4444;
    }

    .dot.yellow {
      background: #f59e0b;
    }

    .dot.green {
      background: #10b981;
    }

    .terminal-title {
      color: #d6c4b5;
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .packet-count {
      color: #67e8f9;
      font-weight: 600;
      flex-shrink: 0;
    }

    .terminal-body {
      max-height: 260px;
      overflow-y: auto;
      padding: 12px 16px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .terminal-body::-webkit-scrollbar {
      width: 7px;
    }

    .terminal-body::-webkit-scrollbar-track {
      background: rgba(255, 255, 255, 0.04);
    }

    .terminal-body::-webkit-scrollbar-thumb {
      background: rgba(244, 126, 90, 0.65);
      border-radius: 10px;
    }

    .empty-stream {
      padding: 30px;
      text-align: center;
      color: #c5a995;
      font-size: 0.82rem;
    }

    .log-line {
      display: flex;
      align-items: baseline;
      gap: 12px;
      font-size: 0.75rem;
      line-height: 1.5;
      padding: 4px 0;
      border-bottom: 1px solid rgba(255, 255, 255, 0.05);
      min-width: 0;
    }

    .log-time {
      color: #b69b85;
      flex-shrink: 0;
    }

    .log-type {
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 4px;
      font-size: 0.68rem;
      flex-shrink: 0;
    }

    .log-type.counts {
      background: rgba(6, 182, 212, 0.2);
      color: #67e8f9;
    }

    .log-type.status {
      background: rgba(168, 85, 247, 0.2);
      color: #d8b4fe;
    }

    .log-type.error {
      background: rgba(239, 68, 68, 0.25);
      color: #fca5a5;
    }

    .log-type.system {
      background: rgba(16, 185, 129, 0.2);
      color: #6ee7b7;
    }

    .log-payload {
      color: #f1e5da;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }

    @media (max-width: 700px) {
      .card-container {
        padding: 16px;
      }

      .section-header {
        align-items: flex-start;
        flex-direction: column;
      }

      .header-controls {
        width: 100%;
      }

      .filter-pill,
      .action-btn {
        flex-grow: 1;
      }

      h3 {
        font-size: 1rem;
      }

      .subtitle {
        font-size: 0.75rem;
      }

      .terminal-header {
        padding: 10px;
        gap: 8px;
      }

      .terminal-title {
        font-size: 0.65rem;
      }

      .terminal-body {
        padding: 10px;
      }

      .log-line {
        gap: 7px;
        font-size: 0.68rem;
      }
    }
  `]
})
export class TelemetryLogComponent {
  private sensorService = inject(SensorService);

  filter = signal<string>('all');
  isPaused = signal<boolean>(false);
  pausedPackets = signal<RawTelemetryPacket[]>([]);

  packets = this.sensorService.telemetryPackets;

  filteredPackets = computed(() => {
    const list = this.isPaused() ? this.pausedPackets() : this.packets();
    const f = this.filter();

    if (f === 'all') return list;
    if (f === 'counts') return list.filter((p) => p.type.includes('counts'));
    if (f === 'status') return list.filter((p) => p.type.includes('status'));
    if (f === 'errors') return list.filter((p) => p.type.includes('error'));

    return list;
  });

  setFilter(f: string) {
    this.filter.set(f);
  }

  togglePause() {
    if (!this.isPaused()) {
      this.pausedPackets.set(this.packets());
      this.isPaused.set(true);
    } else {
      this.isPaused.set(false);
    }
  }

  clearLogs() {
    this.sensorService.telemetryPackets.set([]);
    this.pausedPackets.set([]);
  }

  getTypeClass(type: string): string {
    if (type.includes('counts')) return 'counts';
    if (type.includes('status') || type.includes('snapshot')) return 'status';
    if (type.includes('error')) return 'error';

    return 'system';
  }

  formatPayload(payload: any): string {
    if (!payload) return '{}';
    if (typeof payload === 'string') return payload;

    try {
      return JSON.stringify(payload);
    } catch {
      return String(payload);
    }
  }
}
