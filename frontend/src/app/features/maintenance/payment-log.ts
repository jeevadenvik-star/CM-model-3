
import { CommonModule } from '@angular/common';
import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  signal
} from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { StoreService } from '../../core/store.service';

type PaymentStatus = 'PAID' | 'FREE' | 'FAILED' | 'PENDING';

type QuickFilter =
  | 'TODAY'
  | 'YESTERDAY'
  | 'LAST_7'
  | 'LAST_30'
  | 'THIS_MONTH'
  | 'ALL';

interface SalesRecord {
  id: string;
  date: string;
  time: string;
  coffeeType: string;
  amount: number;
  paymentMethod: string;
  status: PaymentStatus;
}

interface CalendarDay {
  date: Date;
  value: string;
  dayNumber: number;
  selected: boolean;
  today: boolean;
}

interface PaymentSettingsResponse {
  upi_enabled: boolean;
  prices: Record<string, number>;
}

interface BackendOrder {
  id: string;
  created_at: number | string;
  drink: number | string;
  mode: string;
  price_rupees: number | null;
  state: string;
  paid: boolean;
  completed_at?: number | string | null;
  refund_needed?: boolean;
}

interface OrderHistoryResponse {
  items?: BackendOrder[];
  orders?: BackendOrder[];
  total?: number;
}

@Component({
  selector: 'app-payment-log',
  standalone: true,
  imports: [CommonModule],

  template: `
    <main class="sales-page">

      <!-- =========================================
           GEMINI SHARED GLASS HEADER
      ========================================= -->

      <header class="gemini-header">

        <div class="gemini-brand">
          <div class="gemini-brand-icon">☕</div>

          <div class="gemini-brand-details">
            <h1>GEMINI</h1>
            <span>AUTOMATIC COFFEE MACHINE</span>
          </div>
        </div>

        <div class="gemini-header-center">
          <div class="gemini-clock">{{ timeText() }}</div>
          <div class="gemini-date">{{ dateText() }}</div>
        </div>

        <div class="gemini-header-right">

          <div
            class="gemini-machine-status"
            [class.status-online]="store.controllerOnline()"
            [class.status-offline]="!store.controllerOnline()">

            <span class="gemini-status-dot"></span>

            {{ store.controllerOnline()
              ? 'CONNECTED'
              : 'DISCONNECTED' }}
          </div>

          <!-- WI-FI -->
          <button
            class="gemini-wifi-button"
            [class.wifi-good]="wifiLevel === 'good'"
            [class.wifi-medium]="wifiLevel === 'medium'"
            [class.wifi-low]="wifiLevel === 'low'"
            [class.wifi-unknown]="wifiLevel === 'unknown'"
            type="button"
            (click)="openWifi()">

            <svg
              class="gemini-wifi-icon"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true">

              <path
                d="M2 8.5C7.5 3.5 16.5 3.5 22 8.5"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"/>

              <path
                d="M5.5 12C9 8.8 15 8.8 18.5 12"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"/>

              <path
                d="M9 15.5C10.7 14 13.3 14 15 15.5"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"/>

              <circle
                cx="12"
                cy="19"
                r="1.5"
                fill="currentColor"/>
            </svg>

            <span class="gemini-wifi-details">
              <strong>WI-FI</strong>
              <small>{{ wifiText }}</small>
            </span>

            <span class="gemini-wifi-indicator"></span>
          </button>

          <!-- REFRESH -->
          <button
            class="gemini-header-button"
            type="button"
            [disabled]="loading"
            (click)="refresh()">

            <span class="gemini-button-icon">↻</span>

            <span class="header-button-details">
              <strong>REFRESH</strong>
              <small>Sales records</small>
            </span>
          </button>

        </div>
      </header>

      <!-- =========================================
           SCROLLABLE PAGE CONTENT
      ========================================= -->

      <div class="sales-content">

        <!-- PAGE TITLE -->
        <div class="page-heading">

          <div class="heading-left">

            <div class="heading-icon">📊</div>

            <div>
              <span class="eyebrow">
                MACHINE MANAGEMENT
              </span>

              <h2>Sales Log</h2>

              <p>
                Review coffee dispensing and payment records
              </p>
            </div>

          </div>

          <span class="page-badge">
            SALES MANAGEMENT
          </span>
        </div>

        <!-- STATUS MESSAGES -->
        @if (message) {

          <div
            class="status-message"
            [class.error]="messageType === 'error'"
            [class.success]="messageType === 'success'">

            <span class="message-icon">
              {{ messageType === 'error' ? '⚠' : '✓' }}
            </span>

            <span class="message-content">
              {{ message }}
            </span>

            <button
              type="button"
              class="message-close"
              aria-label="Dismiss message"
              (click)="clearMessage()">
              ×
            </button>

          </div>
        }

        <!-- =========================================
             PAYMENT CONFIGURATION
        ========================================= -->

        <section class="settings-card payment-card">

          <div class="payment-info">

            <div class="payment-icon">💳</div>

            <div>
              <span class="eyebrow">
                PAYMENT CONFIGURATION
              </span>

              <h2>Payment Required</h2>

              <p>
                Control whether customers must pay before
                coffee is dispensed.
              </p>
            </div>

          </div>

          <div class="payment-control">

            <div class="payment-status">

              <strong
                [class.payment-enabled]="paymentRequired"
                [class.payment-disabled]="!paymentRequired">

                {{ paymentLoaded
                  ? (paymentRequired ? 'PAYMENT ON' : 'PAYMENT OFF')
                  : 'LOADING' }}
              </strong>

              <small>
                {{ !paymentLoaded
                  ? 'Reading machine configuration'
                  : paymentRequired
                    ? 'Payment mandatory before dispensing'
                    : 'Free dispensing is enabled' }}
              </small>

            </div>

            <label class="switch payment-switch">

              <input
                type="checkbox"
                [checked]="paymentRequired"
                [disabled]="paymentSaving || !paymentLoaded"
                (change)="onPaymentToggle($event)"
                aria-label="Payment required">

              <span class="switch-slider"></span>

            </label>

          </div>

          <div
            class="payment-note"
            [class.free-mode]="!paymentRequired">

            <span>
              {{ paymentRequired ? '🔒' : '☕' }}
            </span>

            <p>
              {{ paymentRequired
                ? 'Payment is required before dispensing. Successful paid transactions are recorded in the Sales Log.'
                : 'Free dispensing is enabled. Completed orders without payment are displayed as free transactions.' }}
            </p>

          </div>

        </section>

        <!-- =========================================
             SALES SUMMARY
        ========================================= -->

        <section class="summary-grid">

          <article class="summary-card">

            <div class="summary-icon">☕</div>

            <div>
              <span>Total Transactions</span>
              <strong>{{ filteredRecords.length }}</strong>
            </div>

          </article>

          <article class="summary-card">

            <div class="summary-icon paid-icon">₹</div>

            <div>
              <span>Paid Transactions</span>
              <strong>{{ paidCount }}</strong>
            </div>

          </article>

          <article class="summary-card">

            <div class="summary-icon free-icon">🎁</div>

            <div>
              <span>Free Transactions</span>
              <strong>{{ freeCount }}</strong>
            </div>

          </article>

          <article class="summary-card">

            <div class="summary-icon revenue-icon">₹</div>

            <div>
              <span>Total Paid Sales</span>

              <strong>
                ₹{{ totalSales | number:'1.2-2' }}
              </strong>
            </div>

          </article>

        </section>

        <!-- =========================================
             TRANSACTION FILTERS
        ========================================= -->

        <section class="settings-card filter-panel">

          <div class="card-heading">

            <div>
              <span class="eyebrow">
                TRANSACTION FILTERS
              </span>

              <h2>Filter Transactions</h2>

              <p>
                Filter and review coffee dispensing records
              </p>
            </div>

            <button
              class="panel-refresh-btn"
              type="button"
              [disabled]="loading"
              (click)="refresh()">

              {{ loading ? 'Loading...' : '↻ Refresh' }}
            </button>

          </div>

          <!-- QUICK FILTERS -->
          <div class="quick-filter-section">

            <span class="field-label">
              QUICK DATE FILTERS
            </span>

            <div class="quick-filter-grid">

              @for (option of quickFilters; track option.value) {

                <button
                  type="button"
                  class="quick-filter-btn"
                  [class.active]="activeQuickFilter === option.value"
                  (click)="applyQuickFilter(option.value)">

                  {{ option.label }}
                </button>

              }

            </div>

          </div>

          <!-- CUSTOM DATE FILTERS -->
          <div class="custom-range-section">

            <span class="field-label">
              CUSTOM DATE RANGE
            </span>

            <div class="filter-controls">

              <div class="date-field">

                <label>FROM DATE</label>

                <button
                  type="button"
                  class="date-select-btn"
                  [class.date-selected]="fromDate"
                  (click)="openCalendar('from')">

                  <span>
                    {{ fromDate
                      ? formatDate(fromDate)
                      : 'Select start date' }}
                  </span>

                  <span class="calendar-icon">▦</span>
                </button>

              </div>

              <div class="date-field">

                <label>TO DATE</label>

                <button
                  type="button"
                  class="date-select-btn"
                  [class.date-selected]="toDate"
                  (click)="openCalendar('to')">

                  <span>
                    {{ toDate
                      ? formatDate(toDate)
                      : 'Select end date' }}
                  </span>

                  <span class="calendar-icon">▦</span>
                </button>

              </div>

              <div class="status-field">

                <label for="paymentStatusFilter">
                  PAYMENT STATUS
                </label>

                <select
                  id="paymentStatusFilter"
                  [value]="statusFilter"
                  (change)="onStatusChange($event)">

                  <option value="ALL">
                    All Transactions
                  </option>

                  <option value="PAID">Paid</option>
                  <option value="FREE">Free / No Payment</option>
                  <option value="FAILED">Failed</option>
                  <option value="PENDING">Pending</option>

                </select>

              </div>

              <button
                class="clear-btn"
                type="button"
                (click)="clearFilters()">

                Clear Filters
              </button>

            </div>

          </div>

          <div class="filter-footer">

            <span>
              Showing
              <strong>{{ filteredRecords.length }}</strong>
              transaction(s)
            </span>

            <span class="active-filter-text">
              {{ activeFilterDescription }}
            </span>

          </div>

        </section>

        <!-- =========================================
             SALES RECORDS
        ========================================= -->

        <section class="settings-card records-panel">

          <div class="card-heading">

            <div>

              <span class="eyebrow">
                TRANSACTION HISTORY
              </span>

              <h2>Dispensing Records</h2>

              <p>
                Paid and free coffee dispensing history
              </p>

            </div>

            <div class="card-icon">📋</div>

          </div>

          <div class="records-count-row">

            <span>
              TRANSACTION RECORDS
            </span>

            <strong>
              {{ filteredRecords.length }} RECORDS
            </strong>

          </div>

          @if (filteredRecords.length > 0) {

            <div class="table-wrapper">

              <table>

                <thead>
                  <tr>
                    <th>Transaction ID</th>
                    <th>Date</th>
                    <th>Time</th>
                    <th>Coffee Type</th>
                    <th>Amount</th>
                    <th>Payment Method</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>

                  @for (record of filteredRecords; track record.id) {

                    <tr>

                      <td class="transaction-id">
                        {{ record.id }}
                      </td>

                      <td>
                        {{ formatDate(record.date) }}
                      </td>

                      <td>
                        {{ record.time }}
                      </td>

                      <td class="coffee-name">
                        {{ record.coffeeType }}
                      </td>

                      <td class="amount">
                        ₹{{ record.amount | number:'1.2-2' }}
                      </td>

                      <td>
                        {{ record.paymentMethod }}
                      </td>

                      <td>

                        <span
                          class="status-badge"
                          [ngClass]="record.status.toLowerCase()">

                          {{ record.status }}
                        </span>

                      </td>

                    </tr>

                  }

                </tbody>

              </table>

            </div>

          } @else {

            <div class="empty-state">

              <div class="empty-icon">
                {{ loading ? '↻' : '📋' }}
              </div>

              <h3>
                {{ loading
                  ? 'Loading Sales Records'
                  : 'No Sales Records Found' }}
              </h3>

              <p>
                {{ loading
                  ? 'Reading order history from the backend.'
                  : 'No transactions match the current filters, or no records have been loaded.' }}
              </p>

              <button
                type="button"
                class="secondary-btn"
                (click)="clearFilters()">
                Clear Filters
              </button>

            </div>

          }

        </section>

      </div>

      <!-- =========================================
           MATCHING FOOTER
      ========================================= -->

      <footer class="menu-footer">

        <button
          class="footer-button"
          type="button"
          (click)="goBack()">

          <span class="footer-icon">←</span>
          Back
        </button>

        <span class="footer-brand">
          GEMINI <span>•</span> COFFEE SYSTEM
        </span>

        <button
          class="footer-button home-button"
          type="button"
          (click)="home()">

          <span class="footer-icon">⌂</span>
          Home
        </button>

      </footer>

    </main>

    <!-- =========================================
         GLASS CALENDAR MODAL
    ========================================= -->

    @if (calendarOpen) {

      <div
        class="calendar-overlay"
        (click)="closeCalendar()">

        <section
          class="calendar-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Select transaction date"
          (click)="$event.stopPropagation()">

          <header class="calendar-modal-header">

            <div>
              <span class="eyebrow">
                CUSTOM DATE RANGE
              </span>

              <h2>
                {{ selectedDateTarget === 'from'
                  ? 'Select Start Date'
                  : 'Select End Date' }}
              </h2>
            </div>

            <button
              type="button"
              class="close-calendar-btn"
              aria-label="Close calendar"
              (click)="closeCalendar()">
              ×
            </button>

          </header>

          <!-- FROM / TO -->
          <div class="date-target-switch">

            <button
              type="button"
              [class.target-active]="selectedDateTarget === 'from'"
              (click)="switchCalendarTarget('from')">

              <span>FROM</span>

              <strong>
                {{ fromDate
                  ? formatDate(fromDate)
                  : 'Not selected' }}
              </strong>
            </button>

            <button
              type="button"
              [class.target-active]="selectedDateTarget === 'to'"
              (click)="switchCalendarTarget('to')">

              <span>TO</span>

              <strong>
                {{ toDate
                  ? formatDate(toDate)
                  : 'Not selected' }}
              </strong>
            </button>

          </div>

          <!-- MONTH NAVIGATION -->
          <div class="calendar-month-header">

            <button
              class="month-nav-btn"
              type="button"
              aria-label="Previous month"
              (click)="changeMonth(-1)">
              ‹
            </button>

            <strong>
              {{ calendarMonthLabel }}
            </strong>

            <button
              class="month-nav-btn"
              type="button"
              aria-label="Next month"
              (click)="changeMonth(1)">
              ›
            </button>

          </div>

          <!-- DAYS -->
          <div class="calendar-grid">

            @for (day of weekdays; track day) {

              <div class="weekday">
                {{ day }}
              </div>

            }

            @for (day of calendarDays; track day.value) {

              <button
                type="button"
                class="calendar-day"
                [class.selected-day]="day.selected"
                [class.today-day]="day.today"
                [class.outside-month]="
                  day.date.getMonth() !== calendarMonth.getMonth()
                "
                (click)="selectCalendarDate(day)">

                {{ day.dayNumber }}
              </button>

            }

          </div>

          <!-- MODAL ACTIONS -->
          <div class="calendar-bottom">

            <button
              type="button"
              class="today-btn"
              (click)="selectToday()">
              Today
            </button>

            <div class="calendar-actions">

              <button
                type="button"
                class="cancel-calendar-btn"
                (click)="closeCalendar()">
                Cancel
              </button>

              <button
                type="button"
                class="apply-calendar-btn"
                (click)="applyCalendarSelection()">
                Apply Date
              </button>

            </div>

          </div>

        </section>

      </div>

    }
  `,

  styles: [`

    /* ============================================
       GEMINI SALES LOG
       MADRAS COFFEE PHOTO + GLASS THEME
       DESIGNED FOR 1024 x 600
    ============================================ */

    :host {
      display: block;
      position: fixed;
      inset: 0;

      width: 100vw;
      height: 100dvh;

      min-width: 0;
      min-height: 0;

      overflow: hidden;
    }

    .sales-page,
    .sales-page *,
    .sales-page *::before,
    .sales-page *::after,
    .calendar-overlay,
    .calendar-overlay * {
      box-sizing: border-box;
    }

    /* ============================================
       SAME BACKGROUND AS BLACK COFFEE
    ============================================ */

    .sales-page {
      --coffee-dark: #29170f;
      --coffee-deep: #1b100b;
      --coffee-medium: #543322;
      --coffee-light: #805638;

      --coffee-orange: #d58b4d;
      --coffee-gold: #e4a66c;

      --cream: #fff8ef;
      --cream-muted: #d8bda5;
      --muted: #bca58f;

      --green: #55d68b;
      --red: #ff5b50;
      --amber: #ffad45;

      position: relative;
      isolation: isolate;

      width: 100%;
      height: 100%;

      min-width: 0;
      min-height: 0;

      padding: 9px 12px 8px;

      display: flex;
      flex-direction: column;
      gap: 12px;

      overflow: hidden;

      background: #21150f;
      color: var(--cream);

      font-family:
        "Segoe UI",
        Arial,
        sans-serif;
    }

    /* COFFEE PHOTOGRAPH */

    .sales-page::before {
      content: "";

      position: absolute;
      inset: -15px;
      z-index: 0;

      background-image:
        url('/assets/Coffe_Machine-BG.png');

      background-position: center center;
      background-size: cover;
      background-repeat: no-repeat;

      filter: blur(2px);
      transform: scale(1.025);

      pointer-events: none;
    }

    /* BROWN PHOTO OVERLAY */

    .sales-page::after {
      content: "";

      position: absolute;
      inset: 0;
      z-index: 0;

      background: linear-gradient(
        120deg,
        rgba(25,14,9,.45),
        rgba(36,19,11,.34) 48%,
        rgba(25,14,9,.53)
      );

      pointer-events: none;
    }

    .sales-page > * {
      position: relative;
      z-index: 1;
    }

    button {
      font-family: inherit;
      cursor: pointer;
      touch-action: manipulation;
    }

    button:disabled {
      opacity: .45;
      cursor: not-allowed;
    }

    button:active:not(:disabled) {
      transform: scale(.97);
    }

    button:focus-visible,
    select:focus-visible,
    input:focus-visible {
      outline: 2px solid #ffd09f;
      outline-offset: 2px;
    }

    /* ============================================
       SHARED GEMINI GLASS HEADER
    ============================================ */

    .gemini-header {
      width: 100%;
      height: 56px;
      min-height: 56px;
      flex-shrink: 0;

      display: grid;

      grid-template-columns:
        minmax(0,1fr)
        auto
        minmax(0,1fr);

      align-items: center;
      gap: 7px;

      padding: 5px 9px;

      border: 1px solid rgba(228,166,108,.53);
      border-radius: 12px;

      background: linear-gradient(
        110deg,
        rgba(96,57,35,.56),
        rgba(37,22,14,.47)
      );

      backdrop-filter: blur(12px) saturate(140%);
      -webkit-backdrop-filter: blur(12px) saturate(140%);

      box-shadow:
        0 4px 18px rgba(0,0,0,.25),
        inset 0 1px 0 rgba(255,255,255,.13);
    }

    .gemini-brand {
      grid-column: 1;
      justify-self: start;

      display: flex;
      align-items: center;
      gap: 10px;

      min-width: 0;
    }

    .gemini-brand-icon {
      width: 38px;
      height: 38px;
      flex-shrink: 0;

      display: grid;
      place-items: center;

      border-radius: 10px;

      background: linear-gradient(
        145deg,
        #e4a66c,
        #a96534
      );

      font-size: 21px;

      box-shadow:
        inset 0 1px 2px rgba(255,255,255,.3),
        0 3px 7px rgba(0,0,0,.3);
    }

    .gemini-brand-details {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }

    .gemini-brand-details h1 {
      margin: 0;

      color: #fff8ef;

      font-size: 17px;
      font-weight: 900;
      letter-spacing: 1.6px;
      line-height: 1;
    }

    .gemini-brand-details span {
      color: #d8bda5;

      font-size: 7px;
      font-weight: 700;
      letter-spacing: 1px;

      white-space: nowrap;
    }

    /* CLOCK CENTER */

    .gemini-header-center {
      grid-column: 2;
      justify-self: center;

      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 3px;

      min-width: 0;

      text-align: center;
      white-space: nowrap;
    }

    .gemini-clock {
      color: #fff8ef;

      font-size: 16px;
      font-weight: 800;
      letter-spacing: .5px;
      line-height: 1.1;

      font-variant-numeric: tabular-nums;
    }

    .gemini-date {
      color: #bca58f;
      font-size: 8px;
      font-weight: 600;
    }

    /* HEADER RIGHT */

    .gemini-header-right {
      grid-column: 3;
      justify-self: end;

      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 5px;

      min-width: 0;
      white-space: nowrap;
    }

    .gemini-machine-status {
      display: inline-flex;
      align-items: center;
      gap: 6px;

      padding: 6px 7px;

      border: 1px solid rgba(228,166,108,.2);
      border-radius: 8px;

      background: rgba(30,18,12,.45);

      font-size: 8px;
      font-weight: 800;
      letter-spacing: .4px;
    }

    .status-online {
      color: #80e7a8;
    }

    .status-offline {
      color: #ff938c;
    }

    .gemini-status-dot {
      width: 7px;
      height: 7px;
      flex-shrink: 0;

      border-radius: 50%;
      background: currentColor;
    }

    /* HEADER BUTTONS */

    .gemini-wifi-button,
    .gemini-header-button {
      min-height: 44px;
      height: 44px;
      padding: 5px 8px;

      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;

      border: 1px solid rgba(228,166,108,.7);
      border-radius: 10px;

      background: linear-gradient(
        135deg,
        rgba(144,86,48,.72),
        rgba(69,39,24,.65)
      );

      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);

      color: #fff8ef;
      font-size: 10px;
      font-weight: 700;

      box-shadow: 0 3px 8px rgba(0,0,0,.25);
    }

    .gemini-wifi-button:hover:not(:disabled),
    .gemini-header-button:hover:not(:disabled) {
      background: rgba(128,86,56,.85);
      border-color: #e4a66c;
    }

    .gemini-wifi-icon {
      width: 21px;
      height: 21px;
      flex-shrink: 0;
    }

    .gemini-wifi-details,
    .header-button-details {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 3px;

      text-align: left;
    }

    .gemini-wifi-details strong,
    .header-button-details strong {
      color: #fff8ef;
      font-size: 10px;
      font-weight: 800;
    }

    .gemini-wifi-details small,
    .header-button-details small {
      color: #d8bda5;
      font-size: 9px;
    }

    .wifi-good .gemini-wifi-icon {
      color: #55d68b;
    }

    .wifi-medium .gemini-wifi-icon {
      color: #ffad45;
    }

    .wifi-low .gemini-wifi-icon {
      color: #ff5b50;
    }

    .wifi-unknown .gemini-wifi-icon {
      color: #aaa;
    }

    .gemini-wifi-indicator {
      width: 7px;
      height: 7px;

      border-radius: 50%;
      background: #aaa;
    }

    .wifi-good .gemini-wifi-indicator {
      background: #55d68b;
      box-shadow: 0 0 6px #55d68b;
    }

    .wifi-medium .gemini-wifi-indicator {
      background: #ffad45;
    }

    .wifi-low .gemini-wifi-indicator {
      background: #ff5b50;
    }

    .gemini-button-icon {
      font-size: 23px;
      line-height: 1;
    }

    /* ============================================
       SCROLLABLE CONTENT
    ============================================ */

    .sales-content {
      flex: 1;
      min-width: 0;
      min-height: 0;

      padding: 2px 3px 12px;

      overflow-x: hidden;
      overflow-y: auto;

      scrollbar-width: thin;
      scrollbar-color: #805638 #21140e;
    }

    .sales-content::-webkit-scrollbar {
      width: 7px;
    }

    .sales-content::-webkit-scrollbar-thumb {
      background: #805638;
      border-radius: 10px;
    }

    /* ============================================
       PAGE HEADING
    ============================================ */

    .page-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;

      margin: 4px 0 15px;
    }

    .heading-left {
      display: flex;
      align-items: center;
      gap: 12px;

      min-width: 0;
    }

    .heading-icon {
      width: 45px;
      height: 45px;
      flex-shrink: 0;

      display: grid;
      place-items: center;

      border: 1px solid rgba(228,166,108,.53);
      border-radius: 12px;

      background: linear-gradient(
        135deg,
        rgba(144,86,48,.72),
        rgba(69,39,24,.65)
      );

      backdrop-filter: blur(8px);
      font-size: 22px;
    }

    .eyebrow {
      display: block;
      margin-bottom: 5px;

      color: #e4a66c;

      font-size: 9px;
      font-weight: 800;
      letter-spacing: 1.4px;
    }

    .page-heading h2 {
      margin: 0 0 4px;

      color: #fff8ef;
      font-size: 21px;
      font-weight: 800;
    }

    .page-heading p {
      margin: 0;

      color: #dfc3a9;
      font-size: 11px;
    }

    .page-badge {
      padding: 9px 12px;

      border: 1px solid rgba(228,166,108,.5);
      border-radius: 20px;

      background: rgba(84,51,34,.45);
      backdrop-filter: blur(8px);

      color: #e5bd99;
      font-size: 9px;
      font-weight: 800;
      white-space: nowrap;
    }

    /* ============================================
       GLASS MESSAGE
    ============================================ */

    .status-message {
      display: flex;
      align-items: center;
      gap: 9px;

      margin-bottom: 12px;
      padding: 11px 14px;

      border-radius: 10px;
      font-size: 11px;
      font-weight: 600;

      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }

    .status-message.success {
      color: #a5e3b0;

      background: rgba(35,70,43,.65);
      border: 1px solid rgba(108,192,112,.4);
    }

    .status-message.error {
      color: #ffaaa0;

      background: rgba(80,32,27,.65);
      border: 1px solid rgba(229,96,79,.4);
    }

    .message-icon {
      flex-shrink: 0;
      font-size: 15px;
    }

    .message-content {
      flex: 1;
    }

    .message-close {
      border: 0;
      background: transparent;

      color: inherit;
      font-size: 21px;
    }

    /* ============================================
       MAIN FROSTED GLASS SETTINGS CARDS
    ============================================ */

    .settings-card {
      min-width: 0;
      margin-bottom: 13px;
      padding: 17px;

      border: 1px solid rgba(228,166,108,.43);
      border-radius: 14px;

      background: linear-gradient(
        145deg,
        rgba(101,60,38,.62),
        rgba(38,22,15,.54)
      );

      backdrop-filter: blur(10px) saturate(135%);
      -webkit-backdrop-filter: blur(10px) saturate(135%);

      box-shadow:
        0 5px 16px rgba(0,0,0,.27),
        inset 0 1px 0 rgba(255,255,255,.09);
    }

    .card-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;

      margin-bottom: 15px;
    }

    .card-heading h2 {
      margin: 0 0 5px;

      color: #fff8ef;
      font-size: 17px;
      font-weight: 800;
    }

    .card-heading p {
      margin: 0;

      color: #e3c8ad;
      font-size: 10px;
    }

    .card-icon {
      width: 45px;
      height: 45px;
      flex-shrink: 0;

      display: grid;
      place-items: center;

      border: 1px solid rgba(228,166,108,.32);
      border-radius: 12px;

      background: rgba(255,255,255,.1);
      font-size: 22px;
    }

    /* ============================================
       PAYMENT REQUIRED CONTROL
    ============================================ */

    .payment-card {
      display: grid;
      grid-template-columns: 1fr auto;
      align-items: center;
      gap: 13px;
    }

    .payment-info {
      display: flex;
      align-items: center;
      gap: 13px;

      min-width: 0;
    }

    .payment-icon {
      width: 48px;
      height: 48px;
      flex-shrink: 0;

      display: grid;
      place-items: center;

      border: 1px solid rgba(228,166,108,.32);
      border-radius: 12px;

      background: rgba(255,255,255,.1);
      font-size: 23px;
    }

    .payment-info h2 {
      margin: 0 0 5px;

      color: #fff8ef;
      font-size: 17px;
    }

    .payment-info p {
      margin: 0;

      color: #e3c8ad;
      font-size: 10px;
      line-height: 1.5;
    }

    .payment-control {
      display: flex;
      align-items: center;
      gap: 13px;
    }

    .payment-status {
      text-align: right;
    }

    .payment-status strong {
      display: block;

      font-size: 12px;
      font-weight: 900;
      letter-spacing: .5px;
    }

    .payment-status small {
      display: block;
      margin-top: 4px;

      color: #dfc3a9;
      font-size: 9px;
    }

    .payment-enabled {
      color: #80e7a8;
    }

    .payment-disabled {
      color: #ffbd68;
    }

    .payment-note {
      grid-column: 1 / -1;

      display: flex;
      align-items: center;
      gap: 9px;

      padding: 10px 12px;

      border: 1px solid rgba(108,192,112,.32);
      border-radius: 10px;

      background: rgba(35,70,43,.4);
      backdrop-filter: blur(8px);
    }

    .payment-note span {
      font-size: 17px;
    }

    .payment-note p {
      margin: 0;

      color: #a5e3b0;
      font-size: 10px;
      line-height: 1.5;
    }

    .payment-note.free-mode {
      border-color: rgba(232,176,74,.32);
      background: rgba(98,65,29,.42);
    }

    .payment-note.free-mode p {
      color: #f0bd68;
    }

    /* PAYMENT SWITCH */

    .switch {
      position: relative;

      display: inline-block;
      width: 58px;
      height: 32px;
      flex-shrink: 0;
    }

    .switch input {
      position: absolute;
      inset: 0;

      width: 100%;
      height: 100%;
      margin: 0;

      opacity: 0;
      cursor: pointer;
    }

    .switch-slider {
      position: absolute;
      inset: 0;

      border-radius: 20px;
      background: #65564b;

      transition: .2s;
      pointer-events: none;
    }

    .switch-slider::before {
      content: "";

      position: absolute;
      top: 4px;
      left: 4px;

      width: 24px;
      height: 24px;

      border-radius: 50%;
      background: #fff8ef;

      transition: .2s;
    }

    .switch input:checked + .switch-slider {
      background: #d58b4d;
    }

    .switch input:checked + .switch-slider::before {
      transform: translateX(26px);
      background: #29170f;
    }

    .switch input:focus-visible + .switch-slider {
      outline: 2px solid #ffd09f;
      outline-offset: 3px;
    }

    /* ============================================
       FROSTED SUMMARY CARDS
    ============================================ */

    .summary-grid {
      display: grid;
      grid-template-columns:
        repeat(4,minmax(0,1fr));

      gap: 11px;
      margin-bottom: 13px;
    }

    .summary-card {
      min-width: 0;
      min-height: 78px;

      padding: 12px;

      display: flex;
      align-items: center;
      gap: 12px;

      border: 1px solid rgba(228,166,108,.43);
      border-radius: 14px;

      background: linear-gradient(
        145deg,
        rgba(101,60,38,.62),
        rgba(38,22,15,.54)
      );

      backdrop-filter: blur(10px) saturate(135%);
      -webkit-backdrop-filter: blur(10px) saturate(135%);

      box-shadow:
        0 5px 16px rgba(0,0,0,.27),
        inset 0 1px 0 rgba(255,255,255,.09);
    }

    .summary-icon {
      width: 43px;
      height: 43px;
      flex-shrink: 0;

      display: grid;
      place-items: center;

      border: 1px solid rgba(228,166,108,.3);
      border-radius: 11px;

      background: rgba(255,255,255,.1);

      color: #e4a66c;
      font-size: 21px;
    }

    .paid-icon {
      color: #80e7a8;
    }

    .free-icon {
      color: #91c5ff;
    }

    .revenue-icon {
      color: #ffbd68;
    }

    .summary-card span {
      display: block;
      margin-bottom: 5px;

      color: #e3c8ad;
      font-size: 10px;
    }

    .summary-card strong {
      color: #fff8ef;

      font-size: 20px;
      font-weight: 900;

      white-space: nowrap;
    }

    /* ============================================
       FILTER BUTTONS
    ============================================ */

    .panel-refresh-btn,
    .clear-btn,
    .secondary-btn {
      min-height: 44px;
      padding: 0 14px;

      border: 1px solid rgba(228,166,108,.65);
      border-radius: 10px;

      background: linear-gradient(
        135deg,
        rgba(144,86,48,.72),
        rgba(69,39,24,.65)
      );

      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);

      color: #fff8ef;
      font-size: 11px;
      font-weight: 800;
    }

    .panel-refresh-btn:hover:not(:disabled),
    .clear-btn:hover:not(:disabled),
    .secondary-btn:hover:not(:disabled) {
      background: rgba(128,86,56,.85);
    }

    .quick-filter-section {
      margin-bottom: 18px;
    }

    .field-label {
      display: block;
      margin-bottom: 10px;

      color: #e4a66c;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 1px;
    }

    .quick-filter-grid {
      display: grid;
      grid-template-columns:
        repeat(6,minmax(0,1fr));

      gap: 9px;
    }

    .quick-filter-btn {
      min-height: 46px;
      padding: 7px 5px;

      border: 1px solid rgba(228,166,108,.43);
      border-radius: 10px;

      background: linear-gradient(
        135deg,
        rgba(121,73,45,.5),
        rgba(43,27,18,.49)
      );

      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);

      color: #f4e2d1;

      font-size: 11px;
      font-weight: 800;
    }

    .quick-filter-btn:hover:not(.active) {
      background: rgba(128,86,56,.85);
      border-color: #e4a66c;
    }

    .quick-filter-btn.active {
      border-color: #e4a66c;

      background: linear-gradient(
        135deg,
        #e4a66c,
        #c47a3d
      );

      color: #29170f;
    }

    /* ============================================
       CUSTOM DATE FILTERS
    ============================================ */

    .filter-controls {
      display: grid;

      grid-template-columns:
        minmax(0,1fr)
        minmax(0,1fr)
        minmax(0,1fr)
        auto;

      align-items: end;
      gap: 11px;
    }

    .date-field,
    .status-field {
      min-width: 0;
    }

    .date-field label,
    .status-field label {
      display: block;
      margin-bottom: 7px;

      color: #fff8ef;
      font-size: 10px;
      font-weight: 800;
    }

    .date-select-btn,
    .status-field select {
      width: 100%;
      min-width: 0;
      min-height: 48px;

      padding: 0 11px;

      border: 1px solid rgba(228,166,108,.4);
      border-radius: 10px;

      background: rgba(40,24,16,.7);
      color: #fff8ef;

      font-size: 11px;
      font-family: inherit;
    }

    .date-select-btn {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;

      text-align: left;
    }

    .date-selected {
      color: #f1c18f;
    }

    .calendar-icon {
      color: #e4a66c;
      font-size: 20px;
    }

    .status-field select {
      color-scheme: dark;
      cursor: pointer;
    }

    .status-field option {
      background: #2a1f19;
      color: #fff8ef;
    }

    .clear-btn {
      min-height: 48px;
      white-space: nowrap;
    }

    .filter-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;

      margin-top: 15px;
      padding-top: 13px;

      border-top:
        1px solid rgba(228,166,108,.25);

      color: #e0c8b0;
      font-size: 10px;
    }

    .filter-footer strong,
    .active-filter-text {
      color: #e4a66c;
    }

    /* ============================================
       TRANSACTION RECORDS TABLE
    ============================================ */

    .records-count-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;

      margin-bottom: 12px;

      color: #e0c8b0;
      font-size: 9px;
      font-weight: 800;
      letter-spacing: .8px;
    }

    .records-count-row strong {
      color: #e4a66c;
      font-size: 10px;
    }

    .table-wrapper {
      width: 100%;
      overflow-x: auto;

      border: 1px solid rgba(228,166,108,.3);
      border-radius: 10px;

      scrollbar-width: thin;
      scrollbar-color: #805638 transparent;
    }

    table {
      width: 100%;
      min-width: 850px;

      border-collapse: collapse;
    }

    th {
      padding: 13px 11px;
      text-align: left;
      white-space: nowrap;

      background: rgba(43,27,18,.82);
      color: #e4a66c;

      font-size: 11px;
      font-weight: 800;
    }

    td {
      padding: 13px 11px;

      border-bottom:
        1px solid rgba(228,166,108,.2);

      color: #f4e8dc;
      font-size: 11px;
    }

    tbody tr {
      background: rgba(53,32,21,.42);
    }

    tbody tr:nth-child(even) {
      background: rgba(97,57,34,.3);
    }

    tbody tr:hover {
      background: rgba(121,73,45,.55);
    }

    .transaction-id {
      color: #efb98b;
      font-weight: 800;
    }

    .coffee-name {
      color: #fff8ef;
      font-weight: 800;
    }

    .amount {
      color: #f0c17e;
      font-weight: 800;
    }

    .status-badge {
      display: inline-block;
      padding: 7px 10px;

      border-radius: 20px;

      font-size: 10px;
      font-weight: 800;
    }

    .status-badge.paid {
      color: #8be0a9;
      background: rgba(40,150,85,.2);
    }

    .status-badge.free {
      color: #91c5ff;
      background: rgba(55,130,210,.2);
    }

    .status-badge.failed {
      color: #ff9a8e;
      background: rgba(210,70,60,.2);
    }

    .status-badge.pending {
      color: #f4ce7c;
      background: rgba(210,160,50,.2);
    }

    /* ============================================
       EMPTY STATE
    ============================================ */

    .empty-state {
      min-height: 190px;
      padding: 20px;

      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 9px;

      border: 1px solid rgba(228,166,108,.25);
      border-radius: 12px;

      background: rgba(35,21,14,.4);
      text-align: center;
    }

    .empty-icon {
      width: 52px;
      height: 52px;

      display: grid;
      place-items: center;

      border: 1px solid rgba(228,166,108,.3);
      border-radius: 12px;

      background: rgba(255,255,255,.1);
      font-size: 25px;
    }

    .empty-state h3 {
      margin: 0;

      color: #fff8ef;
      font-size: 15px;
    }

    .empty-state p {
      max-width: 520px;
      margin: 0;

      color: #e0c8b0;
      font-size: 11px;
      line-height: 1.6;
    }

    /* ============================================
       SAME FOOTER AS BLACK COFFEE
    ============================================ */

    .menu-footer {
      min-height: 54px;
      flex-shrink: 0;

      display: flex;
      align-items: center;
      justify-content: space-between;

      padding-top: 9px;

      border-top:
        1px solid rgba(228,166,108,.3);
    }

    .footer-button {
      min-width: 135px;
      min-height: 48px;
      padding: 0 17px;

      display: flex;
      align-items: center;
      justify-content: center;
      gap: 9px;

      border: 1px solid rgba(228,166,108,.58);
      border-radius: 12px;

      background: linear-gradient(
        135deg,
        rgba(144,86,48,.72),
        rgba(69,39,24,.65)
      );

      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);

      color: #fff8ef;
      font-size: 13px;
      font-weight: 800;

      box-shadow:
        0 3px 8px rgba(0,0,0,.2);
    }

    .footer-button:hover {
      border-color: #e4a66c;
      background: rgba(128,86,56,.85);
    }

    .footer-icon {
      font-size: 21px;
    }

    .footer-brand {
      color: #e0b894;

      font-size: 10px;
      font-weight: 800;
      letter-spacing: 1.4px;

      text-shadow:
        0 1px 3px rgba(0,0,0,.6);
    }

    .footer-brand span {
      color: #d58b4d;
    }

    /* ============================================
       FROSTED GLASS CALENDAR MODAL
    ============================================ */

    .calendar-overlay {
      position: fixed;
      inset: 0;
      z-index: 1000;

      display: flex;
      align-items: center;
      justify-content: center;

      padding: 15px;

      background: rgba(12,8,5,.76);

      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }

    .calendar-modal {
      width: min(550px,100%);
      max-height: 94dvh;

      overflow-y: auto;
      padding: 18px;

      border: 1px solid rgba(228,166,108,.63);
      border-radius: 17px;

      background: linear-gradient(
        145deg,
        rgba(101,60,38,.94),
        rgba(38,22,15,.96)
      );

      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);

      color: #fff8ef;

      box-shadow:
        0 20px 70px rgba(0,0,0,.55),
        inset 0 1px 0 rgba(255,255,255,.1);

      font-family: "Segoe UI", Arial, sans-serif;
    }

    .calendar-modal-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;

      margin-bottom: 13px;
    }

    .calendar-modal-header h2 {
      margin: 4px 0 0;

      color: #fff8ef;
      font-size: 19px;
    }

    .close-calendar-btn {
      width: 43px;
      height: 43px;

      border: 1px solid rgba(228,166,108,.5);
      border-radius: 11px;

      background: rgba(64,36,23,.8);
      color: #fff8ef;

      font-size: 26px;
    }

    /* DATE TARGET */

    .date-target-switch {
      display: grid;
      grid-template-columns: 1fr 1fr;

      gap: 10px;
      margin-bottom: 13px;
    }

    .date-target-switch button {
      min-height: 60px;
      padding: 9px 12px;

      border: 1px solid rgba(228,166,108,.35);
      border-radius: 10px;

      background: rgba(40,24,16,.7);
      color: #fff8ef;

      text-align: left;
    }

    .date-target-switch button span {
      display: block;
      margin-bottom: 6px;

      color: #e0c8b0;
      font-size: 10px;
      font-weight: 800;
    }

    .date-target-switch button strong {
      font-size: 12px;
    }

    .date-target-switch button.target-active {
      border-color: #e4a66c;

      background: linear-gradient(
        135deg,
        rgba(144,86,48,.8),
        rgba(69,39,24,.75)
      );
    }

    /* MONTH NAVIGATION */

    .calendar-month-header {
      height: 46px;

      display: flex;
      align-items: center;
      justify-content: space-between;

      margin-bottom: 8px;

      border-bottom:
        1px solid rgba(228,166,108,.22);
    }

    .calendar-month-header strong {
      color: #fff8ef;
      font-size: 16px;
    }

    .month-nav-btn {
      width: 44px;
      height: 42px;

      border: 1px solid rgba(228,166,108,.45);
      border-radius: 10px;

      background: rgba(80,48,29,.7);
      color: #e4a66c;

      font-size: 27px;
    }

    /* CALENDAR DAYS */

    .calendar-grid {
      display: grid;
      grid-template-columns:
        repeat(7,minmax(0,1fr));

      gap: 5px;
    }

    .weekday {
      height: 25px;

      display: grid;
      place-items: center;

      color: #e4a66c;

      font-size: 10px;
      font-weight: 800;
    }

    .calendar-day {
      height: 39px;

      border: 1px solid rgba(228,166,108,.15);
      border-radius: 9px;

      background: rgba(58,34,22,.7);
      color: #fff8ef;

      font-size: 13px;
      font-weight: 700;
    }

    .calendar-day:hover {
      border-color: #e4a66c;
      background: rgba(128,86,56,.8);
    }

    .calendar-day.outside-month {
      opacity: .45;
    }

    .calendar-day.today-day {
      border-color: #b9875d;
      color: #f0bd89;
    }

    .calendar-day.selected-day {
      border-color: #e6ad78;

      background: linear-gradient(
        135deg,#e4a66c,#c47a3d
      );

      color: #29170f;
      font-weight: 900;
    }

    /* CALENDAR ACTIONS */

    .calendar-bottom {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;

      margin-top: 13px;
      padding-top: 12px;

      border-top:
        1px solid rgba(228,166,108,.22);
    }

    .calendar-actions {
      display: flex;
      gap: 8px;
    }

    .today-btn,
    .cancel-calendar-btn,
    .apply-calendar-btn {
      min-height: 43px;
      padding: 0 13px;

      border-radius: 9px;

      font-size: 11px;
      font-weight: 800;
    }

    .today-btn,
    .cancel-calendar-btn {
      border: 1px solid rgba(228,166,108,.55);

      background: linear-gradient(
        135deg,
        rgba(144,86,48,.72),
        rgba(69,39,24,.65)
      );

      color: #fff8ef;
    }

    .apply-calendar-btn {
      border: 1px solid #d58b4d;

      background: linear-gradient(
        135deg,#e4a66c,#c47a3d
      );

      color: #29170f;
    }

    /* ============================================
       RESPONSIVE
    ============================================ */

    @media (max-width: 900px) {

      .gemini-machine-status {
        display: none;
      }

      .quick-filter-grid {
        grid-template-columns:
          repeat(3,minmax(0,1fr));
      }

      .filter-controls {
        grid-template-columns:
          repeat(2,minmax(0,1fr));
      }
    }

    @media (max-width: 650px) {

      .sales-page {
        padding: 8px;
        gap: 9px;
      }

      .gemini-header {
        gap: 4px;
        padding: 5px;
      }

      .gemini-brand {
        gap: 5px;
      }

      .gemini-brand-icon {
        width: 32px;
        height: 32px;
      }

      .gemini-brand-details h1 {
        font-size: 13px;
      }

      .gemini-brand-details span {
        font-size: 5px;
        letter-spacing: .5px;
      }

      .gemini-clock {
        font-size: 12px;
      }

      .gemini-date {
        font-size: 7px;
      }

      .gemini-wifi-button,
      .gemini-header-button {
        min-height: 38px;
        height: 38px;
        padding: 4px;
      }

      .gemini-wifi-details,
      .header-button-details {
        display: none;
      }

      .gemini-wifi-icon {
        width: 19px;
        height: 19px;
      }

      .gemini-button-icon {
        font-size: 19px;
      }

      .page-heading h2 {
        font-size: 17px;
      }

      .heading-icon {
        width: 37px;
        height: 37px;
      }

      .page-badge {
        display: none;
      }

      .payment-card {
        grid-template-columns: 1fr;
      }

      .payment-control {
        justify-content: space-between;
      }

      .payment-status {
        text-align: left;
      }

      .summary-grid {
        grid-template-columns:
          repeat(2,minmax(0,1fr));

        gap: 7px;
      }

      .quick-filter-grid {
        grid-template-columns:
          repeat(2,minmax(0,1fr));
      }

      .filter-controls {
        grid-template-columns: 1fr;
      }

      .settings-card {
        padding: 12px;
      }

      .footer-button {
        min-width: 100px;
        min-height: 43px;
      }

      .footer-brand {
        font-size: 8px;
        letter-spacing: .8px;
      }
    }

    @media (max-width: 420px) {

      .footer-brand {
        display: none;
      }

      .summary-grid {
        grid-template-columns: 1fr;
      }

      .date-target-switch {
        gap: 6px;
      }

      .calendar-modal {
        padding: 10px;
      }

      .calendar-day {
        height: 36px;
      }
    }

    @media (max-height: 650px) {

      .sales-page {
        gap: 9px;
      }

      .settings-card {
        padding: 13px;
        margin-bottom: 10px;
      }

      .summary-card {
        min-height: 65px;
      }

      .calendar-modal {
        padding: 12px;
      }

      .calendar-day {
        height: 34px;
      }

      .menu-footer {
        min-height: 48px;
      }

      .footer-button {
        min-height: 40px;
      }
    }

  `]
})
export class PaymentLog implements OnInit, OnDestroy {

  readonly store = inject(StoreService);

  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);

  private readonly paymentApi =
    '/api/v1/settings/payment';

  private readonly salesApi =
    '/api/v1/admin/orders';

  private clockTimer?: ReturnType<typeof setInterval>;
  private destroyed = false;

  /* ========================================
     CLOCK
  ======================================== */

  readonly timeText = signal('');
  readonly dateText = signal('');

  message = '';
  messageType: 'success' | 'error' = 'success';

  /* ========================================
     BACKEND STATE
  ======================================== */

  loading = false;
  paymentSaving = false;
  paymentLoaded = false;

  paymentRequired = true;

  records: SalesRecord[] = [];

  /* ========================================
     FILTERS
  ======================================== */

  fromDate = '';
  toDate = '';

  statusFilter: PaymentStatus | 'ALL' = 'ALL';

  calendarOpen = false;

  selectedDateTarget: 'from' | 'to' = 'from';

  calendarMonth = new Date();

  private draftFromDate = '';
  private draftToDate = '';

  readonly weekdays = [
    'Mon', 'Tue', 'Wed', 'Thu',
    'Fri', 'Sat', 'Sun'
  ];

  readonly quickFilters: {
    label: string;
    value: QuickFilter;
  }[] = [
      { label: 'Today', value: 'TODAY' },
      { label: 'Yesterday', value: 'YESTERDAY' },
      { label: 'Last 7 Days', value: 'LAST_7' },
      { label: 'Last 30 Days', value: 'LAST_30' },
      { label: 'This Month', value: 'THIS_MONTH' },
      { label: 'All Time', value: 'ALL' }
    ];

  activeQuickFilter: QuickFilter | null = 'ALL';

  /* ========================================
     LIFECYCLE
  ======================================== */

  ngOnInit(): void {
    this.destroyed = false;
    this.updateClock();

    this.clockTimer = setInterval(() => {
      this.updateClock();
    }, 1000);

    void this.refresh();
  }

  ngOnDestroy(): void {
    this.destroyed = true;

    if (this.clockTimer !== undefined) {
      clearInterval(this.clockTimer);
    }
  }

  private updateClock(): void {
    const now = new Date();

    this.timeText.set(
      now.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
      })
    );

    this.dateText.set(
      now.toLocaleDateString('en-IN', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      })
    );
  }

  /* ========================================
     WI-FI
  ======================================== */

  get wifiLevel(): string {
    const level = String(
      this.store.status()?.wifi?.level ?? ''
    ).toLowerCase();

    if (
      ['good', 'high', 'excellent', 'strong']
        .some(value => level.includes(value))
    ) {
      return 'good';
    }

    if (
      ['medium', 'fair', 'moderate']
        .some(value => level.includes(value))
    ) {
      return 'medium';
    }

    if (
      ['low', 'weak', 'poor', 'bad']
        .some(value => level.includes(value))
    ) {
      return 'low';
    }

    return 'unknown';
  }

  get wifiText(): string {
    switch (this.wifiLevel) {
      case 'good':
        return 'Excellent';

      case 'medium':
        return 'Average';

      case 'low':
        return 'Weak';

      default:
        return 'No Signal';
    }
  }

  openWifi(): void {
    void this.router.navigateByUrl('/wifi');
  }

  /* ========================================
     LOAD PAYMENT CONFIGURATION
  ======================================== */

  private async loadPaymentSetting(): Promise<void> {
    try {
      const result = await firstValueFrom(
        this.http.get<PaymentSettingsResponse>(
          this.paymentApi
        )
      );

      if (this.destroyed) {
        return;
      }

      if (typeof result?.upi_enabled !== 'boolean') {
        throw new Error(
          'Invalid payment configuration received.'
        );
      }

      this.paymentRequired = result.upi_enabled;
      this.paymentLoaded = true;

    } catch (error) {
      if (this.destroyed) {
        return;
      }

      this.paymentLoaded = false;

      this.showError(
        'Could not load payment settings: ' +
        this.getErrorMessage(error)
      );
    }
  }

  onPaymentToggle(event: Event): void {
    const input = event.target as HTMLInputElement;
    const enabled = input.checked;

    input.checked = this.paymentRequired;

    void this.savePaymentSetting(enabled);
  }

  async savePaymentSetting(
    enabled: boolean
  ): Promise<void> {
    if (this.paymentSaving || !this.paymentLoaded) {
      return;
    }

    if (enabled === this.paymentRequired) {
      return;
    }

    this.paymentSaving = true;
    this.clearMessage();

    try {
      const result = await firstValueFrom(
        this.http.put<PaymentSettingsResponse>(
          this.paymentApi,
          {
            upi_enabled: enabled
          }
        )
      );

      if (this.destroyed) {
        return;
      }

      if (typeof result?.upi_enabled !== 'boolean') {
        throw new Error(
          'Backend did not confirm payment mode.'
        );
      }

      this.paymentRequired = result.upi_enabled;

      if (result.upi_enabled !== enabled) {
        this.showError(
          'Backend did not apply the requested payment mode.'
        );
      } else {
        this.showSuccess(
          enabled
            ? 'Payment requirement enabled on the backend.'
            : 'Payment requirement disabled. Free dispensing is enabled.'
        );
      }

    } catch (error) {
      if (this.destroyed) {
        return;
      }

      this.showError(
        'Could not change payment mode: ' +
        this.getErrorMessage(error)
      );

    } finally {
      if (!this.destroyed) {
        this.paymentSaving = false;
      }
    }
  }

  /* ========================================
     LOAD SALES RECORDS
  ======================================== */

  private async loadSalesRecords(): Promise<void> {
    try {
      const collected: BackendOrder[] = [];

      const pageSize = 100;
      const maxPages = 100;

      for (let page = 0; page < maxPages; page++) {

        const response = await firstValueFrom(
          this.http.get<
            OrderHistoryResponse | BackendOrder[]
          >(
            this.salesApi,
            {
              params: {
                limit: String(pageSize),
                offset: String(page * pageSize)
              }
            }
          )
        );

        if (this.destroyed) {
          return;
        }

        let batch: BackendOrder[];
        let total: number | undefined;

        if (Array.isArray(response)) {
          batch = response;

        } else {
          const candidates =
            response.items ?? response.orders;

          if (!Array.isArray(candidates)) {
            throw new Error(
              'Unexpected order history response format.'
            );
          }

          batch = candidates;
          total = response.total;
        }

        collected.push(...batch);

        if (
          batch.length < pageSize ||
          (typeof total === 'number' &&
            collected.length >= total)
        ) {
          break;
        }

        if (page === maxPages - 1) {
          throw new Error(
            'Order history exceeds the current retrieval limit.'
          );
        }
      }

      this.records = collected
        .map(order => this.mapOrder(order))
        .filter((record): record is SalesRecord =>
          record !== null
        )
        .sort((a, b) => {
          const dateComparison =
            b.date.localeCompare(a.date);

          return dateComparison ||
            b.time.localeCompare(a.time);
        });

    } catch (error) {
      if (this.destroyed) {
        return;
      }

      this.showError(
        'Could not load sales records: ' +
        this.getErrorMessage(error)
      );
    }
  }

  private mapOrder(
    order: BackendOrder
  ): SalesRecord | null {

    if (!order || !order.id) {
      return null;
    }

    const timestamp = this.parseTimestamp(
      order.created_at
    );

    if (!timestamp) {
      return null;
    }

    const date = new Date(timestamp);

    const state = String(
      order.state ?? ''
    ).toUpperCase();

    const mode = String(
      order.mode ?? ''
    ).toLowerCase();

    const status = this.mapStatus(
      state,
      mode,
      Boolean(order.paid)
    );

    const amount =
      status === 'PAID'
        ? Number(order.price_rupees ?? 0)
        : 0;

    return {
      id: String(order.id),

      date: this.toDateString(date),

      time: date.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      }),

      coffeeType: this.getDrinkName(order.drink),

      amount: Number.isFinite(amount)
        ? Math.max(0, amount)
        : 0,

      paymentMethod:
        mode === 'upi'
          ? 'UPI'
          : mode === 'cash' && status === 'FREE'
            ? 'No Payment'
            : mode === 'cash'
              ? 'Cash Mode'
              : mode.toUpperCase() || 'Unknown',

      status
    };
  }

  private mapStatus(
    state: string,
    mode: string,
    paid: boolean
  ): PaymentStatus {

    if (state === 'DONE') {
      if (paid && mode === 'upi') {
        return 'PAID';
      }

      if (!paid && mode === 'cash') {
        return 'FREE';
      }
    }

    if (
      state === 'PAYMENT_FAILED' ||
      state === 'PAYMENT_TIMEOUT' ||
      state === 'DISPENSE_FAILED' ||
      state === 'CANCELLED' ||
      state === 'EXPIRED'
    ) {
      return 'FAILED';
    }

    return 'PENDING';
  }

  private getDrinkName(
    drink: number | string
  ): string {

    const names: Record<string, string> = {
      coffee: 'Coffee',
      black_coffee: 'Black Coffee',
      milk: 'Milk',
      hot_water: 'Hot Water'
    };

    const key = String(drink).toLowerCase();

    return names[key] ?? `Drink ${drink}`;
  }

  private parseTimestamp(
    value: number | string | null | undefined
  ): number | null {

    if (value === null || value === undefined) {
      return null;
    }

    if (typeof value === 'number') {
      if (!Number.isFinite(value)) {
        return null;
      }

      return value < 1e11
        ? value * 1000
        : value;
    }

    const numeric = Number(value);

    if (value.trim() && Number.isFinite(numeric)) {
      return numeric < 1e11
        ? numeric * 1000
        : numeric;
    }

    const parsed = Date.parse(value);

    return Number.isFinite(parsed)
      ? parsed
      : null;
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error;

      const backendMessage =
        body?.error?.message ??
        body?.detail;

      if (typeof backendMessage === 'string') {
        return backendMessage;
      }

      if (error.status === 401 || error.status === 403) {
        return 'Administrator authentication or permission required.';
      }

      if (error.status === 404) {
        return 'Backend API endpoint not found.';
      }

      if (error.status === 0) {
        return 'Backend connection unavailable.';
      }

      return `HTTP ${error.status}`;
    }

    if (error instanceof Error) {
      return error.message;
    }

    return 'Unknown error.';
  }

  /* ========================================
     FILTERED RECORDS
  ======================================== */

  get filteredRecords(): SalesRecord[] {
    return this.records.filter(record => {
      const matchesFrom =
        !this.fromDate ||
        record.date >= this.fromDate;

      const matchesTo =
        !this.toDate ||
        record.date <= this.toDate;

      const matchesStatus =
        this.statusFilter === 'ALL' ||
        record.status === this.statusFilter;

      return matchesFrom &&
        matchesTo &&
        matchesStatus;
    });
  }

  get paidCount(): number {
    return this.filteredRecords.filter(
      record => record.status === 'PAID'
    ).length;
  }

  get freeCount(): number {
    return this.filteredRecords.filter(
      record => record.status === 'FREE'
    ).length;
  }

  get totalSales(): number {
    return this.filteredRecords
      .filter(record => record.status === 'PAID')
      .reduce(
        (sum, record) => sum + record.amount,
        0
      );
  }

  get activeFilterDescription(): string {
    if (this.activeQuickFilter) {
      const selected = this.quickFilters.find(
        filter => filter.value === this.activeQuickFilter
      );

      return selected?.label ?? 'Custom date range';
    }

    return this.fromDate || this.toDate
      ? 'Custom date range'
      : 'All dates';
  }

  /* ========================================
     CALENDAR
  ======================================== */

  get calendarMonthLabel(): string {
    return this.calendarMonth.toLocaleDateString(
      'en-IN',
      {
        month: 'long',
        year: 'numeric'
      }
    );
  }

  get calendarDays(): CalendarDay[] {
    const year = this.calendarMonth.getFullYear();
    const month = this.calendarMonth.getMonth();

    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7;

    const selectedValue =
      this.selectedDateTarget === 'from'
        ? this.draftFromDate
        : this.draftToDate;

    const todayValue = this.toDateString(new Date());

    const days: CalendarDay[] = [];

    for (let i = 0; i < 42; i++) {
      const date = new Date(
        year,
        month,
        i - startOffset + 1
      );

      const value = this.toDateString(date);

      days.push({
        date,
        value,
        dayNumber: date.getDate(),
        selected: value === selectedValue,
        today: value === todayValue
      });
    }

    return days;
  }

  /* ========================================
     QUICK FILTERS
  ======================================== */

  applyQuickFilter(filter: QuickFilter): void {
    const today = this.startOfDay(new Date());

    this.activeQuickFilter = filter;

    switch (filter) {
      case 'TODAY':
        this.fromDate = this.toDateString(today);
        this.toDate = this.toDateString(today);
        break;

      case 'YESTERDAY': {
        const yesterday = this.addDays(today, -1);

        this.fromDate = this.toDateString(yesterday);
        this.toDate = this.toDateString(yesterday);
        break;
      }

      case 'LAST_7':
        this.fromDate = this.toDateString(
          this.addDays(today, -6)
        );
        this.toDate = this.toDateString(today);
        break;

      case 'LAST_30':
        this.fromDate = this.toDateString(
          this.addDays(today, -29)
        );
        this.toDate = this.toDateString(today);
        break;

      case 'THIS_MONTH':
        this.fromDate = this.toDateString(
          new Date(
            today.getFullYear(),
            today.getMonth(),
            1
          )
        );
        this.toDate = this.toDateString(today);
        break;

      case 'ALL':
        this.fromDate = '';
        this.toDate = '';
        break;
    }
  }

  openCalendar(target: 'from' | 'to'): void {
    this.selectedDateTarget = target;

    this.draftFromDate = this.fromDate;
    this.draftToDate = this.toDate;

    const selectedDate =
      target === 'from'
        ? this.draftFromDate
        : this.draftToDate;

    this.calendarMonth = selectedDate
      ? this.parseDate(selectedDate)
      : new Date();

    this.calendarOpen = true;
  }

  switchCalendarTarget(target: 'from' | 'to'): void {
    this.selectedDateTarget = target;

    const selectedDate =
      target === 'from'
        ? this.draftFromDate
        : this.draftToDate;

    if (selectedDate) {
      this.calendarMonth = this.parseDate(selectedDate);
    }
  }

  changeMonth(direction: number): void {
    this.calendarMonth = new Date(
      this.calendarMonth.getFullYear(),
      this.calendarMonth.getMonth() + direction,
      1
    );
  }

  selectCalendarDate(day: CalendarDay): void {
    if (this.selectedDateTarget === 'from') {
      this.draftFromDate = day.value;

      if (
        this.draftToDate &&
        this.draftFromDate > this.draftToDate
      ) {
        this.draftToDate = '';
      }

    } else {
      this.draftToDate = day.value;

      if (
        this.draftFromDate &&
        this.draftToDate < this.draftFromDate
      ) {
        this.draftFromDate = '';
      }
    }

    this.calendarMonth = new Date(
      day.date.getFullYear(),
      day.date.getMonth(),
      1
    );
  }

  selectToday(): void {
    const today = this.toDateString(new Date());

    if (this.selectedDateTarget === 'from') {
      this.draftFromDate = today;

      if (
        this.draftToDate &&
        this.draftFromDate > this.draftToDate
      ) {
        this.draftToDate = '';
      }

    } else {
      this.draftToDate = today;

      if (
        this.draftFromDate &&
        this.draftToDate < this.draftFromDate
      ) {
        this.draftFromDate = '';
      }
    }

    this.calendarMonth = new Date();
  }

  applyCalendarSelection(): void {
    this.fromDate = this.draftFromDate;
    this.toDate = this.draftToDate;

    this.activeQuickFilter = null;
    this.calendarOpen = false;
  }

  closeCalendar(): void {
    this.calendarOpen = false;

    this.draftFromDate = this.fromDate;
    this.draftToDate = this.toDate;
  }

  /* ========================================
     STATUS FILTER
  ======================================== */

  onStatusChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;

    this.statusFilter = value as PaymentStatus | 'ALL';
  }

  clearFilters(): void {
    this.fromDate = '';
    this.toDate = '';
    this.statusFilter = 'ALL';
    this.activeQuickFilter = 'ALL';

    this.calendarOpen = false;
    this.draftFromDate = '';
    this.draftToDate = '';
  }

  /* ========================================
     REFRESH
  ======================================== */

  async refresh(): Promise<void> {
    if (this.loading || this.paymentSaving) {
      return;
    }

    this.loading = true;
    this.clearMessage();
    this.updateClock();

    try {
      await Promise.all([
        this.loadPaymentSetting(),
        this.loadSalesRecords()
      ]);

    } finally {
      if (!this.destroyed) {
        this.loading = false;
      }
    }
  }

  /* ========================================
     DATE HELPERS
  ======================================== */

  formatDate(value: string): string {
    if (!value) {
      return '';
    }

    return this.parseDate(value)
      .toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });
  }

  private startOfDay(date: Date): Date {
    return new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate()
    );
  }

  private addDays(date: Date, amount: number): Date {
    const result = new Date(date);

    result.setDate(result.getDate() + amount);

    return result;
  }

  private toDateString(date: Date): string {
    const year = date.getFullYear();

    const month = String(
      date.getMonth() + 1
    ).padStart(2, '0');

    const day = String(
      date.getDate()
    ).padStart(2, '0');

    return `${year}-${month}-${day}`;
  }

  private parseDate(value: string): Date {
    const [year, month, day] =
      value.split('-').map(Number);

    return new Date(year, month - 1, day);
  }

  /* ========================================
     NAVIGATION
  ======================================== */

  goBack(): void {
    void this.router.navigateByUrl(
      '/settings/maintenance'
    );
  }

  home(): void {
    void this.router.navigateByUrl('/');
  }

  /* ========================================
     MESSAGES
  ======================================== */

  clearMessage(): void {
    this.message = '';
  }

  private showSuccess(text: string): void {
    this.message = text;
    this.messageType = 'success';
  }

  private showError(text: string): void {
    this.message = text;
    this.messageType = 'error';
  }
}
