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
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  protected readonly store = inject(StoreService);

  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly currentTime = signal(new Date());

  constructor() {
    const clock = setInterval(() => {
      this.currentTime.set(new Date());
    }, 1000);

    this.destroyRef.onDestroy(() => clearInterval(clock));
  }

  protected get dateText(): string {
    return this.currentTime().toLocaleDateString('en-IN', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  protected get timeText(): string {
    return this.currentTime().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  }

  protected get wifiLevel(): 'low' | 'medium' | 'good' | 'unknown' {
    const level = String(
      this.store.status()?.wifi?.level ?? ''
    ).toLowerCase();

    if (
      ['low', 'weak', 'poor', 'bad'].some(value =>
        level.includes(value)
      )
    ) {
      return 'low';
    }

    if (
      ['medium', 'fair', 'moderate'].some(value =>
        level.includes(value)
      )
    ) {
      return 'medium';
    }

    if (
      ['good', 'high', 'excellent', 'strong'].some(value =>
        level.includes(value)
      )
    ) {
      return 'good';
    }

    return 'unknown';
  }

  protected temperature(value: number | null | undefined): string {
    return value == null ? '--' : `${value.toFixed(1)}°C`;
  }

  protected get decoctionStrength(): string {
    const strength = this.store.machine()?.coffee_strength;

    return strength == null ? 'Not available' : `${strength}%`;
  }

  // WI-FI SCREEN
  protected openWifi(): void {
    void this.router.navigateByUrl('/wifi');
  }

  // SETTINGS SCREEN
  protected openSettings(): void {
    void this.router.navigateByUrl('/pin/settings');
  }

  // MAINTENANCE SCREEN
  protected openMaintenance(): void {
    void this.router.navigateByUrl('/pin/settings');
  }

  // STATS SCREEN
  protected openStats(): void {
    void this.router.navigateByUrl('/stats');
  }
}