
import {
  HttpClient,
  HttpErrorResponse
} from '@angular/common/http';

import {
  Injectable,
  inject
} from '@angular/core';

import { firstValueFrom } from 'rxjs';

import {
  ApiErrorBody,
  Menu,
  Order,
  Scope,
  Strength,
  SystemStatus
} from './models';

const BASE = '/api/v1';

/* =========================================================
   GEMINI AUTOMATIC COFFEE MACHINE
   FRONTEND API SERVICE

   Backend:
   Python FastAPI

   API prefix:
   /api/v1

   Keep all HTTP communication centralized here.
========================================================= */

/* =========================================================
   COFFEE SETTINGS
========================================================= */

export interface CoffeeSettings {
  on_time: number;
  milk_on_time: number;
  milk_delay_time: number;

  milk_rev_ratio: number;
  coffee_rev_ratio: number;

  strength_ratio: number;
  milk_ratio: number;
  total_quantity: number;
}

export interface CoffeeSettingsUpdate {
  strength_ratio?: number;
  total_quantity?: number;
}

export interface CoffeeSettingsUpdateResponse {
  strength_ratio: number;
  total_quantity: number;
}

/* =========================================================
   BLACK COFFEE SETTINGS
========================================================= */

export interface BlackCoffeeSettings {
  coffee_on_time: number;
  hot_water_on_time: number;
  water_delay_time: number;
  rev_ratio: number;
}

/* =========================================================
   MILK SETTINGS
========================================================= */

export interface MilkSettings {
  on_time: number;
  delay_time: number;
  rev_ratio: number;
}

/* =========================================================
   HOT WATER SETTINGS
========================================================= */

export interface HotWaterSettings {
  on_time: number;
  delay_time: number;
}

/* =========================================================
   TIMING SETTINGS

   Matches backend TimingConfig / TimingIn.
========================================================= */

export interface TimingSettings {
  coffee_on: number;
  coffee_milk_on: number;

  black_coffee_on: number;
  black_hot_water_on: number;

  milk_on: number;
  hot_water_on: number;
}

export type TimingSettingsUpdate =
  Partial<TimingSettings>;

/* =========================================================
   TEMPERATURE SETTINGS

   Matches backend TempConfig / TemperatureIn.
========================================================= */

export interface TemperatureSettings {
  gemini_min: number;
  gemini_max: number;

  hot_water_min: number;
  hot_water_max: number;

  warmer_min: number;
  warmer_max: number;

  milk_min: number;
  milk_max: number;
}

export type TemperatureSettingsUpdate =
  Partial<TemperatureSettings>;

export interface TemperatureLimits {
  gemini: number;
  hot_water: number;
  warmer: number;
  milk: number;
}

/* =========================================================
   COMPLETE BACKEND SETTINGS RESPONSE

   GET /api/v1/settings
========================================================= */

export interface MachineSettingsResponse {
  coffee: CoffeeSettings;
  black_coffee: BlackCoffeeSettings;
  milk: MilkSettings;
  hot_water: HotWaterSettings;

  timing: TimingSettings;
  temperature: TemperatureSettings;

  limits: {
    max_temp: TemperatureLimits;
  };
}

/* =========================================================
   PAYMENT SETTINGS

   GET /api/v1/settings/payment
   PUT /api/v1/settings/payment
========================================================= */

export interface PaymentSettings {
  upi_enabled: boolean;
  prices: Record<string, number>;
}

export interface PaymentSettingsUpdate {
  upi_enabled?: boolean;
  prices?: Record<string, number>;
}

/* =========================================================
   API SERVICE
========================================================= */

@Injectable({
  providedIn: 'root'
})
export class ApiService {

  private readonly http = inject(HttpClient);

  /* =======================================================
     SHARED HTTP HELPERS
  ======================================================= */

  private get<T>(path: string): Promise<T> {
    return firstValueFrom(
      this.http.get<T>(BASE + path)
    );
  }

  private post<T>(
    path: string,
    body: unknown = {}
  ): Promise<T> {
    return firstValueFrom(
      this.http.post<T>(BASE + path, body)
    );
  }

  private put<T>(
    path: string,
    body: unknown
  ): Promise<T> {
    return firstValueFrom(
      this.http.put<T>(BASE + path, body)
    );
  }

  /* =======================================================
     SYSTEM
  ======================================================= */

  menu(): Promise<Menu> {
    return this.get<Menu>('/menu');
  }

  status(): Promise<SystemStatus> {
    return this.get<SystemStatus>(
      '/system/status'
    );
  }

  /* =======================================================
     ORDERS

     The drink is selected by the machine controller.
  ======================================================= */

  currentOrder(): Promise<{
    order: Order | null;
  }> {
    return this.get('/orders/current');
  }

  setStrength(
    strength: Strength
  ): Promise<{ order: Order }> {
    return this.put(
      '/orders/current/strength',
      { strength }
    );
  }

  startOrder(): Promise<{
    order: Order;
  }> {
    return this.post(
      '/orders/current/start'
    );
  }

  cancelOrder(): Promise<{
    order: Order;
  }> {
    return this.post(
      '/orders/current/cancel'
    );
  }

  qrUrl(orderId: string): string {
    return (
      `${BASE}/orders/current/payment/qr` +
      `?o=${encodeURIComponent(orderId)}`
    );
  }

  /* =======================================================
     AUTHENTICATION
  ======================================================= */

  login(
    pin: string,
    scope: Scope
  ): Promise<{
    token: string;
    scope: Scope;
    expires_in_s: number;
  }> {
    return this.post(
      '/auth/login',
      { pin, scope }
    );
  }

  logout(): Promise<unknown> {
    return this.post('/auth/logout');
  }

  changePin(
    scope: string,
    old_pin: string,
    new_pin: string
  ): Promise<unknown> {
    return this.post(
      '/auth/pin/change',
      {
        scope,
        old_pin,
        new_pin
      }
    );
  }

  /* =======================================================
     MACHINE COUNTS / MAINTENANCE
  ======================================================= */

  counts(): Promise<any> {
    return this.get<any>(
      '/machine/counts'
    );
  }

  resetCounts(): Promise<unknown> {
    return this.post(
      '/machine/counts/reset'
    );
  }

  startCleaning(): Promise<unknown> {
    return this.post(
      '/maintenance/cleaning'
    );
  }

  setServiceMode(
    enabled: boolean
  ): Promise<unknown> {
    return this.post(
      '/admin/service-mode',
      { enabled }
    );
  }

  /* =======================================================
     EXISTING SETTINGS METHODS

     Keep these methods for compatibility with
     the Angular pages already using them.
  ======================================================= */

  settings(): Promise<any> {
    return this.get<any>(
      '/settings'
    );
  }

  refreshSettings(): Promise<any> {
    return this.post<any>(
      '/settings/refresh'
    );
  }

  saveCoffee(body: unknown): Promise<any> {
    return this.put<any>(
      '/settings/coffee',
      body
    );
  }

  saveTiming(body: unknown): Promise<any> {
    return this.put<any>(
      '/settings/timing',
      body
    );
  }

  saveTemperature(body: unknown): Promise<any> {
    return this.put<any>(
      '/settings/temperature',
      body
    );
  }

  payment(): Promise<any> {
    return this.get<any>(
      '/settings/payment'
    );
  }

  savePayment(body: unknown): Promise<any> {
    return this.put<any>(
      '/settings/payment',
      body
    );
  }

  /* =======================================================
     NEW TYPED SETTINGS METHODS

     Use these as we connect each Settings page.
  ======================================================= */

  getMachineSettings(): Promise<MachineSettingsResponse> {
    return this.get<MachineSettingsResponse>(
      '/settings'
    );
  }

  refreshMachineSettings():
    Promise<MachineSettingsResponse> {
    return this.post<MachineSettingsResponse>(
      '/settings/refresh'
    );
  }

  updateCoffeeSettings(
    changes: CoffeeSettingsUpdate
  ): Promise<CoffeeSettingsUpdateResponse> {
    return this.put<CoffeeSettingsUpdateResponse>(
      '/settings/coffee',
      changes
    );
  }

  updateTimingSettings(
    changes: TimingSettingsUpdate
  ): Promise<TimingSettings> {
    return this.put<TimingSettings>(
      '/settings/timing',
      changes
    );
  }

  updateTemperatureSettings(
    changes: TemperatureSettingsUpdate
  ): Promise<TemperatureSettings> {
    return this.put<TemperatureSettings>(
      '/settings/temperature',
      changes
    );
  }

  /* =======================================================
     PAYMENT MANAGEMENT
  ======================================================= */

  getPaymentSettings(): Promise<PaymentSettings> {
    return this.get<PaymentSettings>(
      '/settings/payment'
    );
  }

  updatePaymentSettings(
    changes: PaymentSettingsUpdate
  ): Promise<PaymentSettings> {
    return this.put<PaymentSettings>(
      '/settings/payment',
      changes
    );
  }

  /* =======================================================
     WI-FI
  ======================================================= */

  wifiNetworks(): Promise<any> {
    return this.get<any>(
      '/wifi/networks'
    );
  }

  wifiConnect(
    ssid: string,
    password: string | null
  ): Promise<any> {
    return this.post<any>(
      '/wifi/connect',
      {
        ssid,
        password
      }
    );
  }

}

/* =========================================================
   ERROR HANDLING

   Convert backend errors into readable UI messages.
========================================================= */

export function errorMessage(
  err: unknown
): string {

  if (err instanceof HttpErrorResponse) {

    const body = err.error as
      ApiErrorBody | null;

    if (body?.error?.message) {
      return body.error.message;
    }

    if (Array.isArray(body?.detail)) {
      return 'Please check the values entered.';
    }

    if (err.status === 0) {
      return 'Cannot reach the machine software.';
    }

    if (err.status === 401) {
      return 'Authentication required. Please log in.';
    }

    if (err.status === 403) {
      return 'You do not have permission to change this setting.';
    }

    if (err.status === 404) {
      return 'The requested machine function is unavailable.';
    }

    if (err.status === 409) {
      return 'The machine is not in the required state.';
    }

    if (err.status === 422) {
      return 'The machine rejected these settings. Check the values.';
    }

    if (err.status === 503) {
      return 'Machine settings are not available yet. Try refreshing.';
    }

  }

  return 'Something went wrong. Please try again.';

}

/* =========================================================
   BACKEND ERROR CODE
========================================================= */

export function errorCode(
  err: unknown
): string | null {

  if (err instanceof HttpErrorResponse) {

    const body = err.error as
      ApiErrorBody | null;

    return body?.error?.code ?? null;

  }

  return null;
}
