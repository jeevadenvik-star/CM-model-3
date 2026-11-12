
import { Component, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SensorService } from '../core/services/sensor.service';

interface TempSensorConfig {
  key: 'gemini' | 'hot_water' | 'warmer' | 'milk';
  name: string;
  subtitle: string;
  maxLimit: number;
  optimalMin: number;
  optimalMax: number;
  color: string;
  glowColor: string;
  unit: string;
  iconSvg: string;
}

@Component({
  selector: 'app-temperature-gauges',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="card-container">
      <div class="section-header">
        <div class="header-left">
          <div class="icon-wrap">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0z"/>
            </svg>
          </div>
          <div>
            <h3>Boiler & Thermal Sensors</h3>
            <p class="subtitle">Real-time PT100 / Thermistor telemetry & safety ceiling monitoring</p>
          </div>
        </div>
        <div class="header-right">
          <span class="sensor-badge">4 Active Channels</span>
        </div>
      </div>

      <div class="gauges-grid">
        @for (sensor of sensors; track sensor.key) {
          @let val = temps()[sensor.key] || 0;
          @let pct = getPercentage(val, sensor.maxLimit);
          @let status = getStatus(val, sensor);

          <div
            class="gauge-card"
            [style.--accent-color]="sensor.color"
            [style.--glow-color]="sensor.glowColor"
          >
            <div class="gauge-card-header">
              <span class="sensor-title">{{ sensor.name }}</span>
              <span class="status-pill" [class]="status.class">{{ status.label }}</span>
            </div>

            <p class="sensor-subtitle">{{ sensor.subtitle }}</p>

            <div class="gauge-display">
              <div class="svg-ring-container">
                <svg viewBox="0 0 120 120" class="gauge-svg">
                  <circle
                    cx="60"
                    cy="60"
                    r="50"
                    class="gauge-bg"
                    stroke-width="9"
                    stroke-dasharray="235.6"
                    stroke-dashoffset="0"
                  />

                  <circle
                    cx="60"
                    cy="60"
                    r="50"
                    class="gauge-fill"
                    stroke-width="9"
                    [style.stroke]="sensor.color"
                    stroke-dasharray="235.6"
                    [style.strokeDashoffset]="235.6 - (235.6 * (pct / 100))"
                  />
                </svg>

                <div class="gauge-value-wrap">
                  <span class="temp-number">{{ val | number: '1.1-1' }}</span>
                  <span class="temp-unit">°C</span>
                </div>
              </div>

              <div class="gauge-details">
                <div class="detail-row">
                  <span class="label">Ceiling Limit</span>
                  <span class="value limit">{{ sensor.maxLimit }} °C</span>
                </div>

                <div class="detail-row">
                  <span class="label">Optimal Band</span>
                  <span class="value">{{ sensor.optimalMin }} - {{ sensor.optimalMax }} °C</span>
                </div>

                <div class="detail-row">
                  <span class="label">Utilization</span>
                  <span class="value">{{ pct | number: '1.0-0' }}%</span>
                </div>

                <div class="progress-bar-wrap">
                  <div
                    class="progress-bar-fill"
                    [style.width.%]="pct"
                    [style.background]="sensor.color"
                  ></div>
                </div>
              </div>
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
      box-shadow: var(--shadow-card, 0 8px 24px rgba(60, 30, 10, 0.16));
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
    }

    .section-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 22px;
      padding-bottom: 16px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.4);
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
      letter-spacing: -0.01em;
    }

    .subtitle {
      font-size: 0.82rem;
      color: var(--text-muted);
    }

    .sensor-badge {
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--accent-navy);
      background: rgba(244, 163, 83, 0.3);
      border: 1px solid rgba(255, 255, 255, 0.45);
      padding: 4px 12px;
      border-radius: var(--radius-pill);
    }

    /* Temperature Gauge Grid */
    .gauges-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 20px;
    }

    /* Individual Glass Gauge Card */
    .gauge-card {
      background: rgba(244, 126, 90, 0.38);
      border: 1px solid rgba(255, 255, 255, 0.42);
      border-radius: var(--radius-md);
      padding: 20px;
      transition: all 0.25s ease;
      position: relative;
      overflow: hidden;
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      box-shadow: 0 4px 14px rgba(60, 30, 10, 0.1);
    }

    .gauge-card:hover {
      background: rgba(244, 126, 90, 0.55);
      border-color: rgba(255, 255, 255, 0.8);
      transform: translateY(-2px);
      box-shadow: 0 8px 24px var(--glow-color);
    }

    .gauge-card-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }

    .sensor-title {
      font-size: 0.95rem;
      font-weight: 700;
      color: var(--text-main);
    }

    .sensor-subtitle {
      font-size: 0.76rem;
      color: var(--text-dim);
      margin-top: 2px;
      margin-bottom: 16px;
    }

    /* Sensor Status */
    .status-pill {
      font-size: 0.7rem;
      font-weight: 700;
      padding: 3px 9px;
      border-radius: var(--radius-pill);
      text-transform: uppercase;
      letter-spacing: 0.04em;
      white-space: nowrap;
      backdrop-filter: blur(6px);
      -webkit-backdrop-filter: blur(6px);
    }

    .status-pill.optimal {
      background: rgba(16, 185, 129, 0.18);
      color: var(--accent-green);
      border: 1px solid rgba(16, 185, 129, 0.4);
    }

    .status-pill.heating {
      background: rgba(245, 158, 11, 0.18);
      color: var(--accent-amber);
      border: 1px solid rgba(245, 158, 11, 0.4);
    }

    .status-pill.warning {
      background: rgba(239, 68, 68, 0.18);
      color: var(--accent-red);
      border: 1px solid rgba(239, 68, 68, 0.4);
    }

    .status-pill.standby {
      background: rgba(148, 163, 184, 0.2);
      color: var(--text-muted);
      border: 1px solid rgba(148, 163, 184, 0.35);
    }

    /* Gauge Layout */
    .gauge-display {
      display: flex;
      align-items: center;
      gap: 18px;
    }

    .svg-ring-container {
      position: relative;
      width: 104px;
      height: 104px;
      flex-shrink: 0;
    }

    .gauge-svg {
      width: 100%;
      height: 100%;
      transform: rotate(-90deg);
    }

    .gauge-bg {
      fill: none;
      stroke: rgba(255, 255, 255, 0.35);
    }

    .gauge-fill {
      fill: none;
      stroke-linecap: round;
      transition: stroke-dashoffset 0.6s cubic-bezier(0.4, 0, 0.2, 1);
    }

    .gauge-value-wrap {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }

    .temp-number {
      font-size: 1.35rem;
      font-weight: 800;
      font-family: var(--font-mono);
      color: var(--text-main);
      line-height: 1;
    }

    .temp-unit {
      font-size: 0.72rem;
      font-weight: 600;
      color: var(--text-dim);
      margin-top: 2px;
    }

    /* Gauge Details */
    .gauge-details {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
    }

    .detail-row {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      font-size: 0.78rem;
    }

    .detail-row .label {
      color: var(--text-muted);
    }

    .detail-row .value {
      font-family: var(--font-mono);
      font-weight: 600;
      color: var(--text-main);
      text-align: right;
    }

    .detail-row .value.limit {
      color: var(--accent-amber);
    }

    /* Utilization Progress */
    .progress-bar-wrap {
      width: 100%;
      height: 5px;
      background: rgba(255, 255, 255, 0.32);
      border: 1px solid rgba(255, 255, 255, 0.2);
      border-radius: 999px;
      overflow: hidden;
      margin-top: 5px;
    }

    .progress-bar-fill {
      height: 100%;
      border-radius: 999px;
      transition: width 0.5s ease;
      box-shadow: 0 0 8px currentColor;
    }

    /* Responsive Layout */
    @media (max-width: 600px) {
      .card-container {
        padding: 16px;
      }

      .section-header {
        align-items: flex-start;
        gap: 12px;
        flex-direction: column;
      }

      .gauges-grid {
        grid-template-columns: 1fr;
      }

      .gauge-card {
        padding: 16px;
      }

      .gauge-display {
        gap: 12px;
      }

      .svg-ring-container {
        width: 90px;
        height: 90px;
      }

      .temp-number {
        font-size: 1.2rem;
      }
    }
  `]
})
export class TemperatureGaugesComponent {
  private sensorService = inject(SensorService);
  temps = this.sensorService.temps;

  sensors: TempSensorConfig[] = [
    {
      key: 'gemini',
      name: 'Gemini Decoction Boiler',
      subtitle: 'Primary espresso/decoction boiler',
      maxLimit: 85,
      optimalMin: 78,
      optimalMax: 84,
      color: '#06b6d4',
      glowColor: 'rgba(6, 182, 212, 0.25)',
      unit: '°C',
      iconSvg: ''
    },
    {
      key: 'hot_water',
      name: 'Hot Water',
      subtitle: 'Tea brewing water',
      maxLimit: 80,
      optimalMin: 70,
      optimalMax: 78,
      color: '#f59e0b',
      glowColor: 'rgba(245, 158, 11, 0.25)',
      unit: '°C',
      iconSvg: ''
    },
    {
      key: 'warmer',
      name: 'Plate / Cup Warmer',
      subtitle: 'Cup pre-heating surface bed',
      maxLimit: 95,
      optimalMin: 80,
      optimalMax: 92,
      color: '#a855f7',
      glowColor: 'rgba(168, 85, 247, 0.25)',
      unit: '°C',
      iconSvg: ''
    },
    {
      key: 'milk',
      name: 'Fresh Milk Reservoir',
      subtitle: 'Milk steamer / storage module',
      maxLimit: 90,
      optimalMin: 65,
      optimalMax: 82,
      color: '#38bdf8',
      glowColor: 'rgba(56, 189, 248, 0.25)',
      unit: '°C',
      iconSvg: ''
    }
  ];

  getPercentage(val: number, max: number): number {
    if (!val || val <= 0) return 0;
    const p = (val / max) * 100;
    return Math.min(Math.max(p, 0), 100);
  }

  getStatus(val: number, config: TempSensorConfig): { label: string; class: string } {
    if (val === 0) return { label: 'Standby', class: 'standby' };
    if (val >= config.maxLimit) return { label: 'Limit Alert', class: 'warning' };
    if (val >= config.optimalMin && val <= config.optimalMax) return { label: 'Optimal', class: 'optimal' };
    if (val < config.optimalMin) return { label: 'Heating Up', class: 'heating' };
    return { label: 'Active', class: 'optimal' };
  }
}
