
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';

import { Router } from '@angular/router';
import { StoreService } from '../../core/store.service';

@Component({
  selector: 'app-home',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {

  // =========================================
  // SERVICES
  // =========================================

  protected readonly store = inject(StoreService);

  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  // =========================================
  // LIVE CLOCK STATE
  // =========================================

  protected readonly currentTime = signal(new Date());

  // =========================================
  // CONSTRUCTOR - UPDATE EVERY SECOND
  // =========================================

  constructor() {

    const clock = setInterval(() => {

      this.currentTime.set(new Date());

    }, 1000);

    this.destroyRef.onDestroy(() => {

      clearInterval(clock);

    });
  }

  // =========================================
  // LIVE DATE
  // =========================================

  protected get dateText(): string {

    return this.currentTime().toLocaleDateString(
      'en-IN',
      {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }
    );
  }

  // =========================================
  // LIVE TIME WITH SECONDS
  // =========================================

  protected get timeText(): string {

    return this.currentTime().toLocaleTimeString(
      'en-IN',
      {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }
    );
  }

  // =========================================
  // WI-FI SIGNAL STATUS
  // =========================================

  protected get wifiLevel():
    'low' | 'medium' | 'good' | 'unknown' {

    const level = String(
      this.store.status()?.wifi?.level ?? ''
    ).toLowerCase();

    if (
      ['low', 'weak', 'poor', 'bad']
        .some(value => level.includes(value))
    ) {
      return 'low';
    }

    if (
      ['medium', 'fair', 'moderate']
        .some(value => level.includes(value))
    ) {
      return 'medium';
    }

    if (
      ['good', 'high', 'excellent', 'strong']
        .some(value => level.includes(value))
    ) {
      return 'good';
    }

    return 'unknown';
  }

  // =========================================
  // TEMPERATURE FORMATTER
  // =========================================

  protected temperature(
    value: number | null | undefined
  ): string {

    if (value === null || value === undefined) {
      return '--';
    }

    return `${value.toFixed(1)}°C`;
  }

  // =========================================
  // DECOCTION STRENGTH
  // =========================================

  protected get decoctionStrength(): string {

    const strength =
      this.store.machine()?.coffee_strength;

    if (
      strength === null ||
      strength === undefined
    ) {
      return 'Not available';
    }

    return `${strength}%`;
  }

  // =========================================
  // NAVIGATION - WI-FI
  // =========================================

  protected openWifi(): void {

    void this.router.navigateByUrl('/wifi');

  }

  // =========================================
  // NAVIGATION - SETTINGS
  // =========================================

  protected openSettings(): void {

    void this.router.navigateByUrl('/settings');

  }

  // =========================================
  // NAVIGATION - MAINTENANCE
  // =========================================

  protected openMaintenance(): void {

    void this.router.navigateByUrl(
      '/maintenance?from=home'
    );

  }

  // =========================================
  // NAVIGATION - STATS
  // =========================================

  protected openStats(): void {

    void this.router.navigateByUrl('/stats');

  }
}
