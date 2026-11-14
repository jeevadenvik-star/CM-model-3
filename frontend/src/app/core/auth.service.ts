
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ApiService } from './api.service';
import { Scope } from './models';

const IDLE_MS = 5 * 60 * 1000;   // matches the backend's 5-minute sliding token

/** Holds the operator token in memory only (never localStorage: a reload logs out). */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private timer: ReturnType<typeof setTimeout> | null = null;

  readonly token = signal<string | null>(null);
  readonly scope = signal<Scope | null>(null);
  readonly loggedIn = computed(() => this.token() !== null);

  async login(pin: string, scope: Scope): Promise<void> {
    const r = await this.api.login(pin, scope);
    this.token.set(r.token);
    this.scope.set(r.scope);
    this.touch();
  }

  /** Change the existing PIN after verifying the old PIN. */
  async changePin(oldPin: string, newPin: string): Promise<void> {
    const currentScope = this.scope();

    if (!this.token() || !currentScope) {
      throw new Error('Please log in before changing the PIN.');
    }

    await this.api.changePin(currentScope, oldPin, newPin);
    this.touch();
  }

  /** Call on every operator interaction; mirrors the sliding expiry on the server. */
  touch(): void {
    if (!this.token()) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.expire(), IDLE_MS);
  }

  async logout(): Promise<void> {
    const had = this.token();
    this.clear();
    if (had) { try { await this.api.logout(); } catch { /* token already gone */ } }
  }

  expire(): void { this.clear(); void this.router.navigateByUrl('/'); }

  private clear(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null; this.token.set(null); this.scope.set(null);
  }
}
