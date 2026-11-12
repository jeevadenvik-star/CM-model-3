
import { Component, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SensorService } from '../core/services/sensor.service';

@Component({
  selector: 'app-process-status',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="card-container">
      <div class="section-header">
        <div class="header-left">
          <div class="icon-wrap">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="2" y="7" width="20" height="14" rx="2" ry="2"/>
              <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
            </svg>
          </div>
          <div>
            <h3>Hydraulic, Tank & Extraction Process Sensors</h3>
            <p class="subtitle">Decoction brewer state, water reservoir level switches & cleaning solenoids</p>
          </div>
        </div>
      </div>

      <div class="processes-grid">
        <!-- 1. Decoction Brewer Unit -->
        <div class="process-card" [class.active-prep]="decoction() === 'preparing'" [class.tank-empty]="decoction() === 'tank_empty'">
          <div class="process-top">
            <div class="proc-icon brewer">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M6 2v20"/>
                <path d="M18 2v20"/>
                <path d="M6 12h12"/>
                <circle cx="12" cy="12" r="3"/>
              </svg>
            </div>
            <div class="proc-status-badge" [class]="decoctionBadgeClass()">
              {{ decoctionBadgeLabel() }}
            </div>
          </div>

          <div class="proc-body">
            <h4 class="proc-title">Decoction Extraction Unit</h4>
            <p class="proc-desc">Dual-stage coffee filtration chamber [Protocol 7,2]</p>

            <div class="proc-visual-box">
              @if (decoction() === 'preparing') {
                <div class="brewing-indicator">
                  <div class="spinner-ring"></div>
                  <div>
                    <span class="anim-text">Brewing in Progress</span>
                    <span class="sub-anim">Automated 7-min percolation cycle</span>
                  </div>
                </div>
              } @else if (decoction() === 'brewed') {
                <div class="state-indicator success">
                  <span class="check-icon">✓</span>
                  <div>
                    <span class="state-title">Decoction Ready</span>
                    <span class="state-sub">Optimal density & temperature reached</span>
                  </div>
                </div>
              } @else if (decoction() === 'tank_empty') {
                <div class="state-indicator danger">
                  <span class="alert-icon">⚠️</span>
                  <div>
                    <span class="state-title">Decoction Empty</span>
                    <span class="state-sub">Level sensor low: powder refill required</span>
                  </div>
                </div>
              } @else {
                <div class="state-indicator idle">
                  <span class="dot-icon">●</span>
                  <div>
                    <span class="state-title">Standby State</span>
                    <span class="state-sub">Awaiting next brew command</span>
                  </div>
                </div>
              }
            </div>

            <div class="proc-footer">
              <span class="raw-label">Telemetry Code:</span>
              <span class="raw-code">decoction: {{ decoction() }}</span>
            </div>
          </div>
        </div>

        <!-- 2. Fresh Water Reservoir Tank -->
        <div class="process-card" [class.active-prep]="tank() === 'filling'">
          <div class="process-top">
            <div class="proc-icon tank">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/>
              </svg>
            </div>
            <div class="proc-status-badge" [class]="tankBadgeClass()">
              {{ tankBadgeLabel() }}
            </div>
          </div>

          <div class="proc-body">
            <h4 class="proc-title">Fresh Water Reservoir</h4>
            <p class="proc-desc">Main inlet hydraulic valve & float sensors [Protocol 7,5]</p>

            <div class="tank-graphic-wrap">
              <div class="tank-container-graphic">
                <div class="water-level" [style.height]="tankWaterHeight()" [class.animated-wave]="tank() === 'filling'">
                  <div class="water-surface"></div>
                </div>
                <div class="float-sensor-marker top" title="Upper Float Switch">
                  <span class="marker-dot" [class.active]="tank() === 'filled'"></span>
                  <span class="marker-label">HIGH (Max Level)</span>
                </div>
                <div class="float-sensor-marker bottom" title="Low Float Switch">
                  <span class="marker-dot active"></span>
                  <span class="marker-label">LOW (Dry-run Guard)</span>
                </div>
              </div>
            </div>

            <div class="proc-footer">
              <span class="raw-label">Solenoid State:</span>
              <span class="raw-code">{{ tank() }}</span>
            </div>
          </div>
        </div>

        <!-- 3. Sanitization & Service Mode -->
        <div class="process-card">
          <div class="process-top">
            <div class="proc-icon maintenance">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
              </svg>
            </div>
            <div class="proc-status-badge" [class.success]="serviceEnabled()" [class.danger]="!serviceEnabled()">
              {{ serviceEnabled() ? 'SERVICE ONLINE' : 'OUT OF SERVICE' }}
            </div>
          </div>

          <div class="proc-body">
            <h4 class="proc-title">System Hygiene & Safety</h4>
            <p class="proc-desc">Line flushing actuators & master dispensing lock [Protocol 10,3]</p>

            <div class="health-indicators-list">
              <div class="health-item">
                <div class="health-item-info">
                  <span class="item-title">Sanitization Line Flush</span>
                  <span class="item-sub">Automated steam/water cleaning cycle</span>
                </div>
                <span class="clean-badge" [class.active]="cleaning()">
                  {{ cleaning() ? 'FLUSHING NOW' : 'IDLE / CLEAN' }}
                </span>
              </div>

              <div class="health-item">
                <div class="health-item-info">
                  <span class="item-title">Coffee Strength Ratio</span>
                  <span class="item-sub">Extraction mix setpoint from controller</span>
                </div>
                <span class="metric-val-pill">
                  {{ coffeeStrength() ? coffeeStrength() + '%' : 'Default' }}
                </span>
              </div>

              <div class="health-item">
                <div class="health-item-info">
                  <span class="item-title">Master Dispense Interlock</span>
                  <span class="item-sub">Hardware relay permission</span>
                </div>
                <span class="status-dot-inline" [class.active]="serviceEnabled()"></span>
              </div>
            </div>

            <div class="proc-footer">
              <span class="raw-label">Safety Lock:</span>
              <span class="raw-code">{{ serviceEnabled() ? 'Disengaged (OK)' : 'Engaged (Locked)' }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      min-width: 0;
    }

    .card-container {
      background: var(--glass-background, rgba(244, 126, 90, 0.477));
      border: 1px solid rgba(255, 255, 255, 0.32);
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
      margin-bottom: 22px;
      padding-bottom: 16px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.35);
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .icon-wrap {
      width: 40px;
      height: 40px;
      flex-shrink: 0;
      border-radius: var(--radius-md, 12px);
      background: rgba(255, 255, 255, 0.22);
      color: #754323;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 1px solid rgba(255, 255, 255, 0.4);
      box-shadow: 0 4px 12px rgba(80, 38, 12, 0.08);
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

    .processes-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 20px;
    }

    /* Main orange glass process cards */
    .process-card {
      background: rgba(244, 126, 90, 0.477);
      border: 1px solid rgba(255, 255, 255, 0.38);
      border-radius: var(--radius-md, 14px);
      padding: 20px;
      display: flex;
      flex-direction: column;
      min-width: 0;
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      box-shadow: 0 6px 20px rgba(80, 38, 12, 0.10);
      transition: background 0.25s ease, border-color 0.25s ease, transform 0.25s ease, box-shadow 0.25s ease;
    }

    .process-card:hover {
      background: rgba(244, 126, 90, 0.58);
      border-color: rgba(255, 255, 255, 0.58);
      box-shadow: 0 10px 26px rgba(80, 38, 12, 0.16);
      transform: translateY(-2px);
    }

    .process-card.active-prep {
      border-color: rgba(245, 158, 11, 0.85);
      box-shadow: 0 0 20px rgba(245, 158, 11, 0.24);
    }

    .process-card.tank-empty {
      border-color: rgba(239, 68, 68, 0.85);
      box-shadow: 0 0 20px rgba(239, 68, 68, 0.22);
    }

    .process-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      margin-bottom: 14px;
    }

    .proc-icon {
      width: 40px;
      height: 40px;
      flex-shrink: 0;
      border-radius: var(--radius-md, 12px);
      display: flex;
      align-items: center;
      justify-content: center;
      border: 1px solid rgba(255, 255, 255, 0.38);
      background: rgba(255, 255, 255, 0.18);
    }

    .proc-icon.brewer {
      color: #8a4b16;
      background: rgba(255, 255, 255, 0.22);
    }

    .proc-icon.tank {
      color: #087e9b;
      background: rgba(103, 232, 249, 0.18);
      border-color: rgba(103, 232, 249, 0.45);
    }

    .proc-icon.maintenance {
      color: #087d50;
      background: rgba(16, 185, 129, 0.16);
      border-color: rgba(16, 185, 129, 0.35);
    }

    .proc-status-badge {
      font-size: 0.72rem;
      font-weight: 700;
      padding: 5px 10px;
      border-radius: var(--radius-pill, 999px);
      text-transform: uppercase;
      letter-spacing: 0.04em;
      text-align: center;
    }

    /* Keep semantic status colors */
    .proc-status-badge.success {
      background: rgba(16, 185, 129, 0.18);
      color: #075c3b;
      border: 1px solid rgba(16, 185, 129, 0.45);
    }

    .proc-status-badge.warning {
      background: rgba(245, 158, 11, 0.2);
      color: #754000;
      border: 1px solid rgba(245, 158, 11, 0.5);
    }

    .proc-status-badge.danger {
      background: rgba(239, 68, 68, 0.17);
      color: #991b1b;
      border: 1px solid rgba(239, 68, 68, 0.42);
    }

    .proc-status-badge.idle {
      background: rgba(255, 255, 255, 0.22);
      color: #754323;
      border: 1px solid rgba(255, 255, 255, 0.4);
    }

    .proc-title {
      font-size: 1.02rem;
      font-weight: 700;
      color: var(--text-main, #ffffff);
      margin: 0;
    }

    .proc-desc {
      font-size: 0.75rem;
      color: var(--text-muted, #fff7ed);
      margin: 5px 0 16px;
    }

    /* Inner glass panels */
    .proc-visual-box,
    .tank-graphic-wrap {
      background: rgba(255, 255, 255, 0.20);
      border: 1px solid rgba(255, 255, 255, 0.38);
      border-radius: var(--radius-sm, 10px);
      padding: 16px;
      min-height: 90px;
      display: flex;
      align-items: center;
      margin-bottom: 16px;
      box-shadow: inset 0 1px 4px rgba(255, 255, 255, 0.12);
    }

    .tank-graphic-wrap {
      justify-content: center;
      padding: 14px;
    }

    .brewing-indicator {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .spinner-ring {
      width: 28px;
      height: 28px;
      flex-shrink: 0;
      border: 3px solid rgba(245, 158, 11, 0.25);
      border-top-color: #a45c0a;
      border-radius: 50%;
      animation: spinSlow 1s linear infinite;
    }

    .anim-text {
      display: block;
      font-weight: 700;
      font-size: 0.88rem;
      color: #754000;
    }

    .sub-anim {
      display: block;
      font-size: 0.74rem;
      color: #754323;
    }

    .state-indicator {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .state-title {
      display: block;
      font-weight: 700;
      font-size: 0.88rem;
      color: var(--text-main, #ffffff);
    }

    .state-sub {
      display: block;
      font-size: 0.74rem;
      color: var(--text-muted, #fff7ed);
    }

    .check-icon {
      width: 28px;
      height: 28px;
      flex-shrink: 0;
      border-radius: 50%;
      background: rgba(16, 185, 129, 0.2);
      color: #087d50;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
    }

    .alert-icon {
      font-size: 1.3rem;
    }

    .dot-icon {
      font-size: 1.2rem;
      color: #754323;
    }

    /* Water tank graphic */
    .tank-container-graphic {
      width: 100%;
      height: 64px;
      border: 2px solid rgba(6, 182, 212, 0.55);
      border-radius: var(--radius-sm, 10px);
      position: relative;
      overflow: hidden;
      background: rgba(6, 182, 212, 0.10);
    }

    .water-level {
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      background: linear-gradient(180deg, rgba(6, 182, 212, 0.7), rgba(8, 145, 178, 0.9));
      transition: height 0.6s ease;
    }

    .water-level.animated-wave {
      animation: wave 2s infinite ease-in-out;
    }

    .water-surface {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 3px;
      background: #67e8f9;
      box-shadow: 0 0 8px #06b6d4;
    }

    .float-sensor-marker {
      position: absolute;
      right: 8px;
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 0.64rem;
      font-family: var(--font-mono, monospace);
      color: #ffffff;
      text-shadow: 0 1px 3px rgba(0, 0, 0, 0.45);
    }

    .float-sensor-marker.top {
      top: 6px;
    }

    .float-sensor-marker.bottom {
      bottom: 6px;
    }

    .marker-dot {
      width: 6px;
      height: 6px;
      flex-shrink: 0;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.5);
    }

    .marker-dot.active {
      background: #06b6d4;
      box-shadow: 0 0 6px #06b6d4;
    }

    /* Hygiene & safety */
    .health-indicators-list {
      display: flex;
      flex-direction: column;
      gap: 10px;
      margin-bottom: 16px;
    }

    .health-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      background: rgba(255, 255, 255, 0.20);
      padding: 10px 12px;
      border-radius: var(--radius-sm, 10px);
      border: 1px solid rgba(255, 255, 255, 0.35);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }

    .health-item-info {
      min-width: 0;
    }

    .item-title {
      display: block;
      font-size: 0.78rem;
      font-weight: 600;
      color: var(--text-main, #ffffff);
    }

    .item-sub {
      display: block;
      font-size: 0.68rem;
      color: var(--text-muted, #fff7ed);
    }

    .clean-badge {
      flex-shrink: 0;
      font-size: 0.7rem;
      font-weight: 700;
      padding: 4px 8px;
      border-radius: var(--radius-pill, 999px);
      background: rgba(255, 255, 255, 0.25);
      color: #754323;
      border: 1px solid rgba(255, 255, 255, 0.35);
    }

    .clean-badge.active {
      background: rgba(6, 182, 212, 0.18);
      color: #075e70;
      border: 1px solid rgba(6, 182, 212, 0.4);
      animation: pulseSlow 1.5s infinite;
    }

    .metric-val-pill {
      flex-shrink: 0;
      font-family: var(--font-mono, monospace);
      font-size: 0.75rem;
      font-weight: 700;
      color: #754000;
      background: rgba(245, 158, 11, 0.2);
      border: 1px solid rgba(245, 158, 11, 0.3);
      padding: 3px 8px;
      border-radius: var(--radius-pill, 999px);
    }

    .status-dot-inline {
      width: 10px;
      height: 10px;
      flex-shrink: 0;
      border-radius: 50%;
      background: var(--accent-red, #ef4444);
    }

    .status-dot-inline.active {
      background: var(--accent-green, #10b981);
      box-shadow: 0 0 8px var(--accent-green, #10b981);
    }

    .proc-footer {
      margin-top: auto;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      font-size: 0.74rem;
      padding-top: 10px;
      border-top: 1px solid rgba(255, 255, 255, 0.35);
    }

    .raw-label {
      color: var(--text-muted, #fff7ed);
    }

    .raw-code {
      font-family: var(--font-mono, monospace);
      color: var(--text-main, #ffffff);
      text-align: right;
      overflow-wrap: anywhere;
    }

    @media (max-width: 600px) {
      .card-container {
        padding: 16px;
      }

      .processes-grid {
        grid-template-columns: 1fr;
        gap: 14px;
      }

      .process-card {
        padding: 16px;
      }

      .section-header {
        margin-bottom: 16px;
      }

      h3 {
        font-size: 1rem;
      }

      .subtitle {
        font-size: 0.75rem;
      }
    }
  `]
})
export class ProcessStatusComponent {
  private sensorService = inject(SensorService);

  decoction = this.sensorService.decoction;
  tank = this.sensorService.tank;
  cleaning = this.sensorService.cleaning;
  serviceEnabled = this.sensorService.serviceEnabled;
  coffeeStrength = this.sensorService.coffeeStrength;

  decoctionBadgeLabel = computed(() => {
    switch (this.decoction()) {
      case 'brewed': return 'BREWED & READY';
      case 'preparing': return 'PERCOLATING';
      case 'tank_empty': return 'POWDER EMPTY';
      default: return 'STANDBY';
    }
  });

  decoctionBadgeClass = computed(() => {
    switch (this.decoction()) {
      case 'brewed': return 'success';
      case 'preparing': return 'warning';
      case 'tank_empty': return 'danger';
      default: return 'idle';
    }
  });

  tankBadgeLabel = computed(() => {
    switch (this.tank()) {
      case 'filled': return 'RESERVOIR FULL';
      case 'filling': return 'PUMPING IN';
      case 'stopped': return 'REFILL STOPPED';
      default: return 'LEVEL NORMAL';
    }
  });

  tankBadgeClass = computed(() => {
    switch (this.tank()) {
      case 'filled': return 'success';
      case 'filling': return 'warning';
      case 'stopped': return 'danger';
      default: return 'idle';
    }
  });

  tankWaterHeight = computed(() => {
    switch (this.tank()) {
      case 'filled': return '85%';
      case 'filling': return '55%';
      case 'stopped': return '35%';
      default: return '70%';
    }
  });
}
