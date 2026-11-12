
import {
  Component,
  computed,
  inject,
  signal,
  OnInit,
  OnDestroy
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';

import {
  SensorService,
  WifiNetwork,
  WifiCurrent,
  WifiResult
} from './core/services/sensor.service';

import { TemperatureGaugesComponent } from './components/temperature-gauges.component';
import { DrinkCountersComponent } from './components/drink-counters.component';
import { ProcessStatusComponent } from './components/process-status.component';
import { ErrorAlertsComponent } from './components/error-alerts.component';
import { TelemetryLogComponent } from './components/telemetry-log.component';
import { OrderKioskComponent } from './components/order-kiosk.component';
import { PinPadComponent } from './components/pin-pad.component';
import { SettingsPanelComponent } from './components/settings-panel.component';

type DashboardTab = 'order' | 'readings' | 'settings' | 'wifi';
type KeyboardMode = 'letters' | 'symbols';

@Component({
  selector: 'app-root',
  standalone: true,

  imports: [
    CommonModule,
    FormsModule,
    OrderKioskComponent,
    TemperatureGaugesComponent,
    DrinkCountersComponent,
    ProcessStatusComponent,
    ErrorAlertsComponent,
    TelemetryLogComponent,
    PinPadComponent,
    SettingsPanelComponent
  ],

  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit, OnDestroy {

  sensorService = inject(SensorService);

  // ==========================================
  // CURRENT DATE AND TIME
  // ==========================================

  currentDateTime = signal<Date>(new Date());

  private clockInterval?: ReturnType<typeof setInterval>;

  private wifiResultSubscription?: Subscription;

  ngOnInit(): void {
    this.clockInterval = setInterval(() => {
      this.currentDateTime.set(new Date());
    }, 1000);

    // Listen for actual Wi-Fi connection results.
    this.wifiResultSubscription =
      this.sensorService.wifiResult$.subscribe(
        (result) => this.handleWifiResult(result)
      );

    // Get current Wi-Fi status.
    this.loadCurrentWifi();
  }

  ngOnDestroy(): void {
    if (this.clockInterval) {
      clearInterval(this.clockInterval);
    }

    this.wifiResultSubscription?.unsubscribe();
  }

  // ==========================================
  // LAST TELEMETRY / LOG UPDATE
  // ==========================================

  lastLogUpdatedAt = computed(() => {
    const timestamp = this.lastUpdate();

    if (!timestamp) {
      return null;
    }

    return new Date(timestamp * 1000);
  });

  // ==========================================
  // ACTIVE NAVIGATION TAB
  // ==========================================

  activeTab = signal<DashboardTab>('order');

  private previousTab = signal<DashboardTab>('order');

  wifiPanelOpen = computed(() => {
    return this.activeTab() === 'wifi';
  });

  // ==========================================
  // FULLSCREEN TOUCH MODE
  // ==========================================

  isFullscreen = signal<boolean>(false);

  // ==========================================
  // AUTH STATE
  // ==========================================

  isSettingsAuthorized =
    this.sensorService.isSettingsAuthorized;

  // ==========================================
  // SENSOR SERVICE SIGNALS
  // ==========================================

  wsConnected = this.sensorService.wsConnected;
  controllerConnected = this.sensorService.controllerConnected;
  isReconnecting = this.sensorService.isReconnecting;
  pingLatency = this.sensorService.pingLatency;
  systemStatus = this.sensorService.systemStatus;
  lastUpdate = this.sensorService.lastUpdate;
  serviceEnabled = this.sensorService.serviceEnabled;
  activeErrorCount = this.sensorService.activeErrorCount;
  totalDispensed = this.sensorService.totalDrinksDispensed;
  temps = this.sensorService.temps;
  currentOrder = this.sensorService.currentOrder;

  // ==========================================
  // WIFI STATE
  // ==========================================

  wifiConnected = signal<boolean>(false);

  wifiLoading = signal<boolean>(false);

  wifiConnecting = signal<boolean>(false);

  wifiNetworks = signal<WifiNetwork[]>([]);

  selectedWifiNetwork = signal<WifiNetwork | null>(null);

  wifiPassword = '';

  wifiMessage = signal<string>('');

  wifiError = signal<boolean>(false);

  // ==========================================
  // TOUCHSCREEN KEYBOARD STATE
  // ==========================================

  wifiKeyboardOpen = signal<boolean>(false);

  wifiKeyboardMode = signal<KeyboardMode>('letters');

  wifiShift = signal<boolean>(false);

  wifiPasswordVisible = signal<boolean>(false);

  // ==========================================
  // LOAD CURRENT WIFI STATUS
  // ==========================================

  loadCurrentWifi(): void {
    this.sensorService.fetchWifiCurrent().subscribe({
      next: (current) => {
        this.updateWifiStatus(current);
      },

      error: (err) => {
        console.error(
          'Failed to get current Wi-Fi status:',
          err
        );
      }
    });
  }

  private updateWifiStatus(current: WifiCurrent): void {
    this.wifiConnected.set(!!current.ssid);
  }

  // ==========================================
  // WIFI NAVIGATION
  // ==========================================

  toggleWifiPanel(): void {
    if (this.activeTab() === 'wifi') {
      this.goBackFromWifi();
      return;
    }

    this.previousTab.set(this.activeTab());
    this.activeTab.set('wifi');

    this.wifiMessage.set('');
    this.wifiError.set(false);
    this.wifiKeyboardOpen.set(false);

    this.loadCurrentWifi();
  }

  goBackFromWifi(): void {
    this.cancelWifiSelection();

    this.wifiMessage.set('');
    this.wifiError.set(false);

    const previous = this.previousTab();

    this.activeTab.set(
      previous === 'wifi' ? 'order' : previous
    );
  }

  // ==========================================
  // WIFI NETWORK SCANNING
  // ==========================================

  scanWifiNetworks(): void {
    if (this.wifiLoading()) {
      return;
    }

    this.wifiLoading.set(true);
    this.wifiError.set(false);
    this.wifiMessage.set('Scanning for available networks...');

    this.sensorService.scanWifiNetworks().subscribe({
      next: (response) => {
        this.wifiNetworks.set(response.networks || []);

        this.updateWifiStatus(response.current);

        this.wifiLoading.set(false);

        if (response.networks.length === 0) {
          this.wifiMessage.set(
            'No Wi-Fi networks found. Please try scanning again.'
          );
        } else {
          this.wifiMessage.set(
            `${response.networks.length} Wi-Fi network(s) found.`
          );
        }
      },

      error: (err) => {
        console.error('Wi-Fi scan failed:', err);

        this.wifiLoading.set(false);
        this.wifiError.set(true);

        this.wifiMessage.set(
          err?.error?.error?.message ||
          'Unable to scan Wi-Fi networks. Check the backend connection.'
        );
      }
    });
  }

  // ==========================================
  // SELECT WIFI NETWORK
  // ==========================================

  selectWifiNetwork(network: WifiNetwork): void {
    if (this.wifiConnecting()) {
      return;
    }

    this.selectedWifiNetwork.set(network);

    this.wifiPassword = '';

    this.wifiKeyboardMode.set('letters');
    this.wifiShift.set(false);
    this.wifiPasswordVisible.set(false);

    // OPEN networks do not require a password.
    this.wifiKeyboardOpen.set(
      network.security !== 'OPEN'
    );

    this.wifiMessage.set('');
    this.wifiError.set(false);
  }

  // ==========================================
  // CANCEL WIFI SELECTION
  // ==========================================

  cancelWifiSelection(): void {
    this.selectedWifiNetwork.set(null);
    this.wifiPassword = '';

    // Do not pretend a backend connection was cancelled.
    // The connection result will arrive through WebSocket.

    this.wifiKeyboardOpen.set(false);

    this.wifiKeyboardMode.set('letters');
    this.wifiShift.set(false);
    this.wifiPasswordVisible.set(false);
  }

  // ==========================================
  // SHOW / HIDE TOUCHSCREEN KEYBOARD
  // ==========================================

  showWifiKeyboard(): void {
    this.wifiKeyboardOpen.set(true);
  }

  hideWifiKeyboard(): void {
    this.wifiKeyboardOpen.set(false);
  }

  // ==========================================
  // SWITCH LETTER / SYMBOL KEYBOARD
  // ==========================================

  toggleWifiKeyboardMode(): void {
    this.wifiKeyboardMode.update(mode =>
      mode === 'letters' ? 'symbols' : 'letters'
    );
  }

  // ==========================================
  // UPPERCASE / LOWERCASE
  // ==========================================

  toggleWifiShift(): void {
    this.wifiShift.update(value => !value);
  }

  // ==========================================
  // ADD CHARACTER TO PASSWORD
  // ==========================================

  appendWifiPassword(key: string): void {
    let character = key;

    if (
      this.wifiKeyboardMode() === 'letters' &&
      this.wifiShift() &&
      /^[a-z]$/i.test(key)
    ) {
      character = key.toUpperCase();
    }

    this.wifiPassword += character;

    if (this.wifiShift()) {
      this.wifiShift.set(false);
    }
  }

  // ==========================================
  // DELETE LAST CHARACTER
  // ==========================================

  backspaceWifiPassword(): void {
    this.wifiPassword =
      this.wifiPassword.slice(0, -1);
  }

  // ==========================================
  // CLEAR PASSWORD
  // ==========================================

  clearWifiPassword(): void {
    this.wifiPassword = '';
  }

  // ==========================================
  // SHOW / HIDE PASSWORD
  // ==========================================

  toggleWifiPasswordVisibility(): void {
    this.wifiPasswordVisible.update(
      value => !value
    );
  }

  // ==========================================
  // CONNECT TO WIFI
  // ==========================================

  connectToWifi(): void {
    const network = this.selectedWifiNetwork();

    if (!network) {
      this.wifiError.set(true);
      this.wifiMessage.set(
        'Please select a Wi-Fi network.'
      );
      return;
    }

    if (this.wifiConnecting()) {
      return;
    }

    const isOpenNetwork =
      network.security === 'OPEN';

    const password = isOpenNetwork
      ? null
      : this.wifiPassword;

    // WPA password validation matches the backend.
    if (!isOpenNetwork) {
      if (!password) {
        this.wifiError.set(true);
        this.wifiMessage.set(
          'Please enter the Wi-Fi password.'
        );
        this.wifiKeyboardOpen.set(true);
        return;
      }

      if (password.length < 8 || password.length > 63) {
        this.wifiError.set(true);
        this.wifiMessage.set(
          'Wi-Fi password must be 8-63 characters.'
        );
        this.wifiKeyboardOpen.set(true);
        return;
      }
    }

    this.wifiConnecting.set(true);
    this.wifiError.set(false);
    this.wifiKeyboardOpen.set(false);

    this.wifiMessage.set(
      `Connecting to ${network.ssid}...`
    );

    this.sensorService.connectWifi(
      network.ssid,
      password
    ).subscribe({
      next: (response) => {
        if (response.accepted) {
          this.wifiMessage.set(
            `Connection request accepted for ${response.ssid}. Waiting for result...`
          );
        }
      },

      error: (err) => {
        console.error('Wi-Fi connection request failed:', err);

        this.wifiConnecting.set(false);
        this.wifiError.set(true);

        this.wifiMessage.set(
          err?.error?.error?.message ||
          'Could not start the Wi-Fi connection. Please try again.'
        );
      }
    });
  }

  // ==========================================
  // HANDLE WIFI WEBSOCKET RESULT
  // ==========================================

  private handleWifiResult(result: WifiResult): void {
    this.wifiConnecting.set(false);

    if (result.ok) {
      this.wifiConnected.set(true);
      this.wifiError.set(false);

      this.wifiMessage.set(
        `Successfully connected to ${result.ssid}.`
      );

      this.wifiPassword = '';
      this.wifiKeyboardOpen.set(false);
      this.selectedWifiNetwork.set(null);

      this.loadCurrentWifi();

    } else {
      this.wifiError.set(true);

      this.wifiMessage.set(
        `Could not connect to ${result.ssid}. Check the password or network availability.`
      );
    }
  }

  // ==========================================
  // COMPUTED METRICS
  // ==========================================

  maxBoilerTemp = computed(() => {
    const t = this.temps();

    return Math.max(
      t.gemini,
      t.hot_water,
      t.warmer,
      t.milk
    );
  });

  // ==========================================
  // LAST PACKET TIME AGO
  // ==========================================

  lastPacketTimeAgo = computed(() => {
    const ts = this.lastUpdate();

    if (!ts) {
      return 'Waiting for packet';
    }

    const diff = Math.floor(
      Date.now() / 1000 - ts
    );

    if (diff <= 1) {
      return 'Just now';
    }

    if (diff < 60) {
      return `${diff}s ago`;
    }

    return `${Math.floor(diff / 60)}m ago`;
  });

  // ==========================================
  // NAVIGATION
  // ==========================================

  setTab(tab: DashboardTab): void {
    if (tab !== 'wifi') {
      this.activeTab.set(tab);
      return;
    }

    this.toggleWifiPanel();
  }

  // ==========================================
  // FULLSCREEN TOGGLE
  // ==========================================

  toggleFullscreen(): void {
    if (typeof document === 'undefined') {
      return;
    }

    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen()
        .then(() => {
          this.isFullscreen.set(true);
        })
        .catch((err) => {
          console.warn(
            'Fullscreen request failed:',
            err
          );
        });

    } else {
      document.exitFullscreen()
        .then(() => {
          this.isFullscreen.set(false);
        })
        .catch((err) => {
          console.warn(
            'Exit fullscreen failed:',
            err
          );
        });
    }
  }

  // ==========================================
  // WEBSOCKET RECONNECT
  // ==========================================

  onForceReconnect(): void {
    this.sensorService.reconnect();
  }
}
