import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiErrorBody, Menu, Order, Scope, Strength, SystemStatus } from './models';

const BASE = '/api/v1';

/** Thin typed wrapper over the REST API. Keep one method per endpoint. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  private get<T>(p: string) { return firstValueFrom(this.http.get<T>(BASE + p)); }
  private post<T>(p: string, body: unknown = {}) { return firstValueFrom(this.http.post<T>(BASE + p, body)); }
  private put<T>(p: string, body: unknown) { return firstValueFrom(this.http.put<T>(BASE + p, body)); }

  // system
  menu() { return this.get<Menu>('/menu'); }
  status() { return this.get<SystemStatus>('/system/status'); }

  // orders (the drink is picked on the machine; the UI answers what the order asks)
  currentOrder() { return this.get<{ order: Order | null }>('/orders/current'); }
  setStrength(strength: Strength) { return this.put<{ order: Order }>('/orders/current/strength', { strength }); }
  startOrder() { return this.post<{ order: Order }>('/orders/current/start'); }
  cancelOrder() { return this.post<{ order: Order }>('/orders/current/cancel'); }
  qrUrl(orderId: string) { return `${BASE}/orders/current/payment/qr?o=${encodeURIComponent(orderId)}`; }

  // auth
  login(pin: string, scope: Scope) {
    return this.post<{ token: string; scope: Scope; expires_in_s: number }>('/auth/login', { pin, scope });
  }
  logout() { return this.post('/auth/logout'); }
  changePin(scope: string, old_pin: string, new_pin: string) {
    return this.post('/auth/pin/change', { scope, old_pin, new_pin });
  }

  // machine / maintenance
  counts() { return this.get<any>('/machine/counts'); }
  resetCounts() { return this.post('/machine/counts/reset'); }
  startCleaning() { return this.post('/maintenance/cleaning'); }

  // settings
  settings() { return this.get<any>('/settings'); }
  saveCoffee(body: unknown) { return this.put('/settings/coffee', body); }
  saveTiming(body: unknown) { return this.put('/settings/timing', body); }
  saveTemperature(body: unknown) { return this.put('/settings/temperature', body); }
  payment() { return this.get<any>('/settings/payment'); }
  savePayment(body: unknown) { return this.put('/settings/payment', body); }

  // wifi
  wifiNetworks() { return this.get<any>('/wifi/networks'); }
  wifiConnect(ssid: string, password: string | null) { return this.post('/wifi/connect', { ssid, password }); }
  setServiceMode(enabled: boolean) { return this.post('/admin/service-mode', { enabled }); }
}

/** One place that turns any failure into a sentence the customer or operator can read. */
export function errorMessage(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    const body = err.error as ApiErrorBody | null;
    if (body?.error?.message) return body.error.message;
    if (Array.isArray(body?.detail)) return 'Please check the values entered.';
    if (err.status === 0) return 'Cannot reach the machine software.';
  }
  return 'Something went wrong. Please try again.';
}
export function errorCode(err: unknown): string | null {
  return err instanceof HttpErrorResponse ? ((err.error as ApiErrorBody | null)?.error?.code ?? null) : null;
}
