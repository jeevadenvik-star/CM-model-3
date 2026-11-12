import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SensorService } from '../core/services/sensor.service';

@Component({
  selector: 'app-dev-controls',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="card-container">
      <div class="section-header" (click)="toggleCollapse()">
        <div class="header-left">
          <div class="icon-wrap">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>
            </svg>
          </div>
          <div>
            <h3>Hardware Sensor Simulation Panel</h3>
            <p class="subtitle">Inject test sensor events, trigger actuator states & verify live dashboard responses</p>
          </div>
        </div>

        <button class="toggle-btn">
          {{ isCollapsed() ? 'Expand Controls ▼' : 'Collapse ▲' }}
        </button>
      </div>

      @if (!isCollapsed()) {
        <div class="controls-content">
          <!-- Button 1: Drink Dispense Simulators -->
          <div class="control-group">
            <span class="group-title">1. Simulate Drink Selection (Hardware Pushbutton)</span>
            <div class="btns-row">
              <button class="sim-pill coffee" (click)="triggerDrink(1)">☕ Select Coffee</button>
              <button class="sim-pill black" (click)="triggerDrink(2)">🫖 Select Black Coffee</button>
              <button class="sim-pill milk" (click)="triggerDrink(3)">🥛 Select Milk</button>
              <button class="sim-pill water" (click)="triggerDrink(4)">💧 Select Hot Water</button>
            </div>
          </div>

          <!-- Button 2: Fault Injections -->
          <div class="control-group">
            <span class="group-title">2. Inject Machine Faults & Alarms [Protocol 4,x]</span>
            <div class="btns-row">
              <button class="sim-pill danger" (click)="triggerError(1)">⚠️ Err 1: Low Water</button>
              <button class="sim-pill danger" (click)="triggerError(2)">⚠️ Err 2: Boiler Sensor</button>
              <button class="sim-pill danger" (click)="triggerError(3)">⚠️ Err 3: Overheat Trip</button>
              <button class="sim-pill danger" (click)="triggerError(4)">⚠️ Err 4: Flow Blocked</button>
            </div>
          </div>

          <!-- Button 3: Process & State Toggles -->
          <div class="control-group">
            <span class="group-title">3. Process & Mode Triggers</span>
            <div class="btns-row">
              <button class="sim-pill purple" (click)="triggerDecoction()">
                🔄 Start Decoction Cycle
              </button>
              <button class="sim-pill" [class.danger]="serviceEnabled()" [class.success]="!serviceEnabled()" (click)="toggleService()">
                🔒 {{ serviceEnabled() ? 'Set Out of Service' : 'Resume Service' }}
              </button>
              <button class="sim-pill cyan" (click)="refreshRest()">
                🔁 Force REST Poll Sync
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .card-container {
      background: var(--bg-card);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-lg);
      padding: 24px;
      backdrop-filter: blur(10px);
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.25);
    }

    .section-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      cursor: pointer;
      user-select: none;
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .icon-wrap {
      width: 40px;
      height: 40px;
      border-radius: var(--radius-md);
      background: rgba(251, 191, 36, 0.12);
      color: #fbbf24;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 1px solid rgba(251, 191, 36, 0.2);
    }

    h3 {
      font-size: 1.15rem;
      font-weight: 700;
      color: var(--text-main);
    }

    .subtitle {
      font-size: 0.82rem;
      color: var(--text-muted);
    }

    .toggle-btn {
      font-size: 0.78rem;
      font-weight: 700;
      color: var(--text-muted);
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid var(--border-subtle);
      padding: 6px 14px;
      border-radius: var(--radius-pill);
      transition: all 0.2s ease;
    }

    .toggle-btn:hover {
      background: rgba(255, 255, 255, 0.1);
      color: var(--text-main);
    }

    .controls-content {
      margin-top: 20px;
      padding-top: 20px;
      border-top: 1px solid var(--border-subtle);
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .control-group {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .group-title {
      font-size: 0.78rem;
      font-weight: 700;
      color: var(--text-muted);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    .btns-row {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
    }

    .sim-pill {
      font-size: 0.8rem;
      font-weight: 600;
      padding: 8px 14px;
      border-radius: var(--radius-sm);
      background: rgba(255, 255, 255, 0.05);
      color: var(--text-main);
      border: 1px solid var(--border-subtle);
      transition: all 0.2s ease;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .sim-pill:hover {
      background: rgba(255, 255, 255, 0.12);
      transform: translateY(-1px);
    }

    .sim-pill.coffee {
      border-color: rgba(217, 119, 6, 0.3);
      color: #fcd34d;
    }
    .sim-pill.coffee:hover {
      background: rgba(217, 119, 6, 0.2);
    }

    .sim-pill.black {
      border-color: rgba(180, 83, 9, 0.3);
      color: #fbbf24;
    }

    .sim-pill.milk {
      border-color: rgba(56, 189, 248, 0.3);
      color: #7dd3fc;
    }

    .sim-pill.water {
      border-color: rgba(6, 182, 212, 0.3);
      color: #67e8f9;
    }

    .sim-pill.danger {
      border-color: rgba(239, 68, 68, 0.3);
      color: #fca5a5;
    }
    .sim-pill.danger:hover {
      background: rgba(239, 68, 68, 0.2);
    }

    .sim-pill.purple {
      border-color: rgba(168, 85, 247, 0.3);
      color: #d8b4fe;
    }

    .sim-pill.cyan {
      border-color: rgba(6, 182, 212, 0.3);
      color: #67e8f9;
    }

    .sim-pill.success {
      border-color: rgba(16, 185, 129, 0.3);
      color: #6ee7b7;
    }
  `]
})
export class DevControlsComponent {
  private sensorService = inject(SensorService);

  isCollapsed = signal<boolean>(false);
  serviceEnabled = this.sensorService.serviceEnabled;

  toggleCollapse() {
    this.isCollapsed.update((v) => !v);
  }

  triggerDrink(drinkId: number) {
    this.sensorService.devSimSelect(drinkId).subscribe({
      next: () => console.log(`Triggered drink simulation for ${drinkId}`),
      error: (err) => console.warn('Sim drink failed (check if CM_ENV=dev):', err)
    });
  }

  triggerError(code: number) {
    this.sensorService.devSimError(code).subscribe({
      next: () => console.log(`Triggered error code ${code}`),
      error: (err) => console.warn('Sim error failed:', err)
    });
  }

  triggerDecoction() {
    this.sensorService.devSimDecoction().subscribe({
      next: () => console.log('Triggered decoction start'),
      error: (err) => console.warn('Sim decoction failed:', err)
    });
  }

  toggleService() {
    const nextState = !this.serviceEnabled();
    this.sensorService.devSimService(nextState).subscribe({
      next: () => console.log(`Service mode toggled to ${nextState}`),
      error: (err) => console.warn('Sim service toggle failed:', err)
    });
  }

  refreshRest() {
    this.sensorService.refreshMachineStatus();
  }
}

