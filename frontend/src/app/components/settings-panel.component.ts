
import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpHeaders } from '@angular/common/http';
import { SensorService } from '../core/services/sensor.service';
import { DevControlsComponent } from './dev-controls.component';

@Component({
  selector: 'app-settings-panel',
  standalone: true,
  imports: [FormsModule, DevControlsComponent],
  template: `
    <div class="settings-page">
      <div class="settings-header">
        <div class="settings-title-block">
          <h2 class="settings-h2">⚙️ Admin Settings</h2>
          <span class="settings-sub">Authorised session · auto-expires in 5 min</span>
        </div>

        <button class="logout-btn" (click)="onLogout()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" stroke-width="2">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
            <polyline points="16 17 21 12 16 7"/>
            <line x1="21" y1="12" x2="9" y2="12"/>
          </svg>
          Lock Settings
        </button>
      </div>

      <div class="settings-grid">

        <!-- Coffee Settings -->
        <div class="settings-card">
          <div class="card-header">
            <span class="card-icon navy">☕</span>
            <div>
              <h3 class="card-title">Coffee Settings</h3>
              <p class="card-sub">Brew strength &amp; volume configuration</p>
            </div>
          </div>

          <div class="field-group">
            <label class="field-label">
              Strength Ratio
              <span class="field-unit">{{ coffeeStrengthInput }}%</span>
            </label>
            <input type="range" min="10" max="100" step="5"
              [(ngModel)]="coffeeStrengthInput"
              class="slider navy-slider"/>
            <div class="slider-marks">
              <span>Light</span><span>Medium</span><span>Strong</span>
            </div>
          </div>

          <div class="field-group">
            <label class="field-label">Total Quantity (ml)</label>
            <input type="number" [(ngModel)]="coffeeTotalQty"
              min="50" max="300" step="10" class="num-input"/>
          </div>

          <button class="action-btn navy-btn"
            (click)="saveCoffeeSettings()" [disabled]="isSaving()">
            {{ isSaving() ? 'Saving…' : 'Save Coffee Settings' }}
          </button>
        </div>

        <!-- Temperature Settings -->
        <div class="settings-card">
          <div class="card-header">
            <span class="card-icon amber">🌡️</span>
            <div>
              <h3 class="card-title">Temperature Setpoints</h3>
              <p class="card-sub">Boiler safe operating bands (°C)</p>
            </div>
          </div>

          <div class="temp-grid">
            <div class="temp-field-group">
              <span class="temp-label">Gemini Boiler <small>(max 85°C)</small></span>
              <div class="temp-range-row">
                <input type="number" [(ngModel)]="tempGeminiMin"
                  min="40" max="84" class="num-input sm" placeholder="Min"/>
                <span class="temp-dash">–</span>
                <input type="number" [(ngModel)]="tempGeminiMax"
                  min="41" max="85" class="num-input sm" placeholder="Max"/>
              </div>
            </div>

            <div class="temp-field-group">
              <span class="temp-label">Hot Water <small>(max 80°C)</small></span>
              <div class="temp-range-row">
                <input type="number" [(ngModel)]="tempHotWaterMin"
                  min="40" max="79" class="num-input sm" placeholder="Min"/>
                <span class="temp-dash">–</span>
                <input type="number" [(ngModel)]="tempHotWaterMax"
                  min="41" max="80" class="num-input sm" placeholder="Max"/>
              </div>
            </div>

            <div class="temp-field-group">
              <span class="temp-label">Cup Warmer <small>(max 95°C)</small></span>
              <div class="temp-range-row">
                <input type="number" [(ngModel)]="tempWarmerMin"
                  min="40" max="94" class="num-input sm" placeholder="Min"/>
                <span class="temp-dash">–</span>
                <input type="number" [(ngModel)]="tempWarmerMax"
                  min="41" max="95" class="num-input sm" placeholder="Max"/>
              </div>
            </div>

            <div class="temp-field-group">
              <span class="temp-label">Milk Reservoir <small>(max 90°C)</small></span>
              <div class="temp-range-row">
                <input type="number" [(ngModel)]="tempMilkMin"
                  min="40" max="89" class="num-input sm" placeholder="Min"/>
                <span class="temp-dash">–</span>
                <input type="number" [(ngModel)]="tempMilkMax"
                  min="41" max="90" class="num-input sm" placeholder="Max"/>
              </div>
            </div>
          </div>

          <button class="action-btn navy-btn"
            (click)="saveTempSettings()" [disabled]="isSaving()">
            {{ isSaving() ? 'Saving…' : 'Save Temperature Setpoints' }}
          </button>
        </div>

        <!-- Payment Settings -->
        <div class="settings-card">
          <div class="card-header">
            <span class="card-icon green">💳</span>
            <div>
              <h3 class="card-title">Payment &amp; Pricing</h3>
              <p class="card-sub">UPI toggle and drink prices (₹)</p>
            </div>
          </div>

          <div class="field-group">
            <div class="toggle-row">
              <span class="field-label">UPI Payment</span>
              <label class="toggle-switch">
                <input type="checkbox" [(ngModel)]="upiEnabled"/>
                <span class="toggle-track"></span>
              </label>
            </div>
          </div>

          <div class="price-grid">
            <div class="price-field">
              <label class="field-label">Coffee ☕</label>
              <div class="price-input-wrap">
                <span class="price-symbol">₹</span>
                <input type="number" [(ngModel)]="priceCoffee"
                  min="0" max="500" class="num-input price-num"/>
              </div>
            </div>

            <div class="price-field">
              <label class="field-label">Black Coffee ☕</label>
              <div class="price-input-wrap">
                <span class="price-symbol">₹</span>
                <input type="number" [(ngModel)]="priceBlackCoffee"
                  min="0" max="500" class="num-input price-num"/>
              </div>
            </div>

            <div class="price-field">
              <label class="field-label">Milk 🥛</label>
              <div class="price-input-wrap">
                <span class="price-symbol">₹</span>
                <input type="number" [(ngModel)]="priceMilk"
                  min="0" max="500" class="num-input price-num"/>
              </div>
            </div>

            <div class="price-field">
              <label class="field-label">Hot Water 💧</label>
              <div class="price-input-wrap">
                <span class="price-symbol">₹</span>
                <input type="number" [(ngModel)]="priceHotWater"
                  min="0" max="500" class="num-input price-num"/>
              </div>
            </div>
          </div>

          <button class="action-btn navy-btn"
            (click)="savePaymentSettings()" [disabled]="isSaving()">
            {{ isSaving() ? 'Saving…' : 'Save Payment Settings' }}
          </button>
        </div>

        <!-- Maintenance -->
        <div class="settings-card">
          <div class="card-header">
            <span class="card-icon red">🔧</span>
            <div>
              <h3 class="card-title">Maintenance</h3>
              <p class="card-sub">Machine cycles and dispense counter management</p>
            </div>
          </div>

          <div class="maint-actions">
            <button class="maint-btn" (click)="triggerCleaning()">
              <span class="maint-icon">🧹</span>
              <div class="maint-text">
                <strong>Cleaning Cycle</strong>
                <small>Flush &amp; sanitise all channels</small>
              </div>
            </button>

            <button class="maint-btn" (click)="triggerTankFill()">
              <span class="maint-icon">💧</span>
              <div class="maint-text">
                <strong>Tank Fill</strong>
                <small>Trigger water tank refill pump</small>
              </div>
            </button>

            <button class="maint-btn danger-btn" (click)="confirmResetCounts()">
              <span class="maint-icon">🔄</span>
              <div class="maint-text">
                <strong>Reset Dispense Counts</strong>
                <small>Zero all lifetime counters</small>
              </div>
            </button>

            <button class="maint-btn" (click)="refreshSettings()">
              <span class="maint-icon">🔃</span>
              <div class="maint-text">
                <strong>Refresh from Controller</strong>
                <small>Re-sync all settings from hardware</small>
              </div>
            </button>
          </div>

          @if (maintMsg()) {
            <div class="maint-feedback"
              [class.success]="maintSuccess()"
              [class.error]="!maintSuccess()">
              {{ maintMsg() }}
            </div>
          }
        </div>

        <!-- Service Mode -->
        <div class="settings-card">
          <div class="card-header">
            <span class="card-icon purple">⚡</span>
            <div>
              <h3 class="card-title">Service Mode</h3>
              <p class="card-sub">Enable or disable drink dispensing</p>
            </div>
          </div>

          <div class="service-toggle-area">
            <div class="service-status"
              [class.enabled]="serviceEnabled()"
              [class.disabled]="!serviceEnabled()">
              <span class="service-dot"></span>
              <span class="service-label">
                {{ serviceEnabled()
                  ? 'Service ENABLED — Machine is accepting orders'
                  : 'Service DISABLED — Machine is offline' }}
              </span>
            </div>

            <button class="action-btn"
              [class.navy-btn]="!serviceEnabled()"
              [class.danger-btn-solid]="serviceEnabled()"
              (click)="toggleServiceMode()">
              {{ serviceEnabled() ? '🔴 Disable Service' : '🟢 Enable Service' }}
            </button>
          </div>
        </div>

        <!-- Change PIN -->
        <div class="settings-card">
          <div class="card-header">
            <span class="card-icon navy">🔑</span>
            <div>
              <h3 class="card-title">Change Settings PIN</h3>
              <p class="card-sub">Update the admin access PIN</p>
            </div>
          </div>

          <div class="field-group">
            <label class="field-label">Current PIN</label>
            <input type="password" [(ngModel)]="oldPin"
              maxlength="8" class="num-input"
              placeholder="Current PIN" inputmode="numeric"/>
          </div>

          <div class="field-group">
            <label class="field-label">New PIN</label>
            <input type="password" [(ngModel)]="newPin"
              maxlength="8" class="num-input"
              placeholder="New PIN (4-8 digits)" inputmode="numeric"/>
          </div>

          <div class="field-group">
            <label class="field-label">Confirm New PIN</label>
            <input type="password" [(ngModel)]="confirmPin"
              maxlength="8" class="num-input"
              placeholder="Confirm new PIN" inputmode="numeric"/>
          </div>

          @if (pinChangeMsg()) {
            <div class="maint-feedback"
              [class.success]="pinChangeSuccess()"
              [class.error]="!pinChangeSuccess()">
              {{ pinChangeMsg() }}
            </div>
          }

          <button class="action-btn navy-btn"
            (click)="changePin()" [disabled]="isSaving()">
            {{ isSaving() ? 'Updating…' : 'Update PIN' }}
          </button>
        </div>

        <!-- Backend Connection -->
        <div class="settings-card">
          <div class="card-header">
            <span class="card-icon navy">🌐</span>
            <div>
              <h3 class="card-title">Backend Connection</h3>
              <p class="card-sub">WebSocket &amp; REST API server endpoint</p>
            </div>
          </div>

          <div class="field-group">
            <label class="field-label">Server Host:Port</label>
            <div class="input-row">
              <input type="text" [(ngModel)]="serverHostInput"
                placeholder="127.0.0.1:8000"
                class="num-input flex1"/>
              <button class="action-btn navy-btn compact-btn"
                (click)="saveServer()">Connect</button>
            </div>
            <span class="field-hint">
              Target: ws://{{ serverHostInput }}/ws
            </span>
          </div>
        </div>

        <!-- Developer Simulator -->
        <div class="settings-card dev-card">
          <div class="card-header collapsible"
            (click)="showDev.update(v => !v)">
            <span class="card-icon amber">🧪</span>
            <div>
              <h3 class="card-title">Developer Simulator</h3>
              <p class="card-sub">Inject test events into the machine controller</p>
            </div>
            <span class="collapse-arrow" [class.open]="showDev()">▾</span>
          </div>

          @if (showDev()) {
            <app-dev-controls></app-dev-controls>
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

    .settings-page {
      display: flex;
      flex-direction: column;
      gap: 24px;
      padding: 8px 0;
      animation: fadeIn 0.3s ease;
    }

    @keyframes fadeIn {
      from { opacity: 0; transform: translateY(8px); }
      to { opacity: 1; transform: none; }
    }

    /* Header glass panel */
    .settings-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      padding: 20px 24px;
      background: var(--glass-background, rgba(244, 126, 90, 0.477));
      border: 1px solid rgba(255, 255, 255, 0.4);
      border-radius: 16px;
      box-shadow: 0 8px 24px rgba(70, 35, 10, 0.12);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
    }

    .settings-h2 {
      font-size: 1.3rem;
      font-weight: 800;
      color: #ffffff;
      margin: 0;
      text-shadow: 0 2px 5px rgba(70, 35, 10, 0.18);
    }

    .settings-sub {
      font-size: 0.78rem;
      color: #fffaf5;
      display: block;
      margin-top: 2px;
    }

    .settings-title-block {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .logout-btn {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 20px;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.25);
      border: 1.5px solid rgba(255, 255, 255, 0.55);
      color: #9f2525;
      font-weight: 700;
      font-size: 0.85rem;
      transition: all 0.2s ease;
      touch-action: manipulation;
      cursor: pointer;
    }

    .logout-btn:hover {
      background: #dc2626;
      color: #fff;
      border-color: #dc2626;
    }

    .logout-btn:active { transform: scale(0.96); }

    /* Settings card grid */
    .settings-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 360px), 1fr));
      gap: 20px;
      align-items: stretch;
    }

    /* Main orange glass cards */
    .settings-card {
      min-width: 0;
      background: var(--glass-background, rgba(244, 126, 90, 0.477));
      border: 1px solid rgba(255, 255, 255, 0.4);
      border-radius: 18px;
      padding: 24px;
      display: flex;
      flex-direction: column;
      gap: 16px;
      box-shadow:
        0 8px 24px rgba(70, 35, 10, 0.12),
        inset 0 1px 0 rgba(255, 255, 255, 0.2);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      transition: background 0.2s ease, box-shadow 0.2s ease;
    }

    .settings-card:hover {
      background: rgba(244, 126, 90, 0.55);
      box-shadow: 0 12px 28px rgba(70, 35, 10, 0.16);
    }

    .card-header {
      display: flex;
      align-items: flex-start;
      gap: 14px;
      min-width: 0;
    }

    .card-header.collapsible {
      cursor: pointer;
      user-select: none;
    }

    .collapse-arrow {
      margin-left: auto;
      font-size: 1.1rem;
      color: #754323;
      transition: transform 0.2s ease;
    }

    .collapse-arrow.open { transform: rotate(180deg); }

    .card-icon {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.3rem;
      flex-shrink: 0;
      background: rgba(255, 255, 255, 0.25);
      border: 1px solid rgba(255, 255, 255, 0.5);
      box-shadow: 0 3px 8px rgba(70, 35, 10, 0.08);
    }

    .card-icon.navy,
    .card-icon.amber,
    .card-icon.green,
    .card-icon.red,
    .card-icon.purple {
      background: rgba(255, 255, 255, 0.25);
      border-color: rgba(255, 255, 255, 0.5);
    }

    .card-title {
      font-size: 1rem;
      font-weight: 700;
      color: #ffffff;
      margin: 0;
      text-shadow: 0 1px 3px rgba(70, 35, 10, 0.15);
    }

    .card-sub {
      font-size: 0.78rem;
      color: #fffaf5;
      margin: 2px 0 0;
    }

    .field-group {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .field-label {
      font-size: 0.8rem;
      font-weight: 600;
      color: #5b3219;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }

    .field-unit { font-weight: 700; color: #754323; }
    .field-hint { font-size: 0.72rem; color: #fffaf5; font-family: monospace; overflow-wrap: anywhere; }

    /* Inputs */
    .num-input {
      box-sizing: border-box;
      width: 100%;
      min-width: 0;
      padding: 10px 14px;
      border: 1.5px solid rgba(255, 255, 255, 0.6);
      border-radius: 10px;
      font-size: 0.95rem;
      color: #5b3219;
      background: rgba(255, 255, 255, 0.48);
      outline: none;
      transition: border-color 0.2s ease, background 0.2s ease, box-shadow 0.2s ease;
      user-select: text;
      -webkit-user-select: text;
    }

    .num-input::placeholder {
      color: rgba(91, 50, 25, 0.55);
    }

    .num-input:focus {
      border-color: #754323;
      background: rgba(255, 255, 255, 0.72);
      box-shadow: 0 0 0 3px rgba(117, 67, 35, 0.12);
    }

    .num-input.sm { width: 80px; text-align: center; }
    .num-input.flex1 { flex: 1; }
    .num-input.price-num { padding-left: 28px; }

    .slider.navy-slider {
      width: 100%;
      height: 6px;
      border-radius: 3px;
      accent-color: #754323;
      cursor: pointer;
    }

    .slider-marks {
      display: flex;
      justify-content: space-between;
      font-size: 0.72rem;
      color: #fffaf5;
    }

    /* UPI toggle */
    .toggle-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 10px 14px;
      background: rgba(255, 255, 255, 0.22);
      border: 1.5px solid rgba(255, 255, 255, 0.4);
      border-radius: 10px;
    }

    .toggle-switch {
      position: relative;
      width: 48px;
      height: 26px;
    }

    .toggle-switch input {
      position: absolute;
      opacity: 0;
      width: 0;
      height: 0;
    }

    .toggle-track {
      position: absolute;
      inset: 0;
      border-radius: 13px;
      background: rgba(91, 50, 25, 0.35);
      cursor: pointer;
      transition: 0.3s;
    }

    .toggle-track::after {
      content: '';
      position: absolute;
      width: 20px;
      height: 20px;
      left: 3px;
      top: 3px;
      background: #fff;
      border-radius: 50%;
      transition: 0.3s;
      box-shadow: 0 1px 4px rgba(0,0,0,0.2);
    }

    .toggle-switch input:checked + .toggle-track {
      background: #754323;
    }

    .toggle-switch input:checked + .toggle-track::after {
      transform: translateX(22px);
    }

    .toggle-switch input:focus-visible + .toggle-track {
      outline: 3px solid rgba(117, 67, 35, 0.35);
      outline-offset: 3px;
    }

    .price-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }

    .price-field {
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
    }

    .price-input-wrap { position: relative; }

    .price-symbol {
      position: absolute;
      left: 10px;
      top: 50%;
      transform: translateY(-50%);
      font-weight: 700;
      color: #754323;
      font-size: 0.95rem;
      z-index: 1;
    }

    /* Temperature fields */
    .temp-grid { display: flex; flex-direction: column; gap: 12px; }
    .temp-field-group { display: flex; flex-direction: column; gap: 6px; }
    .temp-label { font-size: 0.8rem; font-weight: 600; color: #5b3219; }
    .temp-label small { font-weight: 400; color: #fffaf5; }
    .temp-range-row { display: flex; align-items: center; gap: 8px; }
    .temp-range-row .num-input { flex: 1; }
    .temp-dash { color: #754323; font-weight: 700; }

    /* Action buttons */
    .action-btn {
      padding: 12px 20px;
      border-radius: 10px;
      font-size: 0.88rem;
      font-weight: 700;
      transition: all 0.2s ease;
      touch-action: manipulation;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      cursor: pointer;
    }

    .action-btn:active { transform: scale(0.97); }
    .action-btn:disabled { opacity: 0.55; cursor: not-allowed; }

    .navy-btn {
      background: #754323;
      color: #fff;
      border: 1px solid #754323;
    }

    .navy-btn:hover:not(:disabled) {
      background: #5b3219;
      border-color: #5b3219;
    }

    .danger-btn-solid {
      background: #dc2626;
      color: #fff;
      border: 1px solid #dc2626;
    }

    .danger-btn-solid:hover:not(:disabled) {
      background: #b91c1c;
      border-color: #b91c1c;
    }

    .compact-btn { padding: 10px 16px; white-space: nowrap; }

    .input-row { display: flex; gap: 10px; align-items: center; min-width: 0; }

    /* Maintenance actions */
    .maint-actions { display: flex; flex-direction: column; gap: 10px; }

    .maint-btn {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 14px 18px;
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.22);
      border: 1.5px solid rgba(255, 255, 255, 0.45);
      color: #5b3219;
      font-size: 0.88rem;
      text-align: left;
      transition: all 0.2s ease;
      touch-action: manipulation;
      cursor: pointer;
    }

    .maint-btn:hover {
      border-color: rgba(255, 255, 255, 0.85);
      background: rgba(255, 255, 255, 0.42);
      transform: translateY(-1px);
    }

    .maint-btn:active { transform: scale(0.98); }

    .maint-btn.danger-btn { border-color: rgba(220, 38, 38, 0.4); }

    .maint-btn.danger-btn:hover {
      border-color: #dc2626;
      background: rgba(254, 226, 226, 0.7);
      color: #991b1b;
    }

    .maint-icon { font-size: 1.3rem; flex-shrink: 0; }
    .maint-text { display: flex; flex-direction: column; gap: 2px; }
    .maint-text strong { font-weight: 700; }
    .maint-text small { font-size: 0.72rem; color: rgba(91, 50, 25, 0.75); }

    /* Success and error feedback retain their status colors */
    .maint-feedback {
      padding: 10px 14px;
      border-radius: 8px;
      font-size: 0.82rem;
      font-weight: 600;
    }

    .maint-feedback.success {
      background: rgba(220, 252, 231, 0.88);
      border: 1px solid #86efac;
      color: #166534;
    }

    .maint-feedback.error {
      background: rgba(254, 226, 226, 0.9);
      border: 1px solid #fecaca;
      color: #991b1b;
    }

    /* Service status retains green/red indicators */
    .service-toggle-area { display: flex; flex-direction: column; gap: 14px; }

    .service-status {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 12px 16px;
      border-radius: 10px;
      font-size: 0.85rem;
      font-weight: 600;
    }

    .service-status.enabled {
      background: rgba(220, 252, 231, 0.88);
      border: 1px solid #86efac;
      color: #166534;
    }

    .service-status.disabled {
      background: rgba(254, 226, 226, 0.88);
      border: 1px solid #fecaca;
      color: #991b1b;
    }

    .service-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: currentColor;
      flex-shrink: 0;
      animation: pulseSlow 1.5s infinite;
    }

    @keyframes pulseSlow {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.5; }
    }

    .service-label { flex: 1; }

    /* Developer simulator */
    .dev-card { border-style: dashed; border-color: rgba(255, 255, 255, 0.75); }

    @media (max-width: 600px) {
      .settings-grid { grid-template-columns: 1fr; }
      .settings-card { padding: 18px; }
      .settings-header { padding: 16px; }
      .input-row { flex-wrap: wrap; }
      .input-row .compact-btn { flex: 1; }
      .price-grid { grid-template-columns: 1fr 1fr; }
    }

    @media (max-width: 380px) {
      .price-grid { grid-template-columns: 1fr; }
      .temp-range-row { gap: 5px; }
      .num-input.sm { width: 100%; }
    }

    @media (prefers-reduced-motion: reduce) {
      .settings-page,
      .service-dot {
        animation: none;
      }

      .settings-card,
      .action-btn,
      .maint-btn {
        transition: none;
      }
    }
  `]
})
export class SettingsPanelComponent implements OnInit {

  private sensorService = inject(SensorService);

  serviceEnabled = this.sensorService.serviceEnabled;
  coffeeStrength = computed(() => this.sensorService.coffeeStrength() ?? 50);

  isSaving = signal(false);
  maintMsg = signal('');
  maintSuccess = signal(false);
  pinChangeMsg = signal('');
  pinChangeSuccess = signal(false);
  showDev = signal(false);

  coffeeStrengthInput = 50;
  coffeeTotalQty = 150;

  tempGeminiMin = 78;
  tempGeminiMax = 84;
  tempHotWaterMin = 70;
  tempHotWaterMax = 78;
  tempWarmerMin = 80;
  tempWarmerMax = 92;
  tempMilkMin = 65;
  tempMilkMax = 82;

  upiEnabled = true;

  priceCoffee = 20;
  priceBlackCoffee = 15;
  priceMilk = 15;
  priceHotWater = 10;

  oldPin = '';
  newPin = '';
  confirmPin = '';

  serverHostInput = '127.0.0.1:8000';

  ngOnInit() {
    this.loadSettings();

    if (typeof window !== 'undefined') {
      const isDevPort = window.location.port === '4200';
      this.serverHostInput = isDevPort
        ? '127.0.0.1:8000'
        : window.location.host;
    }
  }

  private getAuthHeaders(): HttpHeaders {
    const token = this.sensorService.settingsToken();

    let headers = new HttpHeaders();

    if (token) {
      headers = headers.set(
        'Authorization',
        `Bearer ${token}`
      );
    }

    return headers;
  }

  loadSettings() {
    const base = this.sensorService.apiBaseUrl();
    const headers = this.getAuthHeaders();

    this.sensorService['http']
      .get<any>(`${base}/api/v1/settings`, { headers })
      .subscribe({
        next: (s) => {
          if (s.coffee) {
            this.coffeeStrengthInput =
              Math.round((s.coffee.strength_ratio ?? 0.5) * 100);
            this.coffeeTotalQty = s.coffee.total_quantity ?? 150;
          }

          if (s.temperature) {
            this.tempGeminiMin = s.temperature.gemini_min ?? 78;
            this.tempGeminiMax = s.temperature.gemini_max ?? 84;
            this.tempHotWaterMin = s.temperature.hot_water_min ?? 70;
            this.tempHotWaterMax = s.temperature.hot_water_max ?? 78;
            this.tempWarmerMin = s.temperature.warmer_min ?? 80;
            this.tempWarmerMax = s.temperature.warmer_max ?? 92;
            this.tempMilkMin = s.temperature.milk_min ?? 65;
            this.tempMilkMax = s.temperature.milk_max ?? 82;
          }

          if (s.payment) {
            this.upiEnabled = s.payment.upi_enabled ?? true;

            const p = s.payment.prices ?? {};

            this.priceCoffee = p.coffee ?? 20;
            this.priceBlackCoffee = p.black_coffee ?? 15;
            this.priceMilk = p.milk ?? 15;
            this.priceHotWater = p.hot_water ?? 10;
          }
        },
        error: (e) => console.warn('Failed to load settings:', e)
      });
  }

  saveCoffeeSettings() {
    this.isSaving.set(true);

    const base = this.sensorService.apiBaseUrl();
    const headers = this.getAuthHeaders();

    this.sensorService['http']
      .put(`${base}/api/v1/settings/coffee`, {
        strength_ratio: this.coffeeStrengthInput / 100,
        total_quantity: this.coffeeTotalQty
      }, { headers })
      .subscribe({
        next: () => {
          this.isSaving.set(false);
          this.showMaint('Coffee settings saved ✓', true);
        },
        error: (e) => {
          console.error('Coffee settings error:', e);
          this.isSaving.set(false);
          this.showMaint('Failed to save coffee settings', false);
        }
      });
  }

  saveTempSettings() {
    this.isSaving.set(true);

    const base = this.sensorService.apiBaseUrl();
    const headers = this.getAuthHeaders();

    this.sensorService['http']
      .put(`${base}/api/v1/settings/temperature`, {
        gemini_min: this.tempGeminiMin,
        gemini_max: this.tempGeminiMax,
        hot_water_min: this.tempHotWaterMin,
        hot_water_max: this.tempHotWaterMax,
        warmer_min: this.tempWarmerMin,
        warmer_max: this.tempWarmerMax,
        milk_min: this.tempMilkMin,
        milk_max: this.tempMilkMax
      }, { headers })
      .subscribe({
        next: () => {
          this.isSaving.set(false);
          this.showMaint('Temperature setpoints saved ✓', true);
        },
        error: (e) => {
          console.error('Temperature settings error:', e);
          this.isSaving.set(false);
          this.showMaint('Failed to save temperature setpoints', false);
        }
      });
  }

  savePaymentSettings() {
    this.isSaving.set(true);

    const base = this.sensorService.apiBaseUrl();
    const headers = this.getAuthHeaders();

    this.sensorService['http']
      .put(`${base}/api/v1/settings/payment`, {
        upi_enabled: this.upiEnabled,
        prices: {
          coffee: this.priceCoffee,
          black_coffee: this.priceBlackCoffee,
          milk: this.priceMilk,
          hot_water: this.priceHotWater
        }
      }, { headers })
      .subscribe({
        next: () => {
          this.isSaving.set(false);
          this.showMaint('Payment settings saved ✓', true);
        },
        error: (e) => {
          console.error('Payment settings error:', e);
          this.isSaving.set(false);
          this.showMaint('Failed to save payment settings', false);
        }
      });
  }

  triggerCleaning() {
    const base = this.sensorService.apiBaseUrl();
    const headers = this.getAuthHeaders();

    this.sensorService['http']
      .post(`${base}/api/v1/maintenance/cleaning`, {}, { headers })
      .subscribe({
        next: () => this.showMaint('Cleaning cycle triggered ✓', true),
        error: (e) => {
          console.error('Cleaning error:', e);
          this.showMaint('Failed to trigger cleaning cycle', false);
        }
      });
  }

  triggerTankFill() {
    const base = this.sensorService.apiBaseUrl();
    const headers = this.getAuthHeaders();

    this.sensorService['http']
      .post(`${base}/api/v1/maintenance/tank-fill`, {}, { headers })
      .subscribe({
        next: () => this.showMaint('Tank fill triggered ✓', true),
        error: (e) => {
          console.error('Tank fill error:', e);
          this.showMaint('Failed to trigger tank fill', false);
        }
      });
  }

  confirmResetCounts() {
    if (!confirm('Reset ALL dispense counters to zero? This cannot be undone.')) {
      return;
    }

    this.sensorService.resetCounts().subscribe({
      next: () => this.showMaint('Dispense counters reset to zero ✓', true),
      error: (e) => {
        console.error('Reset counts error:', e);
        this.showMaint('Failed to reset counters', false);
      }
    });
  }

  refreshSettings() {
    const base = this.sensorService.apiBaseUrl();
    const headers = this.getAuthHeaders();

    this.sensorService['http']
      .post(`${base}/api/v1/settings/refresh`, {}, { headers })
      .subscribe({
        next: () => {
          this.loadSettings();
          this.showMaint('Settings refreshed from controller ✓', true);
        },
        error: (e) => {
          console.error('Refresh settings error:', e);
          this.showMaint('Failed to refresh settings', false);
        }
      });
  }

  toggleServiceMode() {
    const base = this.sensorService.apiBaseUrl();
    const headers = this.getAuthHeaders();
    const newState = !this.serviceEnabled();

    this.sensorService['http']
      .post(`${base}/api/v1/admin/service-mode`,
        { enabled: newState },
        { headers }
      )
      .subscribe({
        next: () => this.sensorService.serviceEnabled.set(newState),
        error: (e) => {
          console.error('Service mode error:', e);
          this.showMaint('Failed to toggle service mode', false);
        }
      });
  }

  changePin() {
    if (!this.oldPin || !this.newPin || !this.confirmPin) {
      this.pinChangeMsg.set('All PIN fields are required');
      this.pinChangeSuccess.set(false);
      return;
    }

    if (!/^\d{4,8}$/.test(this.newPin)) {
      this.pinChangeMsg.set('New PIN must contain 4-8 digits');
      this.pinChangeSuccess.set(false);
      return;
    }

    if (this.newPin !== this.confirmPin) {
      this.pinChangeMsg.set('New PINs do not match');
      this.pinChangeSuccess.set(false);
      return;
    }

    this.isSaving.set(true);

    const base = this.sensorService.apiBaseUrl();
    const headers = this.getAuthHeaders();

    this.sensorService['http']
      .post(`${base}/api/v1/auth/pin/change`, {
        scope: 'settings',
        old_pin: this.oldPin,
        new_pin: this.newPin
      }, { headers })
      .subscribe({
        next: () => {
          this.isSaving.set(false);
          this.pinChangeMsg.set('PIN changed successfully ✓');
          this.pinChangeSuccess.set(true);

          this.oldPin = '';
          this.newPin = '';
          this.confirmPin = '';
        },
        error: (e) => {
          console.error('Change PIN error:', e);
          this.isSaving.set(false);
          this.pinChangeMsg.set('Failed to change PIN — check current PIN');
          this.pinChangeSuccess.set(false);
        }
      });
  }

  saveServer() {
    this.sensorService.setServerUrl(this.serverHostInput);
  }

  onLogout() {
    this.sensorService.logoutSettings();
  }

  private showMaint(msg: string, success: boolean) {
    this.maintMsg.set(msg);
    this.maintSuccess.set(success);

    setTimeout(() => {
      this.maintMsg.set('');
    }, 4000);
  }
}
