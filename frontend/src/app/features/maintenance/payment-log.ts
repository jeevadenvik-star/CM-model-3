import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  inject,
  signal
} from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { StoreService } from '../../core/store.service';

type PaymentStatus = 'PAID' | 'FREE' | 'FAILED' | 'PENDING';
type StatusFilter = PaymentStatus | 'ALL';
type DateTarget = 'from' | 'to';

type QuickFilter =
  | 'TODAY'
  | 'YESTERDAY'
  | 'LAST_7'
  | 'LAST_30'
  | 'THIS_MONTH'
  | 'ALL';

interface SalesRecord {
  id: string;
  timestamp: number;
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
  outsideMonth: boolean;
}

interface PaymentSettingsResponse {
  upi_enabled: boolean;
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
  changeDetection: ChangeDetectionStrategy.Default,

  template: `
    <main class="sales-page">

      <!-- Header -->
      <header class="gemini-header raised">
        <div class="gemini-brand">
          <div class="brand-icon" aria-hidden="true">☕</div>
          <div class="brand-details">
            <h1>GEMINI</h1>
            <span>AUTOMATIC COFFEE MACHINE</span>
          </div>
        </div>

        <div class="header-clock">
          <strong>{{ timeText() }}</strong>
          <small>{{ dateText() }}</small>
        </div>

        <div class="header-controls">
          <span
            class="machine-badge"
            [class.online]="store.controllerOnline()"
            [class.offline]="!store.controllerOnline()">
            <span class="status-dot"></span>
            {{ store.controllerOnline() ? 'CONNECTED' : 'DISCONNECTED' }}
          </span>

          <button
            type="button"
            class="header-button"
            [class.wifi-good]="wifiLevel === 'good'"
            [class.wifi-medium]="wifiLevel === 'medium'"
            [class.wifi-low]="wifiLevel === 'low'"
            (click)="openWifi()">
            <svg
              class="wifi-icon"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true">
              <path
                d="M2 8.5C7.5 3.5 16.5 3.5 22 8.5
                   M5.5 12C9 8.8 15 8.8 18.5 12
                   M9 15.5C10.7 14 13.3 14 15 15.5"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"/>
              <circle cx="12" cy="19" r="1.5" fill="currentColor"/>
            </svg>
            <span class="button-details">
              <strong>WI-FI</strong>
              <small>{{ wifiText }}</small>
            </span>
          </button>

          <button
            class="header-button"
            type="button"
            [disabled]="loading || paymentSaving"
            (click)="refresh()">
            <span class="refresh-icon" aria-hidden="true">↻</span>
            <span class="button-details">
              <strong>REFRESH</strong>
              <small>Sales records</small>
            </span>
          </button>
        </div>
      </header>

      <!-- Scrollable middle -->
      <div class="sales-content">
        <div class="page-heading">
          <div class="heading-left">
            <div class="icon-box" aria-hidden="true">📊</div>
            <div>
              <span class="eyebrow">MACHINE MANAGEMENT</span>
              <h2>Sales Log</h2>
              <p>Review coffee dispensing and payment records.</p>
            </div>
          </div>
          <span class="page-badge">SALES MANAGEMENT</span>
        </div>

        @if (message) {
          <div
            class="notice raised"
            role="status"
            [class.notice-error]="messageType === 'error'"
            [class.notice-success]="messageType === 'success'">
            <span aria-hidden="true">{{ messageType === 'error' ? '⚠' : '✓' }}</span>
            <span class="notice-text">{{ message }}</span>
            <button
              class="square-button"
              type="button"
              aria-label="Dismiss message"
              (click)="clearMessage()">
              ×
            </button>
          </div>
        }

        <!-- Payment configuration -->
        <section class="panel raised payment-panel">
          <div class="payment-info">
            <div class="icon-box" aria-hidden="true">💳</div>
            <div>
              <span class="eyebrow">PAYMENT CONFIGURATION</span>
              <h2>Payment Required</h2>
              <p>Control whether customers must pay before dispensing.</p>
            </div>
          </div>

          <div class="payment-control">
            <div class="payment-state">
              <strong
                [class.text-green]="paymentRequired === true"
                [class.text-amber]="paymentRequired === false">
                @if (paymentSaving) {
                  SAVING
                } @else if (paymentLoading) {
                  LOADING
                } @else if (paymentRequired === null) {
                  UNAVAILABLE
                } @else {
                  {{ paymentRequired ? 'PAYMENT ON' : 'PAYMENT OFF' }}
                }
              </strong>

              <small>
                @if (paymentSaving) {
                  Waiting for confirmation
                } @else if (paymentLoading) {
                  Reading machine configuration
                } @else if (paymentRequired === null) {
                  Refresh to check the setting
                } @else {
                  {{ paymentRequired ? 'Payment required before dispensing' : 'Free dispensing enabled' }}
                }
              </small>
            </div>

            <label class="payment-switch">
              <input
                #paymentInput
                type="checkbox"
                aria-label="Payment required"
                [checked]="paymentRequired === true"
                [disabled]="paymentLoading || paymentSaving || paymentRequired === null"
                (change)="onPaymentToggle(paymentInput)">
              <span class="switch-track"></span>
            </label>
          </div>

          <div class="payment-note raised">
            <span aria-hidden="true">
              {{ paymentRequired === true ? '🔒' : paymentRequired === false ? '☕' : 'ⓘ' }}
            </span>
            <p>
              @if (paymentRequired === true) {
                Payment is required before dispensing. Successful paid transactions appear in the Sales Log.
              } @else if (paymentRequired === false) {
                Free dispensing is enabled. Completed orders without payment appear as free transactions.
              } @else {
                The payment setting has not been confirmed by the machine.
              }
            </p>
          </div>
        </section>

        <!-- Summary -->
        <section class="summary-grid" aria-label="Filtered sales summary">
          <article class="summary-box raised">
            <div class="icon-box" aria-hidden="true">☕</div>
            <div><small>Total Transactions</small><strong>{{ filteredRecords.length }}</strong></div>
          </article>

          <article class="summary-box raised">
            <div class="icon-box paid-icon" aria-hidden="true">₹</div>
            <div><small>Paid Transactions</small><strong>{{ paidCount }}</strong></div>
          </article>

          <article class="summary-box raised">
            <div class="icon-box free-icon" aria-hidden="true">🎁</div>
            <div><small>Free Transactions</small><strong>{{ freeCount }}</strong></div>
          </article>

          <article class="summary-box raised">
            <div class="icon-box revenue-icon" aria-hidden="true">₹</div>
            <div><small>Total Paid Sales</small><strong>₹{{ totalSales | number:'1.2-2' }}</strong></div>
          </article>
        </section>

        <!-- Filters -->
        <section class="panel raised">
          <div class="panel-heading">
            <div>
              <span class="eyebrow">TRANSACTION FILTERS</span>
              <h2>Filter Transactions</h2>
              <p>Choose a date range and payment status.</p>
            </div>

            <button
              type="button"
              [disabled]="loading || paymentSaving"
              (click)="refresh()">
              {{ loading ? 'Loading…' : '↻ Refresh' }}
            </button>
          </div>

          <div class="filter-group">
            <span class="field-label">QUICK DATE FILTERS</span>

            <div class="quick-filter-grid">
              @for (option of quickFilters; track option.value) {
                <button
                  type="button"
                  [class.chosen]="activeQuickFilter === option.value"
                  [attr.aria-pressed]="activeQuickFilter === option.value"
                  (click)="applyQuickFilter(option.value)">
                  {{ option.label }}
                </button>
              }
            </div>
          </div>

          <div class="filter-group">
            <span class="field-label">CUSTOM DATE RANGE</span>

            <div class="filter-controls">
              <div class="filter-field">
                <label for="sales-from">From date</label>
                <button
                  id="sales-from"
                  class="date-button"
                  type="button"
                  aria-haspopup="dialog"
                  (click)="openCalendar('from')">
                  <span>{{ fromDate ? formatDate(fromDate) : 'Select start date' }}</span>
                  <span aria-hidden="true">▦</span>
                </button>
              </div>

              <div class="filter-field">
                <label for="sales-to">To date</label>
                <button
                  id="sales-to"
                  class="date-button"
                  type="button"
                  aria-haspopup="dialog"
                  (click)="openCalendar('to')">
                  <span>{{ toDate ? formatDate(toDate) : 'Select end date' }}</span>
                  <span aria-hidden="true">▦</span>
                </button>
              </div>

              <div class="filter-field">
                <label for="sales-status">Payment status</label>
                <select
                  #statusSelect
                  id="sales-status"
                  [value]="statusFilter"
                  (change)="onStatusChange(statusSelect.value)">
                  <option value="ALL">All Transactions</option>
                  <option value="PAID">Paid</option>
                  <option value="FREE">Free / No Payment</option>
                  <option value="FAILED">Failed</option>
                  <option value="PENDING">Pending</option>
                </select>
              </div>

              <button type="button" (click)="clearFilters()">Clear Filters</button>
            </div>
          </div>

          <div class="filter-footer">
            <span>Showing <strong>{{ filteredRecords.length }}</strong> transaction(s)</span>
            <strong>{{ activeFilterDescription }}</strong>
          </div>
        </section>

        <!-- Records -->
        <section class="panel raised">
          <div class="panel-heading">
            <div>
              <span class="eyebrow">TRANSACTION HISTORY</span>
              <h2>Dispensing Records</h2>
              <p>Paid and free dispensing history.</p>
            </div>
            <div class="icon-box" aria-hidden="true">📋</div>
          </div>

          <div class="records-count">
            <span>TRANSACTION RECORDS</span>
            <strong>{{ filteredRecords.length }} RECORDS</strong>
          </div>

          @if (filteredRecords.length > 0) {
            <div class="sales-table-box raised">
              <table aria-label="Dispensing records">
                <thead>
                  <tr>
                    <th scope="col">Transaction ID</th>
                    <th scope="col">Date</th>
                    <th scope="col">Time</th>
                    <th scope="col">Coffee Type</th>
                    <th scope="col" class="numeric">Amount</th>
                    <th scope="col">Payment Method</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  @for (record of filteredRecords; track record.id) {
                    <tr>
                      <td class="transaction-id">{{ record.id }}</td>
                      <td>{{ formatDate(record.date) }}</td>
                      <td>{{ record.time }}</td>
                      <td class="drink-name">{{ record.coffeeType }}</td>
                      <td class="numeric">₹{{ record.amount | number:'1.2-2' }}</td>
                      <td>{{ record.paymentMethod }}</td>
                      <td>
                        <span class="record-status" [ngClass]="record.status.toLowerCase()">
                          {{ record.status }}
                        </span>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <div class="empty-box raised">
              <div class="icon-box" aria-hidden="true">{{ loading ? '↻' : '📋' }}</div>
              <h3>
                {{ loading ? 'Loading Sales Records' :
                  recordsError ? 'Sales Records Unavailable' : 'No Sales Records Found' }}
              </h3>
              <p>
                {{ loading ? 'Reading order history from the backend.' :
                  recordsError ? 'Refresh to try loading the order history again.' :
                  'No transactions match the current filters.' }}
              </p>

              @if (recordsError) {
                <button type="button" [disabled]="loading || paymentSaving" (click)="refresh()">
                  ↻ Retry
                </button>
              } @else if (!loading) {
                <button type="button" (click)="clearFilters()">Clear Filters</button>
              }
            </div>
          }
        </section>
      </div>

      <footer class="page-footer">
        <button class="footer-button" type="button" (click)="goBack()">← Back</button>
        <span>GEMINI • COFFEE SYSTEM</span>
        <button class="footer-button" type="button" (click)="home()">⌂ Home</button>
      </footer>
    </main>

    <!-- Native modal keeps keyboard focus inside the calendar. -->
    <dialog
      #calendarDialog
      class="date-dialog"
      aria-labelledby="calendar-title"
      (click)="onDialogClick($event)"
      (close)="onCalendarClosed()">

      <div class="calendar-layout">
        <div class="calendar-side">
          <div>
            <span class="eyebrow">CUSTOM DATE RANGE</span>
            <h2 id="calendar-title">
              {{ selectedDateTarget === 'from' ? 'Select Start Date' : 'Select End Date' }}
            </h2>
          </div>

          <div class="date-targets">
            <button
              type="button"
              [class.chosen]="selectedDateTarget === 'from'"
              [attr.aria-pressed]="selectedDateTarget === 'from'"
              (click)="switchCalendarTarget('from')">
              <small>FROM</small>
              <strong>{{ draftFromDate ? formatDate(draftFromDate) : 'Not selected' }}</strong>
            </button>

            <button
              type="button"
              [class.chosen]="selectedDateTarget === 'to'"
              [attr.aria-pressed]="selectedDateTarget === 'to'"
              (click)="switchCalendarTarget('to')">
              <small>TO</small>
              <strong>{{ draftToDate ? formatDate(draftToDate) : 'Not selected' }}</strong>
            </button>
          </div>

          <button type="button" (click)="selectToday()">Today</button>

          <div class="calendar-actions">
            <button type="button" (click)="closeCalendar()">Cancel</button>
            <button class="apply-button" type="button" (click)="applyCalendarSelection()">
              Apply Date
            </button>
          </div>
        </div>

        <div class="calendar-main">
          <div class="month-navigation">
            <button type="button" aria-label="Previous month" (click)="changeMonth(-1)">‹</button>
            <strong aria-live="polite">{{ calendarMonthLabel }}</strong>
            <button type="button" aria-label="Next month" (click)="changeMonth(1)">›</button>
          </div>

          <div class="calendar-grid">
            @for (day of weekdays; track day) {
              <div class="weekday">{{ day }}</div>
            }

            @for (day of calendarDays; track day.value) {
              <button
                type="button"
                class="day-button"
                [class.outside]="day.outsideMonth"
                [class.is-today]="day.value === todayValue"
                [class.chosen]="day.value === selectedDraftDate"
                [attr.aria-pressed]="day.value === selectedDraftDate"
                [attr.aria-label]="formatDate(day.value)"
                [attr.aria-current]="day.value === todayValue ? 'date' : null"
                (click)="selectCalendarDate(day.date)">
                {{ day.dayNumber }}
              </button>
            }
          </div>
        </div>
      </div>
    </dialog>
  `,

  styles: [`
    /* Shared variables are on the host so the calendar uses the same theme. */
    :host {
      --ink: #20242a;
      --muted: #46515c;
      --brand: #38251c;
      --surface: #ffffff;
      --soft: #f5f7f8;
      --edge: #828c96;
      --lower-edge: #68727d;
      --line: #ccd3d9;
      --green: #175e39;
      --amber: #805000;
      --red: #982e32;
      --blue: #245886;
      --focus: #2565a0;
      --depth:
        0 2px 0 var(--lower-edge),
        0 4px 7px rgba(28,38,48,.24);

      display: block;
      position: fixed;
      inset: 0;
      overflow: hidden;
      color-scheme: light;
      color: var(--ink);
      font: 14px/1.35 "Segoe UI", Arial, sans-serif;
    }

    *, *::before, *::after {
      box-sizing: border-box;
    }

    .sales-page {
      display: flex;
      flex-direction: column;
      gap: 9px;
      width: 100%;
      height: 100%;
      min-width: 0;
      min-height: 0;
      padding: 9px 12px 8px;
      overflow: hidden;
      background: var(--surface);
      color: var(--ink);
    }

    .raised, button, select {
      border: 2px solid var(--edge);
      border-radius: 12px;
      background: var(--surface);
      color: var(--ink);
      box-shadow: var(--depth);
    }

    button, select {
      min-height: 60px;
      min-width: 0;
      padding: 6px 12px;
      font: 700 13px/1.2 "Segoe UI", Arial, sans-serif;
      cursor: pointer;
      touch-action: manipulation;
    }

    button { appearance: none; }

    @media (hover: hover) {
      button:hover:not(:disabled) {
        background: var(--soft);
        border-color: #626e79;
      }
    }

    button:active:not(:disabled) {
      transform: translateY(1px);
      box-shadow: 0 1px 0 var(--lower-edge), 0 2px 3px rgba(28,38,48,.18);
    }

    button:disabled { opacity: .52; cursor: not-allowed; }

    button:focus-visible,
    select:focus-visible,
    .payment-switch input:focus-visible + .switch-track {
      outline: 3px solid var(--focus);
      outline-offset: 2px;
    }

    h1, h2, h3 {
      margin: 0;
      color: var(--ink);
      line-height: 1.15;
      font-weight: 800;
    }

    h2 { font-size: 18px; }
    h3 { font-size: 16px; }

    p {
      margin: 4px 0 0;
      color: var(--muted);
      font-size: 13px;
      line-height: 1.4;
    }

    small { color: var(--muted); }

    /* Header */
    .gemini-header {
      flex: none;
      display: grid;
      grid-template-columns: minmax(0,1fr) auto minmax(0,1fr);
      align-items: center;
      gap: 8px;
      padding: 5px 8px 8px;
    }

    .gemini-brand,
    .header-controls,
    .header-button,
    .heading-left,
    .payment-info,
    .payment-control,
    .summary-box,
    .payment-note,
    .notice {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }

    .brand-icon, .icon-box {
      display: grid;
      place-items: center;
      flex: none;
      width: 42px;
      height: 42px;
      border: 1px solid var(--line);
      border-radius: 11px;
      color: var(--brand);
      background: var(--soft);
      font-size: 22px;
      line-height: 1;
    }

    .brand-icon { background: #f6efe9; }

    .brand-details,
    .button-details,
    .header-clock,
    .payment-state {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }

    .sales-page .brand-details h1 {
      color: var(--brand);
      -webkit-text-fill-color: currentColor;
      font-size: 20px;
      letter-spacing: 1.5px;
    }

    .brand-details span {
      color: var(--muted);
      font-size: 10px;
      font-weight: 700;
      letter-spacing: .45px;
    }

    .header-clock {
      align-items: center;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }

    .header-clock strong { font-size: 19px; }
    .header-clock small { font-size: 11px; }

    .header-controls {
      justify-self: end;
      gap: 7px;
    }

    .header-button {
      justify-content: center;
      width: 110px;
      gap: 6px;
      padding: 5px;
    }

    .button-details { align-items: flex-start; text-align: left; }
    .button-details strong, .button-details small { font-size: 11px; }
    .button-details small { font-weight: 500; }
    .refresh-icon { font-size: 24px; }
    .wifi-icon { flex: none; width: 22px; height: 22px; color: #65717c; }
    .wifi-good .wifi-icon { color: var(--green); }
    .wifi-medium .wifi-icon { color: var(--amber); }
    .wifi-low .wifi-icon { color: var(--red); }

    .machine-badge, .page-badge, .record-status {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      padding: 5px 9px;
      border: 1px solid var(--line);
      border-radius: 20px;
      background: var(--soft);
      color: var(--muted);
      font-size: 10px;
      font-weight: 800;
      white-space: nowrap;
    }

    .machine-badge.online, .record-status.paid {
      color: var(--green);
      background: #eef8f1;
      border-color: #b4d4bd;
    }

    .machine-badge.offline, .record-status.failed {
      color: var(--red);
      background: #fff1f1;
      border-color: #e3bec0;
    }

    .record-status.free {
      color: var(--blue);
      background: #edf5ff;
      border-color: #bdd2e6;
    }

    .record-status.pending {
      color: var(--amber);
      background: #fff5df;
      border-color: #e1cb98;
    }

    .status-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: currentColor;
    }

    /* Page structure */
    .sales-content {
      flex: 1 1 0;
      min-height: 0;
      min-width: 0;
      padding: 4px 7px 14px;
      overflow: auto;
      scrollbar-width: thin;
      scrollbar-color: #8b969f transparent;
    }

    .page-heading, .panel-heading, .filter-footer,
    .records-count, .page-footer, .month-navigation {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .page-heading { margin: 2px 0 14px; }
    .page-heading h2 { font-size: 22px; }

    .eyebrow, .field-label {
      display: block;
      color: var(--muted);
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 1px;
    }

    .eyebrow { margin-bottom: 3px; }
    .field-label { margin-bottom: 8px; }

    .panel {
      min-width: 0;
      margin-bottom: 14px;
      padding: 14px;
    }

    .panel-heading { margin-bottom: 14px; }

    .notice {
      margin-bottom: 14px;
      padding: 7px 10px;
    }

    .notice-error { color: var(--red); border-color: #ab666a; }
    .notice-success { color: var(--green); border-color: #779b82; }
    .notice-text { flex: 1; overflow-wrap: anywhere; }
    .square-button { width: 60px; font-size: 23px; }

    /* Payment configuration */
    .payment-panel {
      display: grid;
      grid-template-columns: minmax(0,1fr) auto;
      align-items: center;
      gap: 12px;
    }

    .payment-state { text-align: right; }
    .payment-state strong { font-size: 13px; }
    .payment-state small { font-size: 12px; }
    .text-green, .paid-icon { color: var(--green); }
    .text-amber, .revenue-icon { color: var(--amber); }
    .free-icon { color: var(--blue); }

    .payment-note {
      grid-column: 1 / -1;
      padding: 10px 12px;
    }

    .payment-note p { margin: 0; }
    .payment-note > span { flex: none; font-size: 18px; }

    .payment-switch {
      position: relative;
      width: 60px;
      height: 60px;
      flex: 0 0 60px;
    }

    .payment-switch input {
      position: absolute;
      inset: 0;
      z-index: 1;
      width: 100%;
      height: 100%;
      margin: 0;
      opacity: 0;
      cursor: pointer;
    }

    .switch-track {
      position: absolute;
      inset: 15px 3px;
      border-radius: 20px;
      background: #68727c;
      pointer-events: none;
    }

    .switch-track::before {
      content: "";
      position: absolute;
      top: 4px;
      left: 4px;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: white;
    }

    .payment-switch input:checked + .switch-track { background: #19643d; }
    .payment-switch input:checked + .switch-track::before { transform: translateX(24px); }
    .payment-switch input:disabled + .switch-track { opacity: .5; }

    /* Summary */
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(4,minmax(0,1fr));
      gap: 10px;
      margin-bottom: 14px;
    }

    .summary-box { padding: 11px; min-height: 72px; }
    .summary-box > div:last-child { min-width: 0; }
    .summary-box small { display: block; font-size: 12px; }
    .summary-box strong {
      display: block;
      color: var(--ink);
      font-size: 20px;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
      overflow-wrap: anywhere;
    }

    /* Filters */
    .filter-group + .filter-group { margin-top: 16px; }

    .quick-filter-grid {
      display: grid;
      grid-template-columns: repeat(6,minmax(0,1fr));
      gap: 8px;
    }

    .filter-controls {
      display: grid;
      grid-template-columns: repeat(3,minmax(0,1fr)) auto;
      align-items: end;
      gap: 10px;
    }

    .filter-field { min-width: 0; }
    .filter-field label {
      display: block;
      margin-bottom: 5px;
      font-size: 12px;
      font-weight: 700;
    }

    .date-button, select { width: 100%; }
    select, option { color-scheme: light; color: var(--ink); background: white; }

    .date-button {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      text-align: left;
    }

    .date-button span:last-child { font-size: 20px; }

    button.chosen {
      border-color: var(--green);
      background: #eef8f1;
      color: var(--green);
      outline: 2px solid var(--green);
      outline-offset: -4px;
    }

    .filter-footer {
      margin-top: 15px;
      padding-top: 10px;
      border-top: 1px solid var(--line);
      color: var(--muted);
      font-size: 12px;
    }

    /* Transaction table */
    .records-count { margin-bottom: 9px; font-size: 11px; color: var(--muted); }

    .sales-table-box {
      width: 100%;
      overflow-x: auto;
      scrollbar-width: thin;
    }

    table {
      width: 100%;
      min-width: 790px;
      border-collapse: collapse;
      color: var(--ink);
      font-size: 12px;
    }

    th, td {
      padding: 10px 9px;
      border-bottom: 1px solid var(--line);
      text-align: left;
    }

    th { background: #edf1f4; font-weight: 750; white-space: nowrap; }
    td { background: white; }
    tbody tr:nth-child(even) td { background: #f8fafb; }
    tbody tr:last-child td { border-bottom: 0; }
    .transaction-id { max-width: 22ch; overflow-wrap: anywhere; }
    .drink-name { font-weight: 700; }
    .numeric { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }

    .empty-box {
      display: grid;
      justify-items: center;
      gap: 9px;
      padding: 18px;
      text-align: center;
    }

    .empty-box p { margin: 0; }

    /* Footer */
    .sales-page .page-footer {
      flex: none;
      width: 100%;
      margin: 0;
      padding: 5px 0 0;
      border-top: 1px solid var(--line);
      color: var(--brand);
      font-size: 11px;
      font-weight: 750;
      letter-spacing: .7px;
    }

    .footer-button { min-width: 115px; }

    /* Calendar */
    .date-dialog {
      width: min(800px, calc(100vw - 24px));
      max-height: calc(100dvh - 24px);
      margin: auto;
      padding: 14px;
      overflow: auto;
      border: 2px solid var(--edge);
      border-radius: 16px;
      background: white;
      color: var(--ink);
      box-shadow: 0 10px 36px rgba(24,36,48,.28);
      font-family: inherit;
    }

    .date-dialog::backdrop { background: rgba(28,37,46,.45); }

    .calendar-layout {
      display: grid;
      grid-template-columns: minmax(185px,.45fr) minmax(0,1fr);
      gap: 16px;
    }

    .calendar-side, .date-targets {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .date-targets button { text-align: left; }
    .date-targets small, .date-targets strong { display: block; }
    .date-targets small { margin-bottom: 4px; font-size: 10px; }

    .calendar-actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 7px;
      margin-top: auto;
    }

    .calendar-actions button { padding: 5px; }
    .apply-button { border-color: var(--green); color: var(--green); }

    .month-navigation { margin-bottom: 6px; }
    .month-navigation button { width: 60px; font-size: 26px; }
    .month-navigation strong { font-size: 17px; }

    .calendar-grid {
      display: grid;
      grid-template-columns: repeat(7,minmax(0,1fr));
      gap: 5px;
    }

    .weekday {
      padding: 4px 0;
      color: var(--muted);
      text-align: center;
      font-size: 11px;
      font-weight: 700;
    }

    .day-button { padding: 4px; border-radius: 9px; font-size: 15px; }
    .day-button.outside { color: #68727c; background: #f5f7f8; }
    .day-button.is-today { text-decoration: underline; text-underline-offset: 4px; }
    .day-button.chosen { color: var(--green); background: #eef8f1; }

    @media (max-width: 900px) {
      .gemini-header { grid-template-columns: minmax(0,1fr) auto auto; }
      .quick-filter-grid { grid-template-columns: repeat(3,minmax(0,1fr)); }
      .filter-controls { grid-template-columns: repeat(2,minmax(0,1fr)); }
    }

    @media (max-width: 700px) {
      .gemini-header { grid-template-columns: 1fr auto; }
      .header-controls { grid-column: 1 / -1; justify-self: stretch; justify-content: flex-end; }
      .payment-panel { grid-template-columns: 1fr; }
      .payment-control { justify-content: space-between; }
      .payment-state { text-align: left; }
      .summary-grid { grid-template-columns: repeat(2,minmax(0,1fr)); }
      .page-badge { display: none; }
      .calendar-layout { grid-template-columns: 1fr; }
      .date-targets { flex-direction: row; }
      .date-targets button { flex: 1; }
      .calendar-actions { margin-top: 0; }
    }

    @media (max-width: 480px) {
      .sales-page { padding: 6px; }
      .header-controls { gap: 4px; }
      .header-button { flex: 1; }
      .filter-controls { grid-template-columns: 1fr; }
      .quick-filter-grid { grid-template-columns: repeat(2,minmax(0,1fr)); }
      .page-footer > span { display: none; }
      .summary-box { align-items: flex-start; flex-direction: column; }
      .calendar-grid { gap: 3px; }
      .day-button { min-height: 44px; }
    }
  `]
})
export class PaymentLog implements OnInit, OnDestroy {
  readonly store = inject(StoreService);

  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);

  private readonly paymentApi = '/api/v1/settings/payment';
  private readonly salesApi = '/api/v1/admin/orders';

  @ViewChild('calendarDialog', { static: true })
  private calendarDialog!: ElementRef<HTMLDialogElement>;

  private clockTimer?: ReturnType<typeof setInterval>;
  private destroyed = false;

  readonly timeText = signal('');
  readonly dateText = signal('');

  message = '';
  messageType: 'success' | 'error' = 'success';

  loading = false;
  paymentLoading = false;
  paymentSaving = false;
  paymentRequired: boolean | null = null;
  recordsError = false;

  records: SalesRecord[] = [];
  filteredRecords: SalesRecord[] = [];
  paidCount = 0;
  freeCount = 0;
  totalSales = 0;

  fromDate = '';
  toDate = '';
  statusFilter: StatusFilter = 'ALL';
  activeQuickFilter: QuickFilter | null = 'ALL';

  selectedDateTarget: DateTarget = 'from';
  draftFromDate = '';
  draftToDate = '';
  calendarMonth = new Date();
  calendarMonthLabel = '';
  calendarDays: CalendarDay[] = [];
  todayValue = '';

  readonly weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  readonly quickFilters: { label: string; value: QuickFilter }[] = [
    { label: 'Today', value: 'TODAY' },
    { label: 'Yesterday', value: 'YESTERDAY' },
    { label: 'Last 7 Days', value: 'LAST_7' },
    { label: 'Last 30 Days', value: 'LAST_30' },
    { label: 'This Month', value: 'THIS_MONTH' },
    { label: 'All Time', value: 'ALL' }
  ];

  ngOnInit(): void {
    this.updateClock();
    this.clockTimer = setInterval(() => this.updateClock(), 1000);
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

    this.timeText.set(now.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }));

    this.dateText.set(now.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }));

    const currentDay = this.toDateString(now);

    if (this.todayValue !== currentDay) {
      this.todayValue = currentDay;

      if (this.activeQuickFilter && this.activeQuickFilter !== 'ALL') {
        this.applyQuickFilter(this.activeQuickFilter);
      }
    }
  }

  /* Header and navigation */

  get wifiLevel(): string {
    const level = String(this.store.status()?.wifi?.level ?? '').toLowerCase();

    if (['good', 'high', 'excellent', 'strong'].some(word => level.includes(word))) {
      return 'good';
    }

    if (['medium', 'fair', 'moderate'].some(word => level.includes(word))) {
      return 'medium';
    }

    if (['low', 'weak', 'poor', 'bad'].some(word => level.includes(word))) {
      return 'low';
    }

    return 'unknown';
  }

  get wifiText(): string {
    switch (this.wifiLevel) {
      case 'good': return 'Excellent';
      case 'medium': return 'Average';
      case 'low': return 'Weak';
      default: return 'No Signal';
    }
  }

  openWifi(): void {
    void this.router.navigateByUrl('/wifi');
  }

  goBack(): void {
    void this.router.navigateByUrl('/settings/maintenance');
  }

  home(): void {
    void this.router.navigateByUrl('/');
  }

  /* Refresh and payment settings */

  async refresh(): Promise<void> {
    if (this.loading || this.paymentSaving) return;

    this.loading = true;
    this.clearMessage();

    try {
      const errors = await Promise.all([
        this.loadPaymentSetting(),
        this.loadSalesRecords()
      ]);

      if (this.destroyed) return;

      const details = errors.filter((value): value is string => value !== null);

      if (details.length > 0) {
        this.showError(details.join(' '));
      }
    } finally {
      if (!this.destroyed) this.loading = false;
    }
  }

  private async loadPaymentSetting(): Promise<string | null> {
    this.paymentLoading = true;

    try {
      const result = await firstValueFrom(
        this.http.get<PaymentSettingsResponse>(this.paymentApi)
      );

      if (typeof result?.upi_enabled !== 'boolean') {
        throw new Error('Invalid payment configuration received.');
      }

      if (!this.destroyed) {
        this.paymentRequired = result.upi_enabled;
      }

      return null;
    } catch (error) {
      if (!this.destroyed) {
        this.paymentRequired = null;
      }

      return 'Could not load payment settings. ' + this.getErrorMessage(error);
    } finally {
      if (!this.destroyed) this.paymentLoading = false;
    }
  }

  async onPaymentToggle(input: HTMLInputElement): Promise<void> {
    const enabled = input.checked;

    // Keep the switch on the last confirmed setting while saving.
    input.checked = this.paymentRequired === true;

    if (
      this.paymentLoading ||
      this.paymentSaving ||
      this.paymentRequired === null ||
      enabled === this.paymentRequired
    ) {
      return;
    }

    this.paymentSaving = true;
    this.clearMessage();

    try {
      const result = await firstValueFrom(
        this.http.put<PaymentSettingsResponse>(
          this.paymentApi,
          { upi_enabled: enabled }
        )
      );

      if (this.destroyed) return;

      if (typeof result?.upi_enabled !== 'boolean') {
        throw new Error('Backend did not confirm the payment mode.');
      }

      this.paymentRequired = result.upi_enabled;

      if (result.upi_enabled !== enabled) {
        this.showError('The machine did not apply the requested payment mode.');
        return;
      }

      this.showSuccess(
        enabled
          ? 'Payment requirement enabled.'
          : 'Payment requirement disabled. Free dispensing is enabled.'
      );
    } catch (error) {
      if (!this.destroyed) {
        this.showError('Could not confirm the payment change. ' + this.getErrorMessage(error));
      }
    } finally {
      if (!this.destroyed) this.paymentSaving = false;
    }
  }

  /* Order history */

  private async loadSalesRecords(): Promise<string | null> {
    const collected: BackendOrder[] = [];
    const pageSize = 100;
    const maxPages = 100;

    try {
      for (let page = 0; page < maxPages; page++) {
        const response = await firstValueFrom(
          this.http.get<OrderHistoryResponse | BackendOrder[]>(this.salesApi, {
            params: {
              limit: String(pageSize),
              offset: String(page * pageSize)
            }
          })
        );

        if (this.destroyed) return null;

        const batch = Array.isArray(response)
          ? response
          : response?.items ?? response?.orders;

        if (!Array.isArray(batch)) {
          throw new Error('Unexpected order history response format.');
        }

        collected.push(...batch);

        const total = Array.isArray(response) ? undefined : response.total;

        if (
          batch.length < pageSize ||
          (typeof total === 'number' && collected.length >= total)
        ) {
          break;
        }

        if (page === maxPages - 1) {
          throw new Error('Order history exceeds the current retrieval limit.');
        }
      }

      // Offset pages can overlap when new orders arrive during a refresh.
      const byId = new Map<string, SalesRecord>();

      for (const order of collected) {
        const record = this.mapOrder(order);
        if (record) byId.set(record.id, record);
      }

      this.records = Array.from(byId.values()).sort(
        (a, b) => b.timestamp - a.timestamp
      );

      this.recordsError = false;
      this.updateFilteredRecords();
      return null;
    } catch (error) {
      if (!this.destroyed) this.recordsError = true;

      const previous = this.records.length > 0
        ? ' Showing the last loaded records.'
        : '';

      return 'Could not load sales records. ' + this.getErrorMessage(error) + previous;
    }
  }

  private mapOrder(order: BackendOrder): SalesRecord | null {
    if (!order || order.id === null || order.id === undefined || order.id === '') {
      return null;
    }

    const timestamp = this.parseTimestamp(order.created_at);
    if (timestamp === null) return null;

    const date = new Date(timestamp);
    const state = String(order.state ?? '').trim().toUpperCase();
    const mode = String(order.mode ?? '').trim().toLowerCase();

    const status = this.mapStatus(state, mode, order.paid === true);
    const price = Number(order.price_rupees ?? 0);

    let paymentMethod = mode.toUpperCase() || 'Unknown';

    if (mode === 'upi') paymentMethod = 'UPI';
    if (mode === 'cash') paymentMethod = status === 'FREE' ? 'No Payment' : 'Cash Mode';

    return {
      id: String(order.id),
      timestamp,
      date: this.toDateString(date),
      time: date.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      }),
      coffeeType: this.getDrinkName(order.drink),
      amount: status === 'PAID' && Number.isFinite(price) ? Math.max(0, price) : 0,
      paymentMethod,
      status
    };
  }

  private mapStatus(state: string, mode: string, paid: boolean): PaymentStatus {
    if (state === 'DONE') {
      if (paid && mode === 'upi') return 'PAID';
      if (!paid && mode === 'cash') return 'FREE';
    }

    switch (state) {
      case 'PAYMENT_FAILED':
      case 'PAYMENT_TIMEOUT':
      case 'DISPENSE_FAILED':
      case 'CANCELLED':
      case 'EXPIRED':
        return 'FAILED';

      default:
        return 'PENDING';
    }
  }

  private getDrinkName(drink: number | string): string {
    const names: Record<string, string> = {
      coffee: 'Coffee',
      black_coffee: 'Black Coffee',
      milk: 'Milk',
      hot_water: 'Hot Water'
    };

    const key = String(drink).trim().toLowerCase();
    return names[key] ?? ('Drink ' + drink);
  }

  private parseTimestamp(value: number | string | null | undefined): number | null {
    if (value === null || value === undefined) return null;
    if (typeof value === 'string' && value.trim() === '') return null;

    const numeric = Number(value);
    let timestamp: number;

    if (Number.isFinite(numeric)) {
      timestamp = Math.abs(numeric) < 1e11 ? numeric * 1000 : numeric;
    } else {
      timestamp = Date.parse(String(value));
    }

    return Number.isFinite(new Date(timestamp).getTime()) ? timestamp : null;
  }

  /* Filtered records and totals */

  private updateFilteredRecords(): void {
    this.filteredRecords = this.records.filter(record =>
      (!this.fromDate || record.date >= this.fromDate) &&
      (!this.toDate || record.date <= this.toDate) &&
      (this.statusFilter === 'ALL' || record.status === this.statusFilter)
    );

    this.paidCount = 0;
    this.freeCount = 0;
    let paidPaise = 0;

    for (const record of this.filteredRecords) {
      if (record.status === 'PAID') {
        this.paidCount++;
        paidPaise += Math.round(record.amount * 100);
      } else if (record.status === 'FREE') {
        this.freeCount++;
      }
    }

    this.totalSales = paidPaise / 100;
  }

  get activeFilterDescription(): string {
    const filter = this.quickFilters.find(option => option.value === this.activeQuickFilter);
    return filter?.label ?? (this.fromDate || this.toDate ? 'Custom date range' : 'All dates');
  }

  applyQuickFilter(filter: QuickFilter): void {
    this.activeQuickFilter = filter;

    if (filter === 'ALL') {
      this.fromDate = '';
      this.toDate = '';
      this.updateFilteredRecords();
      return;
    }

    const now = new Date();
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const start = new Date(end.getTime());

    switch (filter) {
      case 'TODAY':
        break;

      case 'YESTERDAY':
        start.setDate(start.getDate() - 1);
        end.setDate(end.getDate() - 1);
        break;

      case 'LAST_7':
        start.setDate(start.getDate() - 6);
        break;

      case 'LAST_30':
        start.setDate(start.getDate() - 29);
        break;

      case 'THIS_MONTH':
        start.setDate(1);
        break;
    }

    this.fromDate = this.toDateString(start);
    this.toDate = this.toDateString(end);
    this.updateFilteredRecords();
  }

  onStatusChange(value: string): void {
    switch (value) {
      case 'PAID':
      case 'FREE':
      case 'FAILED':
      case 'PENDING':
        this.statusFilter = value;
        break;

      default:
        this.statusFilter = 'ALL';
    }

    this.updateFilteredRecords();
  }

  clearFilters(): void {
    this.statusFilter = 'ALL';
    this.draftFromDate = '';
    this.draftToDate = '';
    this.applyQuickFilter('ALL');
  }

  /* Calendar */

  get selectedDraftDate(): string {
    return this.selectedDateTarget === 'from' ? this.draftFromDate : this.draftToDate;
  }

  openCalendar(target: DateTarget): void {
    this.draftFromDate = this.fromDate;
    this.draftToDate = this.toDate;
    this.selectedDateTarget = target;

    const selected = this.selectedDraftDate;
    this.setCalendarMonth(selected ? this.parseDate(selected) : new Date());

    const dialog = this.calendarDialog.nativeElement;
    if (!dialog.open) dialog.showModal();
  }

  switchCalendarTarget(target: DateTarget): void {
    this.selectedDateTarget = target;

    if (this.selectedDraftDate) {
      this.setCalendarMonth(this.parseDate(this.selectedDraftDate));
    }
  }

  private setCalendarMonth(date: Date): void {
    const year = date.getFullYear();
    const month = date.getMonth();

    this.calendarMonth = new Date(year, month, 1);

    this.calendarMonthLabel = this.calendarMonth.toLocaleDateString('en-IN', {
      month: 'long',
      year: 'numeric'
    });

    const offset = (this.calendarMonth.getDay() + 6) % 7;
    const days: CalendarDay[] = [];

    for (let index = 0; index < 42; index++) {
      const cellDate = new Date(year, month, index - offset + 1);

      days.push({
        date: cellDate,
        value: this.toDateString(cellDate),
        dayNumber: cellDate.getDate(),
        outsideMonth: cellDate.getMonth() !== month
      });
    }

    this.calendarDays = days;
  }

  changeMonth(direction: number): void {
    this.setCalendarMonth(new Date(
      this.calendarMonth.getFullYear(),
      this.calendarMonth.getMonth() + direction,
      1
    ));
  }

  selectCalendarDate(date: Date): void {
    const value = this.toDateString(date);

    if (this.selectedDateTarget === 'from') {
      this.draftFromDate = value;

      if (this.draftToDate && this.draftToDate < value) {
        this.draftToDate = '';
      }
    } else {
      this.draftToDate = value;

      if (this.draftFromDate && this.draftFromDate > value) {
        this.draftFromDate = '';
      }
    }

    if (
      date.getFullYear() !== this.calendarMonth.getFullYear() ||
      date.getMonth() !== this.calendarMonth.getMonth()
    ) {
      this.setCalendarMonth(date);
    }
  }

  selectToday(): void {
    this.selectCalendarDate(new Date());
  }

  applyCalendarSelection(): void {
    this.fromDate = this.draftFromDate;
    this.toDate = this.draftToDate;
    this.activeQuickFilter = this.fromDate || this.toDate ? null : 'ALL';

    this.updateFilteredRecords();
    this.closeCalendar();
  }

  closeCalendar(): void {
    this.calendarDialog.nativeElement.close();
  }

  onCalendarClosed(): void {
    this.draftFromDate = this.fromDate;
    this.draftToDate = this.toDate;
  }

  onDialogClick(event: MouseEvent): void {
    const dialog = this.calendarDialog.nativeElement;
    if (event.target !== dialog) return;

    const bounds = dialog.getBoundingClientRect();
    const outside =
      event.clientX < bounds.left ||
      event.clientX > bounds.right ||
      event.clientY < bounds.top ||
      event.clientY > bounds.bottom;

    if (outside) this.closeCalendar();
  }

  /* Date formatting */

  private toDateString(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return [year, month, day].join('-');
  }

  private parseDate(value: string): Date {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  formatDate(value: string): string {
    if (!value) return '';

    return this.parseDate(value).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  /* Messages */

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const detail = error.error?.error?.message ?? error.error?.detail;

      if (typeof detail === 'string' && detail.trim()) return detail;

      switch (error.status) {
        case 0: return 'Backend connection unavailable.';
        case 401:
        case 403: return 'Administrator authentication or permission required.';
        case 404: return 'Backend API endpoint not found.';
        default: return 'HTTP ' + error.status;
      }
    }

    return error instanceof Error ? error.message : 'Unknown error.';
  }

  clearMessage(): void {
    this.message = '';
  }

  private showSuccess(text: string): void {
    this.messageType = 'success';
    this.message = text;
  }

  private showError(text: string): void {
    this.messageType = 'error';
    this.message = text;
  }
}