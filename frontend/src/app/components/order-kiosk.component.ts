
import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SensorService } from '../core/services/sensor.service';
import { MenuItem, Order } from '../core/models/machine-sensors.model';

interface DisplayDrink {
  id: number;
  key: 'coffee' | 'black_coffee' | 'milk' | 'hot_water';
  name: string;
  tagline: string;
  description: string;
  defaultPrice: number;
  icon: string;
  gradient: string;
  glow: string;
}

@Component({
  selector: 'app-order-kiosk',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="kiosk-container">

      @if (!serviceEnabled()) {
        <div class="service-alert-banner">
          <span class="alert-icon">⚠️</span>
          <div class="alert-text">
            <strong>Machine Currently Out of Service</strong>
            <span>Beverage dispensing is temporarily paused for maintenance.</span>
          </div>
        </div>
      }

      <div class="menu-header">
        <div class="title-wrap">
          <span class="sub-heading">Self-Service Coffee Station</span>
          <h2 class="main-heading">Select Your Beverage</h2>
        </div>

        <div class="kiosk-status-badge" [class.ready]="serviceEnabled()">
          <span class="pulse-dot"></span>
          <span>
            {{ serviceEnabled() ? 'Station Ready to Order' : 'Station Inactive' }}
          </span>
        </div>
      </div>

      <!-- Drink Menu -->
      <div class="drinks-grid">
        @for (drink of displayDrinks; track drink.id) {
          @let isReady = ready()[drink.key];
          @let price = getDrinkPrice(drink.id, drink.defaultPrice);
          @let isDispensing = dispensing()[drink.key];

          <div
            class="beverage-card"
            [class.unavailable]="isReady === false || !serviceEnabled()"
            [style.--drink-gradient]="drink.gradient"
            [style.--drink-glow]="drink.glow"
            (click)="onCardTap(drink.id, isReady)"
          >
            <div class="card-visual">
              <div class="icon-avatar">
                <span class="drink-emoji">{{ drink.icon }}</span>
              </div>

              <div class="price-tag">
                <span class="currency">₹</span>
                <span class="amount">{{ price }}</span>
              </div>
            </div>

            <div class="card-content">
              <span class="tagline">{{ drink.tagline }}</span>
              <h3 class="beverage-title">{{ drink.name }}</h3>
              <p class="beverage-desc">{{ drink.description }}</p>

              <div class="card-meta">
                @if (isReady === true) {
                  <span class="readiness-tag ready">
                    <span class="dot"></span> Optimum Temp
                  </span>
                } @else if (isReady === false) {
                  <span class="readiness-tag heating">
                    <span class="dot"></span> Heating Boiler
                  </span>
                } @else {
                  <span class="readiness-tag standby">
                    <span class="dot"></span> Standby
                  </span>
                }

                @if (isDispensing) {
                  <span class="readiness-tag pouring">
                    POURING NOW
                  </span>
                }
              </div>
            </div>

            <button
              class="order-action-btn"
              [disabled]="!serviceEnabled() || isOrdering() || isReady === false"
              (click)="$event.stopPropagation(); onSelectDrink(drink.id)"
            >
              @if (isReady === false) {
                <span>Boiler Heating...</span>
              } @else if (!serviceEnabled()) {
                <span>Out of Service</span>
              } @else {
                <span>Order {{ drink.name }} →</span>
              }
            </button>
          </div>
        }
      </div>

      <!-- Order Modal -->
      @if (order(); as ord) {
        <div class="order-modal-backdrop">
          <div class="order-modal-card">

            <div class="modal-header">
              <div class="modal-title-box">
                <span class="step-counter">
                  {{ getStepLabel(ord.state) }}
                </span>
                <h3 class="modal-title">
                  {{ ord.drink_name || 'Selected Drink' }}
                </h3>
              </div>

              @if (canCancel(ord.state)) {
                <button
                  class="back-menu-btn"
                  (click)="onCancelOrder()"
                  [disabled]="isCancelling()"
                  title="Cancel this order and return to menu"
                >
                  {{ isCancelling() ? 'Cancelling...' : '← Back to Menu' }}
                </button>
              }
            </div>

            <!-- STEP 1: Strength Selection -->
            @if (ord.state === 'awaiting_flavour') {
              <div class="step-content">
                <div class="step-prompt">
                  <span class="prompt-icon">☕</span>
                  <div>
                    <h4>Choose Your Coffee Strength</h4>
                    <p>Select your preferred decoction-to-milk balance</p>
                  </div>
                </div>

                <div class="strength-cards-grid">
                  <button
                    class="strength-card"
                    [class.selected]="selectedStrength() === 'light'"
                    (click)="selectedStrength.set('light')"
                  >
                    <span class="strength-indicator light"></span>
                    <span class="strength-name">Light</span>
                    <span class="strength-desc">
                      Smooth & gentle flavour, higher milk ratio
                    </span>
                  </button>

                  <button
                    class="strength-card"
                    [class.selected]="selectedStrength() === 'medium'"
                    (click)="selectedStrength.set('medium')"
                  >
                    <span class="strength-indicator medium"></span>
                    <span class="strength-name">Medium</span>
                    <span class="strength-desc">
                      Classic South Indian balanced aromatic roast
                    </span>
                  </button>

                  <button
                    class="strength-card"
                    [class.selected]="selectedStrength() === 'strong'"
                    (click)="selectedStrength.set('strong')"
                  >
                    <span class="strength-indicator strong"></span>
                    <span class="strength-name">Strong</span>
                    <span class="strength-desc">
                      Bold & intense decoction kick for coffee lovers
                    </span>
                  </button>
                </div>

                <div class="step-action-bar">
                  <button
                    class="primary-confirm-btn"
                    (click)="onConfirmStrength()"
                  >
                    Confirm & Proceed to Payment →
                  </button>
                </div>
              </div>
            }

            <!-- STEP 2: UPI Payment -->
            @if (ord.state === 'awaiting_payment') {
              <div class="step-content text-center">
                <div class="step-prompt center">
                  <h4>Scan & Pay via UPI</h4>
                  <p>
                    Open GPay, PhonePe, Paytm, or any BHIM UPI app on your phone
                  </p>
                </div>

                <div class="payment-box">
                  <div class="amount-pill">
                    <span class="curr">Amount to Pay:</span>
                    <span class="val">₹{{ ord.price_rupees || 20 }}</span>
                  </div>

                  <div class="qr-code-frame">
                    <img
                      [src]="qrUrl"
                      alt="UPI QR Code"
                      class="qr-image"
                      (error)="onQrError($event)"
                    />
                    <div class="scan-frame-corners"></div>
                  </div>

                  <span class="upi-id-tag">
                    Accepted: All BHIM / UPI / BharatQR Apps
                  </span>

                  <div class="dev-pay-shortcut">
                    <button
                      class="dev-mock-pay-btn"
                      (click)="onDevPay(ord.qr_id)"
                      title="Simulate payment confirmation"
                    >
                      ⚡ Simulate UPI Payment (Test Mode)
                    </button>
                  </div>
                </div>
              </div>
            }

            <!-- STEP 3: Ready to Start -->
            @if (ord.state === 'ready_to_start') {
              <div class="step-content text-center">
                <div class="success-check-badge">✓</div>

                <div class="step-prompt center">
                  <h4 class="ready-title">Payment Confirmed!</h4>
                  <p class="ready-sub">
                    Please place your 150ml coffee cup on the dispensing tray.
                  </p>
                </div>

                <div class="cup-placement-graphic">
                  <div class="nozzle">
                    <div class="nozzle-tip"></div>
                  </div>

                  <div class="cup-slot">
                    <div class="coffee-cup-silhouette">☕</div>
                    <span class="tray-label">DISPENSING TRAY</span>
                  </div>
                </div>

                <div class="step-action-bar center">
                  <button
                    class="dispense-start-btn"
                    (click)="onStartDispense()"
                  >
                    <span class="play-triangle">▶</span>
                    <span>Start Dispense Now</span>
                  </button>
                </div>
              </div>
            }

            <!-- STEP 4: Dispensing -->
            @if (ord.state === 'dispensing') {
              <div class="step-content text-center">
                <div class="brewing-animation-box">
                  <div class="steam-stream">
                    <span class="steam s1">~</span>
                    <span class="steam s2">~</span>
                    <span class="steam s3">~</span>
                  </div>

                  <div class="pouring-flow"></div>

                  <div class="cup-fill-container">
                    <div class="liquid-fill"></div>
                  </div>
                </div>

                <h4 class="dispensing-title">
                  Brewing Your {{ ord.drink_name }}
                </h4>

                <p class="dispensing-sub">
                  Fresh decoction and steamed milk are pouring into your cup...
                </p>

                <div class="safety-notice">
                  <span class="warn-dot"></span>
                  <span>Please do not move or touch the cup while pouring</span>
                </div>
              </div>
            }

            <!-- STEP 5: Done -->
            @if (ord.state === 'done') {
              <div class="step-content text-center">
                <div class="celebrate-badge">☕</div>

                <h4 class="done-title">Enjoy Your Drink!</h4>

                <p class="done-sub">
                  Your fresh {{ ord.drink_name }} has been dispensed and is ready to enjoy.
                </p>

                <div class="done-actions">
                  <button
                    class="primary-confirm-btn"
                    (click)="onDismissDone()"
                  >
                    Done & Return to Menu
                  </button>
                </div>
              </div>
            }

            <!-- Failure States -->
            @if (isFailedState(ord.state)) {
              <div class="step-content text-center">
                <div class="failure-badge">✕</div>

                <h4 class="fail-title">
                  {{ getFailTitle(ord.state) }}
                </h4>

                <p class="fail-sub">
                  {{ ord.note || 'The order could not be completed. Any deducted amount will be refunded.' }}
                </p>

                <div class="done-actions">
                  <button
                    class="cancel-modal-btn broad"
                    (click)="onDismissDone()"
                  >
                    Return to Menu
                  </button>
                </div>
              </div>
            }

            <!-- Unexpected State Fallback -->
            @if (!isKnownState(ord.state)) {
              <div class="step-content text-center">
                <div class="failure-badge">!</div>

                <h4 class="fail-title">Order Status Unavailable</h4>

                <p class="fail-sub">
                  The backend returned an order state that this screen does not recognize:
                  <strong>{{ ord.state }}</strong>
                </p>

                <p class="fail-sub">
                  Please try returning to the menu. If cancellation is not supported
                  for this state, the backend will report an error.
                </p>

                <button
                  class="back-menu-btn fallback-back-btn"
                  (click)="onCancelOrder()"
                  [disabled]="isCancelling()"
                >
                  {{ isCancelling() ? 'Cancelling...' : '← Back to Menu' }}
                </button>
              </div>
            }

          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .kiosk-container {
      display: flex;
      flex-direction: column;
      gap: 24px;
    }

    .service-alert-banner {
      display: flex;
      align-items: center;
      gap: 14px;
      background: rgba(239, 68, 68, 0.15);
      border: 1px solid rgba(239, 68, 68, 0.35);
      border-radius: var(--radius-md);
      padding: 16px 20px;
      color: #fca5a5;
    }

    .alert-icon { font-size: 1.6rem; }

    .alert-text strong {
      display: block;
      font-size: 0.95rem;
      color: #fff;
    }

    .alert-text span { font-size: 0.8rem; }

    .menu-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      padding: 10px 0;
      flex-wrap: wrap;
      gap: 16px;
    }

    .sub-heading {
      font-size: 0.82rem;
      font-weight: 700;
      color: var(--accent-cyan);
      text-transform: uppercase;
      letter-spacing: 0.08em;
    }

    .main-heading {
      font-size: 1.85rem;
      font-weight: 800;
      color: var(--text-main);
      letter-spacing: -0.02em;
      margin: 4px 0;
    }

    .heading-desc {
      font-size: 0.9rem;
      color: var(--text-muted);
    }

    .kiosk-status-badge {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.82rem;
      font-weight: 700;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid var(--border-subtle);
      padding: 8px 16px;
      border-radius: var(--radius-pill);
      color: var(--text-dim);
    }

    .kiosk-status-badge.ready {
      background: rgba(16, 185, 129, 0.12);
      border-color: rgba(16, 185, 129, 0.3);
      color: var(--accent-green);
    }

    .pulse-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: currentColor;
      box-shadow: 0 0 8px currentColor;
    }

    .drinks-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 24px;
    }

    .beverage-card {
      background: var(--bg-card);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-lg);
      padding: 24px;
      display: flex;
      flex-direction: column;
      position: relative;
      overflow: hidden;
      cursor: pointer;
      touch-action: manipulation;
      transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    }

    .beverage-card:hover:not(.unavailable) {
      border-color: var(--border-bright);
      transform: translateY(-4px);
      box-shadow: 0 12px 35px var(--drink-glow);
    }

    .beverage-card.unavailable {
      opacity: 0.6;
      filter: grayscale(0.4);
    }

    .card-visual {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 20px;
    }

    .icon-avatar {
      width: 64px;
      height: 64px;
      border-radius: var(--radius-md);
      background: var(--drink-gradient);
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 8px 20px var(--drink-glow);
    }

    .drink-emoji { font-size: 2.2rem; }

    .price-tag {
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid var(--border-subtle);
      padding: 6px 14px;
      border-radius: var(--radius-pill);
      display: flex;
      align-items: baseline;
      gap: 2px;
    }

    .currency {
      font-size: 0.85rem;
      font-weight: 700;
      color: var(--accent-cyan);
    }

    .amount {
      font-family: var(--font-mono);
      font-size: 1.35rem;
      font-weight: 800;
      color: var(--text-main);
    }

    .card-content {
      flex: 1;
      display: flex;
      flex-direction: column;
      margin-bottom: 20px;
    }

    .tagline {
      font-size: 0.74rem;
      font-weight: 700;
      color: var(--accent-amber);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    .beverage-title {
      font-size: 1.25rem;
      font-weight: 800;
      color: var(--text-main);
      margin: 4px 0 8px;
    }

    .beverage-desc {
      font-size: 0.84rem;
      color: var(--text-muted);
      line-height: 1.45;
      margin-bottom: 16px;
    }

    .card-meta {
      margin-top: auto;
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }

    .readiness-tag {
      font-size: 0.72rem;
      font-weight: 700;
      padding: 3px 10px;
      border-radius: var(--radius-pill);
      display: inline-flex;
      align-items: center;
      gap: 6px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .readiness-tag.ready {
      background: rgba(16, 185, 129, 0.15);
      color: var(--accent-green);
      border: 1px solid rgba(16, 185, 129, 0.3);
    }

    .readiness-tag.heating {
      background: rgba(245, 158, 11, 0.15);
      color: var(--accent-amber);
      border: 1px solid rgba(245, 158, 11, 0.3);
    }

    .readiness-tag.standby {
      background: rgba(148, 163, 184, 0.12);
      color: var(--text-muted);
      border: 1px solid rgba(148, 163, 184, 0.2);
    }

    .readiness-tag.pouring {
      background: rgba(6, 182, 212, 0.2);
      color: var(--accent-cyan);
      border: 1px solid rgba(6, 182, 212, 0.4);
      animation: pulseSlow 1.5s infinite;
    }

    .readiness-tag .dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: currentColor;
    }

    .order-action-btn {
      width: 100%;
      min-height: 48px;
      touch-action: manipulation;
      background: rgba(255, 255, 255, 0.07);
      border: 1px solid var(--border-bright);
      color: var(--text-main);
      font-size: 0.95rem;
      font-weight: 700;
      padding: 12px;
      border-radius: var(--radius-md);
      transition: all 0.2s ease;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }

    .order-action-btn:hover:not(:disabled) {
      background: var(--accent-cyan);
      color: #000;
      border-color: var(--accent-cyan);
      box-shadow: 0 4px 16px rgba(6, 182, 212, 0.35);
    }

    .order-action-btn:disabled {
      cursor: not-allowed;
      opacity: 0.5;
    }

    /* Modal */
    .order-modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(5, 8, 15, 0.85);
      backdrop-filter: blur(14px);
      z-index: 1000;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      animation: fadeIn 0.2s ease;
    }

    .order-modal-card {
      width: 100%;
      max-width: 540px;
      max-height: 90vh;
      overflow-y: auto;
      background: var(--bg-card);
      border: 1px solid var(--border-bright);
      border-radius: var(--radius-lg);
      padding: 32px;
      box-shadow: 0 25px 60px rgba(0, 0, 0, 0.6);
      display: flex;
      flex-direction: column;
      gap: 24px;
      position: relative;
    }

    .modal-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      border-bottom: 1px solid var(--border-subtle);
      padding-bottom: 16px;
    }

    .step-counter {
      font-size: 0.72rem;
      font-weight: 700;
      color: var(--accent-cyan);
      text-transform: uppercase;
      letter-spacing: 0.08em;
    }

    .modal-title {
      font-size: 1.45rem;
      font-weight: 800;
      color: var(--text-main);
      margin-top: 2px;
    }

    .back-menu-btn {
      flex-shrink: 0;
      font-size: 0.82rem;
      font-weight: 700;
      background: #f4a353;
      color: #1d4ed8;
      border: 1px solid #bfdbfe;
      padding: 9px 14px;
      border-radius: 10px;
      cursor: pointer;
      white-space: nowrap;
      transition: all 0.2s ease;
    }

    .back-menu-btn:hover:not(:disabled) {
      background: #dbeafe;
      color: #1e40af;
    }

    .back-menu-btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .fallback-back-btn {
      align-self: center;
    }

    .cancel-modal-btn {
      font-size: 0.78rem;
      font-weight: 700;
      background: rgba(239, 68, 68, 0.12);
      color: #fca5a5;
      border: 1px solid rgba(239, 68, 68, 0.3);
      padding: 6px 14px;
      border-radius: var(--radius-pill);
      transition: all 0.2s ease;
      cursor: pointer;
    }

    .cancel-modal-btn:hover {
      background: rgba(239, 68, 68, 0.25);
      color: #f4a353;
    }

    .cancel-modal-btn.broad {
      padding: 10px 24px;
      font-size: 0.88rem;
    }

    .step-content {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .step-content.text-center {
      align-items: center;
      text-align: center;
    }

    .step-prompt {
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .step-prompt.center {
      flex-direction: column;
      gap: 6px;
    }

    .prompt-icon { font-size: 2rem; }

    .step-prompt h4 {
      font-size: 1.15rem;
      font-weight: 700;
      color: var(--text-main);
    }

    .step-prompt p {
      font-size: 0.82rem;
      color: var(--text-muted);
    }

    /* Strength choices */
    .strength-cards-grid {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .strength-card {
      display: flex;
      flex-direction: column;
      background: rgba(255, 255, 255, 0.03);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-md);
      padding: 18px 20px;
      min-height: 64px;
      touch-action: manipulation;
      cursor: pointer;
      text-align: left;
      transition: all 0.2s ease;
      position: relative;
    }

    .strength-card:hover {
      background: rgba(255, 255, 255, 0.07);
      border-color: var(--border-bright);
    }

    .strength-card.selected {
      background: rgba(6, 182, 212, 0.12);
      border-color: var(--accent-cyan);
      box-shadow: 0 0 20px rgba(6, 182, 212, 0.25);
    }

    .strength-name {
      font-size: 1.05rem;
      font-weight: 700;
      color: var(--text-main);
    }

    .strength-desc {
      font-size: 0.78rem;
      color: var(--text-muted);
      margin-top: 2px;
    }

    .strength-indicator {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      margin-bottom: 6px;
    }

    .strength-indicator.light { background: #fbbf24; }
    .strength-indicator.medium { background: #b45309; }
    .strength-indicator.strong { background: #451a03; }

    .primary-confirm-btn {
      width: 100%;
      min-height: 52px;
      touch-action: manipulation;
      background: var(--accent-cyan);
      color: #000;
      font-size: 1rem;
      font-weight: 800;
      padding: 14px;
      border-radius: var(--radius-md);
      transition: all 0.2s ease;
      cursor: pointer;
    }

    .primary-confirm-btn:hover {
      background: #22d3ee;
      box-shadow: 0 4px 20px rgba(6, 182, 212, 0.4);
    }

    .step-action-bar { display: flex; width: 100%; }
    .step-action-bar.center { justify-content: center; }

    /* Payment */
    .payment-box {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
      width: 100%;
    }

    .amount-pill {
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid var(--border-subtle);
      padding: 8px 20px;
      border-radius: var(--radius-pill);
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .amount-pill .curr {
      font-size: 0.85rem;
      color: var(--text-muted);
    }

    .amount-pill .val {
      font-family: var(--font-mono);
      font-size: 1.4rem;
      font-weight: 800;
      color: var(--accent-green);
    }

    .qr-code-frame {
      width: 220px;
      height: 220px;
      background: #f4a353;
      border-radius: var(--radius-md);
      padding: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 8px 30px rgba(0, 0, 0, 0.4);
      position: relative;
    }

    .qr-image {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }

    .upi-id-tag {
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--text-dim);
    }

    .dev-pay-shortcut { margin-top: 8px; }

    .dev-mock-pay-btn {
      background: rgba(16, 185, 129, 0.15);
      color: var(--accent-green);
      border: 1px solid rgba(16, 185, 129, 0.35);
      font-size: 0.78rem;
      font-weight: 700;
      padding: 8px 16px;
      border-radius: var(--radius-sm);
      transition: all 0.2s ease;
      cursor: pointer;
    }

    .dev-mock-pay-btn:hover {
      background: var(--accent-green);
      color: #000;
    }

    /* Ready to start */
    .success-check-badge {
      width: 60px;
      height: 60px;
      border-radius: 50%;
      background: rgba(16, 185, 129, 0.15);
      color: var(--accent-green);
      font-size: 1.8rem;
      font-weight: 800;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 2px solid rgba(16, 185, 129, 0.4);
      margin-bottom: 8px;
    }

    .ready-title {
      font-size: 1.35rem;
      font-weight: 800;
      color: var(--accent-green);
    }

    .ready-sub {
      font-size: 0.88rem;
      color: var(--text-muted);
    }

    .cup-placement-graphic {
      width: 100%;
      background: rgba(0, 0, 0, 0.3);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-md);
      padding: 24px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      margin: 12px 0;
    }

    .nozzle {
      width: 20px;
      height: 16px;
      background: #64748b;
      border-radius: 2px 2px 0 0;
      position: relative;
    }

    .nozzle-tip {
      position: absolute;
      bottom: -6px;
      left: 6px;
      width: 8px;
      height: 6px;
      background: #94a3b8;
      border-radius: 0 0 2px 2px;
    }

    .cup-slot {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
    }

    .coffee-cup-silhouette {
      font-size: 3rem;
      animation: pulseSlow 2s infinite ease-in-out;
    }

    .tray-label {
      font-family: var(--font-mono);
      font-size: 0.68rem;
      color: var(--text-dim);
      letter-spacing: 0.08em;
    }

    .dispense-start-btn {
      background: linear-gradient(135deg, #10b981, #059669);
      color: #fff;
      font-size: 1.1rem;
      font-weight: 800;
      padding: 16px 36px;
      min-height: 56px;
      touch-action: manipulation;
      cursor: pointer;
      border-radius: var(--radius-pill);
      display: inline-flex;
      align-items: center;
      gap: 10px;
      transition: all 0.25s ease;
      box-shadow: 0 8px 24px rgba(16, 185, 129, 0.4);
    }

    .dispense-start-btn:hover {
      transform: scale(1.03);
      box-shadow: 0 12px 30px rgba(16, 185, 129, 0.6);
    }

    .play-triangle { font-size: 0.95rem; }

    /* Dispensing animation */
    .brewing-animation-box {
      width: 120px;
      height: 120px;
      margin: 10px auto;
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-end;
    }

    .steam-stream {
      position: absolute;
      top: 10px;
      display: flex;
      gap: 8px;
      font-size: 1.2rem;
      color: rgba(255, 255, 255, 0.4);
    }

    .steam.s1 { animation: wave 1.2s infinite ease-in-out; }
    .steam.s2 { animation: wave 1.5s infinite ease-in-out 0.2s; }
    .steam.s3 { animation: wave 1.3s infinite ease-in-out 0.4s; }

    .pouring-flow {
      width: 6px;
      height: 40px;
      background: linear-gradient(180deg, #d97706, #78350f);
      border-radius: 3px;
      animation: pulseSlow 0.6s infinite;
    }

    .cup-fill-container {
      width: 60px;
      height: 45px;
      border: 3px solid #94a3b8;
      border-top: none;
      border-radius: 0 0 12px 12px;
      position: relative;
      overflow: hidden;
      background: rgba(255, 255, 255, 0.05);
    }

    .liquid-fill {
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      background: #d97706;
      animation: fillCup 3s ease forwards;
    }

    @keyframes fillCup {
      0% { height: 10%; }
      100% { height: 85%; }
    }

    .dispensing-title {
      font-size: 1.3rem;
      font-weight: 800;
      color: var(--accent-cyan);
    }

    .dispensing-sub {
      font-size: 0.85rem;
      color: var(--text-muted);
    }

    .safety-notice {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.75rem;
      color: var(--accent-amber);
      background: rgba(245, 158, 11, 0.1);
      padding: 6px 14px;
      border-radius: var(--radius-pill);
      margin-top: 10px;
    }

    .warn-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--accent-amber);
      animation: pulseSlow 1s infinite;
    }

    /* Completed / failed */
    .celebrate-badge {
      font-size: 3.5rem;
      margin-bottom: 8px;
    }

    .done-title {
      font-size: 1.5rem;
      font-weight: 800;
      color: var(--accent-green);
    }

    .done-sub {
      font-size: 0.9rem;
      color: var(--text-muted);
      margin-bottom: 12px;
    }

    .failure-badge {
      width: 56px;
      height: 56px;
      border-radius: 50%;
      background: rgba(239, 68, 68, 0.15);
      color: var(--accent-red);
      font-size: 1.8rem;
      font-weight: 800;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 2px solid rgba(239, 68, 68, 0.4);
      margin-bottom: 12px;
    }

    .fail-title {
      font-size: 1.3rem;
      font-weight: 800;
      color: var(--accent-red);
    }

    .fail-sub {
      font-size: 0.85rem;
      color: var(--text-muted);
      margin-bottom: 16px;
    }

    .done-actions {
      width: 100%;
      display: flex;
      justify-content: center;
    }

    @media (max-width: 600px) {
      .order-modal-card {
        padding: 20px;
      }

      .modal-header {
        flex-direction: column;
      }

      .back-menu-btn {
        align-self: flex-start;
      }
    }
  `]
})
export class OrderKioskComponent {
  private sensorService = inject(SensorService);

  order = this.sensorService.currentOrder;
  menu = this.sensorService.menu;
  ready = this.sensorService.ready;
  dispensing = this.sensorService.dispensing;
  serviceEnabled = this.sensorService.serviceEnabled;
  isOrdering = this.sensorService.isOrderingActive;

  selectedStrength = signal<'light' | 'medium' | 'strong'>('medium');
  isCancelling = signal(false);

  get qrUrl(): string {
    return this.sensorService.getQrImageUrl();
  }

  displayDrinks: DisplayDrink[] = [
    {
      id: 1,
      key: 'coffee',
      name: 'Filter Coffee',
      tagline: 'Signature South Indian Decoction',
      description: '',
      defaultPrice: 20,
      icon: '☕',
      gradient: 'linear-gradient(135deg, #d97706, #92400e)',
      glow: 'rgba(217, 119, 6, 0.3)'
    },
    {
      id: 2,
      key: 'black_coffee',
      name: 'Black Coffee',
      tagline: 'Pure Decoction & Hot Water',
      description: '',
      defaultPrice: 15,
      icon: '🫖',
      gradient: 'linear-gradient(135deg, #78350f, #451a03)',
      glow: 'rgba(120, 53, 15, 0.3)'
    },
    {
      id: 3,
      key: 'milk',
      name: 'Hot Steamed Milk',
      tagline: 'Pure Dairy Nutrition',
      description: '',
      defaultPrice: 15,
      icon: '🥛',
      gradient: 'linear-gradient(135deg, #0284c7, #0369a1)',
      glow: 'rgba(2, 132, 199, 0.3)'
    },
    {
      id: 4,
      key: 'hot_water',
      name: 'Pure Hot Water',
      tagline: 'Purified Line Boiler',
      description: '',
      defaultPrice: 10,
      icon: '💧',
      gradient: 'linear-gradient(135deg, #0891b2, #0e7490)',
      glow: 'rgba(8, 145, 178, 0.3)'
    }
  ];

  getDrinkPrice(drinkId: number, fallback: number): number {
    const m = this.menu();

    if (m && m.items) {
      const item = m.items.find((i: MenuItem) => i.id === drinkId);

      if (item && item.price_rupees !== null && item.price_rupees !== undefined) {
        return item.price_rupees;
      }
    }

    return fallback;
  }

  onCardTap(drinkId: number, isReady: boolean | null) {
    if (this.serviceEnabled() && !this.isOrdering() && isReady !== false) {
      this.onSelectDrink(drinkId);
    }
  }

  onSelectDrink(drinkId: number) {
    if (this.isOrdering()) return;

    this.selectedStrength.set('medium');

    this.sensorService.selectDrink(drinkId).subscribe({
      next: () => {
        // Backend creates the order and sends order.updated via WebSocket.
      },
      error: (err) => {
        console.error('Failed to select drink:', err);
        alert('Could not start drink order. Please check machine status.');
      }
    });
  }

  onConfirmStrength() {
    this.sensorService.setOrderStrength(this.selectedStrength()).subscribe({
      next: () => { },
      error: (err) => {
        console.error('Failed to set strength:', err);
        alert('Could not save coffee strength. Please try again.');
      }
    });
  }

  onStartDispense() {
    this.sensorService.startDispense().subscribe({
      next: () => { },
      error: (err) => {
        console.error('Failed to start dispense:', err);
        alert(
          'Could not start dispensing: ' +
          (err.error?.error?.message || 'Check controller link')
        );
      }
    });
  }

  onCancelOrder() {
    if (this.isCancelling()) return;

    this.isCancelling.set(true);

    this.sensorService.cancelOrder().subscribe({
      next: () => {
        this.isCancelling.set(false);
        this.sensorService.currentOrder.set(null);
      },
      error: (err) => {
        this.isCancelling.set(false);
        console.error('Failed to cancel order:', err);

        alert(
          err.error?.error?.message ||
          'Could not cancel this order. Please check the backend.'
        );
      }
    });
  }

  onDevPay(qrId?: string | null) {
    if (!qrId) return;

    this.sensorService.payMockQr(qrId).subscribe({
      next: () => console.log('Mock payment simulated successfully!'),
      error: (err) => console.warn('Mock payment failed:', err)
    });
  }

  onDismissDone() {
    this.sensorService.currentOrder.set(null);
  }

  onQrError(event: Event) {
    console.warn('QR code loading error, will retry on next poll');
  }

  canCancel(state: string): boolean {
    return [
      'awaiting_flavour',
      'awaiting_payment',
      'ready_to_start'
    ].includes(state);
  }

  isFailedState(state: string): boolean {
    return [
      'cancelled',
      'payment_timeout',
      'payment_failed',
      'dispense_failed',
      'expired'
    ].includes(state);
  }

  isKnownState(state: string): boolean {
    return [
      'awaiting_flavour',
      'awaiting_payment',
      'ready_to_start',
      'dispensing',
      'done',
      'cancelled',
      'payment_timeout',
      'payment_failed',
      'dispense_failed',
      'expired'
    ].includes(state);
  }

  getFailTitle(state: string): string {
    switch (state) {
      case 'cancelled':
        return 'Order Cancelled';
      case 'payment_timeout':
        return 'Payment Window Expired';
      case 'payment_failed':
        return 'Payment Verification Failed';
      case 'dispense_failed':
        return 'Dispense Interrupted';
      default:
        return 'Order Incomplete';
    }
  }

  getStepLabel(state: string): string {
    switch (state) {
      case 'awaiting_flavour':
        return 'Step 1 of 3: Flavour Strength';
      case 'awaiting_payment':
        return 'Step 2 of 3: UPI Payment';
      case 'ready_to_start':
        return 'Step 3 of 3: Ready to Dispense';
      case 'dispensing':
        return 'Brewing in Progress';
      case 'done':
        return 'Order Complete';
      default:
        return 'Order Status';
    }
  }
}
