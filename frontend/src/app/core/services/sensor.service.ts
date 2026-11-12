
import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { tap } from 'rxjs/operators';
import { Subject } from 'rxjs';

import {
  DecoctionState,
  DrinkCounts,
  DrinkStatusMap,
  MachineError,
  MachineSnapshot,
  MachineTemps,
  MenuResponse,
  Order,
  RawTelemetryPacket,
  SystemStatus,
  TankState,
  WebSocketSnapshotData
} from '../models/machine-sensors.model';

// ==========================================
// WIFI TYPES
// ==========================================

export interface WifiNetwork {
  ssid: string;
  security: 'SECURED' | 'OPEN' | string;
  signal_dbm: number;
  level: 'good' | 'medium' | 'low' | 'disconnected' | string;
}

export interface WifiCurrent {
  ssid: string | null;
  signal_dbm: number | null;
  level: string;
}

export interface WifiScanResponse {
  networks: WifiNetwork[];
  current: WifiCurrent;
}

export interface WifiConnectAccepted {
  accepted: boolean;
  ssid: string;
}

export interface WifiResult {
  ssid: string;
  ok: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class SensorService {
  private http = inject(HttpClient);

  // ==========================================
  // CONNECTION SETTINGS
  // ==========================================

  readonly apiBaseUrl = signal<string>(this.getDefaultApiUrl());
  readonly wsUrl = signal<string>(this.getDefaultWsUrl());

  // ==========================================
  // CONNECTION STATES
  // ==========================================

  readonly wsConnected = signal<boolean>(false);
  readonly controllerConnected = signal<boolean>(false);
  readonly isReconnecting = signal<boolean>(false);
  readonly pingLatency = signal<number | null>(null);

  // ==========================================
  // MACHINE SENSOR SIGNALS
  // ==========================================

  readonly temps = signal<MachineTemps>({
    gemini: 0,
    hot_water: 0,
    warmer: 0,
    milk: 0
  });

  readonly counts = signal<DrinkCounts>({
    coffee: 0,
    black_coffee: 0,
    milk: 0,
    hot_water: 0
  });

  readonly ready = signal<DrinkStatusMap>({
    coffee: null,
    black_coffee: null,
    milk: null,
    hot_water: null
  });

  readonly dispensing = signal<{
    coffee: boolean;
    black_coffee: boolean;
    milk: boolean;
    hot_water: boolean;
  }>({
    coffee: false,
    black_coffee: false,
    milk: false,
    hot_water: false
  });

  readonly errors = signal<MachineError[]>([]);
  readonly decoction = signal<DecoctionState>('unknown');
  readonly tank = signal<TankState>('idle');
  readonly cleaning = signal<boolean>(false);
  readonly serviceEnabled = signal<boolean>(true);
  readonly coffeeStrength = signal<number | null>(null);
  readonly lastUpdate = signal<number | null>(null);
  readonly systemStatus = signal<SystemStatus | null>(null);

  // ==========================================
  // SETTINGS AUTH SIGNALS
  // ==========================================

  readonly settingsToken = signal<string | null>(null);
  readonly settingsTokenExpiry = signal<number>(0);

  readonly isSettingsAuthorized = computed(() => {
    return !!this.settingsToken() &&
      Date.now() < this.settingsTokenExpiry();
  });

  loginSettings(pin: string) {
    return this.http.post<{
      token: string;
      scope: string;
      expires_in_s: number;
    }>(
      `${this.apiBaseUrl()}/api/v1/auth/login`,
      { pin, scope: 'settings' }
    ).pipe(
      tap((res) => {
        this.settingsToken.set(res.token);
        this.settingsTokenExpiry.set(
          Date.now() + res.expires_in_s * 1000
        );
      })
    );
  }

  logoutSettings() {
    const token = this.settingsToken();

    if (token) {
      this.http.post(
        `${this.apiBaseUrl()}/api/v1/auth/logout`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      ).subscribe({
        error: () => { }
      });
    }

    this.settingsToken.set(null);
    this.settingsTokenExpiry.set(0);
  }

  // ==========================================
  // ORDER & MENU SIGNALS
  // ==========================================

  readonly currentOrder = signal<Order | null>(null);
  readonly menu = signal<MenuResponse | null>(null);

  readonly isOrderingActive = computed(() => {
    return !!this.currentOrder();
  });

  // ==========================================
  // WIFI SIGNALS
  // ==========================================

  readonly wifiCurrent = signal<WifiCurrent>({
    ssid: null,
    signal_dbm: null,
    level: 'disconnected'
  });

  readonly wifiNetworks = signal<WifiNetwork[]>([]);

  private readonly wifiResultSubject = new Subject<WifiResult>();

  readonly wifiResult$ = this.wifiResultSubject.asObservable();

  // ==========================================
  // LIVE TELEMETRY
  // ==========================================

  readonly telemetryPackets = signal<RawTelemetryPacket[]>([]);

  // ==========================================
  // COMPUTED METRICS
  // ==========================================

  readonly totalDrinksDispensed = computed(() => {
    const c = this.counts();

    return c.coffee +
      c.black_coffee +
      c.milk +
      c.hot_water;
  });

  readonly isDispensingAny = computed(() => {
    const d = this.dispensing();

    return d.coffee ||
      d.black_coffee ||
      d.milk ||
      d.hot_water;
  });

  readonly activeErrorCount = computed(() => {
    return this.errors().length;
  });

  // ==========================================
  // WEBSOCKET VARIABLES
  // ==========================================

  private ws: WebSocket | null = null;
  private reconnectTimer: any = null;
  private pingInterval: any = null;
  private lastPingSentAt = 0;
  private packetCounter = 0;

  constructor() {
    this.connectWebSocket();
    this.fetchMenu();
  }

  // ==========================================
  // DEFAULT API URL
  // ==========================================

  private getDefaultApiUrl(): string {
    if (typeof window !== 'undefined') {
      const isDevPort = window.location.port === '4200';

      return isDevPort
        ? 'http://127.0.0.1:8000'
        : window.location.origin;
    }

    return 'http://127.0.0.1:8000';
  }

  // ==========================================
  // DEFAULT WEBSOCKET URL
  // ==========================================

  private getDefaultWsUrl(): string {
    if (typeof window !== 'undefined') {
      const isDevPort = window.location.port === '4200';

      if (isDevPort) {
        return 'ws://127.0.0.1:8000/ws';
      }

      const protocol =
        window.location.protocol === 'https:' ? 'wss:' : 'ws:';

      return `${protocol}//${window.location.host}/ws`;
    }

    return 'ws://127.0.0.1:8000/ws';
  }

  // ==========================================
  // CHANGE SERVER URL
  // ==========================================

  setServerUrl(hostPort: string) {
    let clean = hostPort.trim()
      .replace(/^https?:\/\//, '')
      .replace(/^wss?:\/\//, '');

    clean = clean.replace(/\/$/, '');

    this.apiBaseUrl.set(`http://${clean}`);
    this.wsUrl.set(`ws://${clean}/ws`);

    this.reconnect();
    this.fetchMenu();
  }

  // ==========================================
  // WEBSOCKET RECONNECT
  // ==========================================

  reconnect() {
    this.disconnect();
    this.connectWebSocket();
  }

  private disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }

    if (this.ws) {
      this.ws.onclose = null;
      this.ws.onerror = null;
      this.ws.onmessage = null;

      this.ws.close();
      this.ws = null;
    }

    this.wsConnected.set(false);
  }

  private connectWebSocket() {
    try {
      this.ws = new WebSocket(this.wsUrl());

      this.ws.onopen = () => {
        this.wsConnected.set(true);
        this.isReconnecting.set(false);

        this.startPing();

        this.logPacket('SYS_CONNECTED', {
          url: this.wsUrl()
        });
      };

      this.ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          this.handleWebSocketMessage(msg);
        } catch (e) {
          console.error(
            'Failed to parse WebSocket message:',
            e
          );
        }
      };

      this.ws.onclose = () => {
        this.wsConnected.set(false);
        this.stopPing();
        this.scheduleReconnect();
      };

      this.ws.onerror = (err) => {
        console.warn('WebSocket error:', err);
        this.wsConnected.set(false);
      };

    } catch (e) {
      console.error('Error instantiating WebSocket:', e);
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer) {
      return;
    }

    this.isReconnecting.set(true);

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connectWebSocket();
    }, 3000);
  }

  private startPing() {
    this.stopPing();

    this.pingInterval = setInterval(() => {
      if (
        this.ws &&
        this.ws.readyState === WebSocket.OPEN
      ) {
        this.lastPingSentAt = performance.now();
        this.ws.send('ping');
      }
    }, 12000);
  }

  private stopPing() {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  // ==========================================
  // WEBSOCKET MESSAGE HANDLER
  // ==========================================

  private handleWebSocketMessage(
    msg: { type: string; data?: any; ts?: number }
  ) {
    this.logPacket(msg.type, msg.data);

    if (msg.type === 'pong') {
      if (this.lastPingSentAt > 0) {
        const latency = Math.round(
          performance.now() - this.lastPingSentAt
        );

        this.pingLatency.set(latency);
      }

      return;
    }

    // WIFI CONNECTION RESULT
    if (msg.type === 'wifi.result' && msg.data) {
      const result: WifiResult = {
        ssid: String(msg.data.ssid ?? ''),
        ok: msg.data.ok === true
      };

      this.wifiResultSubject.next(result);

      if (result.ok) {
        this.fetchWifiCurrent().subscribe({
          error: (err) => {
            console.warn(
              'Failed to refresh current Wi-Fi status:',
              err
            );
          }
        });
      }

      return;
    }

    if (msg.type === 'snapshot' && msg.data) {
      const snap = msg.data as WebSocketSnapshotData;

      if (snap.status) {
        this.systemStatus.set(snap.status);

        this.controllerConnected.set(
          snap.status.controller_connected
        );
      }

      if (snap.machine) {
        this.applyMachineSnapshot(snap.machine);
      }

      if (snap.order !== undefined) {
        this.currentOrder.set(snap.order);
      }

      return;
    }

    if (msg.type === 'order.updated' && msg.data) {
      this.currentOrder.set(msg.data as Order);
      return;
    }

    if (msg.type === 'order.cleared') {
      this.currentOrder.set(null);
      return;
    }

    if (msg.type === 'order.completed' && msg.data) {
      this.currentOrder.set(msg.data as Order);
      return;
    }

    if (msg.type === 'payment.qr_ready' && msg.data) {
      this.currentOrder.update((curr) => {
        if (!curr) return curr;

        return {
          ...curr,
          qr_id: msg.data.qr_id,
          payment: {
            ...curr.payment,
            ...msg.data
          }
        };
      });

      return;
    }

    if (msg.type === 'payment.result' && msg.data) {
      this.currentOrder.update((curr) => {
        if (!curr) return curr;

        return {
          ...curr,
          paid: !!msg.data.paid
        };
      });

      return;
    }

    if (msg.type === 'machine.status' && msg.data) {
      this.applyMachineSnapshot(
        msg.data as MachineSnapshot
      );

      return;
    }

    if (msg.type === 'machine.counts' && msg.data) {
      if (msg.data.counts) {
        this.counts.set(msg.data.counts);
      }

      if (msg.data.temps) {
        this.temps.set(msg.data.temps);
      }

      this.lastUpdate.set(Date.now() / 1000);
      return;
    }

    if (msg.type === 'controller.changed' && msg.data) {
      this.controllerConnected.set(
        !!msg.data.connected
      );

      return;
    }

    if (msg.type === 'service_mode.changed' && msg.data) {
      this.serviceEnabled.set(
        !!msg.data.enabled
      );

      return;
    }

    if (msg.type === 'error.raised' && msg.data) {
      const err = msg.data as MachineError;

      this.errors.update((current) => {
        const filtered = current.filter(
          (e) => e.code !== err.code
        );

        return [...filtered, err];
      });

      return;
    }

    if (msg.type === 'error.cleared' && msg.data) {
      const code = msg.data.code;

      this.errors.update((current) =>
        current.filter((e) => e.code !== code)
      );

      return;
    }

    if (msg.type === 'dispense.progress' && msg.data) {
      const drinkKey = this.getDrinkKeyById(
        msg.data.drink
      );

      if (drinkKey) {
        this.dispensing.update((d) => ({
          ...d,
          [drinkKey]:
            msg.data.phase === 'dispensing' ||
            msg.data.active === true
        }));
      }

      this.currentOrder.update((curr) => {
        if (!curr) return curr;

        return {
          ...curr,
          dispense_started: true
        };
      });
    }
  }

  // ==========================================
  // WIFI: GET CURRENT CONNECTION
  // ==========================================

  fetchWifiCurrent() {
    return this.http.get<WifiCurrent>(
      `${this.apiBaseUrl()}/api/v1/wifi/current`
    ).pipe(
      tap((current) => {
        this.wifiCurrent.set(current);
      })
    );
  }

  // ==========================================
  // WIFI: SCAN NETWORKS
  // ==========================================

  scanWifiNetworks() {
    return this.http.get<WifiScanResponse>(
      `${this.apiBaseUrl()}/api/v1/wifi/networks`
    ).pipe(
      tap((response) => {
        this.wifiNetworks.set(response.networks || []);
        this.wifiCurrent.set(response.current);
      })
    );
  }

  // ==========================================
  // WIFI: CONNECT TO NETWORK
  // ==========================================

  connectWifi(ssid: string, password: string | null) {
    return this.http.post<WifiConnectAccepted>(
      `${this.apiBaseUrl()}/api/v1/wifi/connect`,
      {
        ssid,
        password
      }
    );
  }

  // ==========================================
  // DRINK KEY MAPPING
  // ==========================================

  private getDrinkKeyById(
    id: number
  ): 'coffee' | 'black_coffee' | 'milk' | 'hot_water' | null {
    switch (id) {
      case 1: return 'coffee';
      case 2: return 'black_coffee';
      case 3: return 'milk';
      case 4: return 'hot_water';
      default: return null;
    }
  }

  // ==========================================
  // APPLY MACHINE SNAPSHOT
  // ==========================================

  private applyMachineSnapshot(snap: MachineSnapshot) {
    this.controllerConnected.set(
      snap.controller_connected
    );

    this.serviceEnabled.set(
      snap.service_enabled
    );

    if (snap.temps) {
      this.temps.set(snap.temps);
    }

    if (snap.counts) {
      this.counts.set(snap.counts);
    }

    if (snap.ready) {
      this.ready.set(snap.ready);
    }

    if (snap.dispensing) {
      this.dispensing.set(snap.dispensing);
    }

    if (snap.errors) {
      this.errors.set(snap.errors);
    }

    if (snap.decoction) {
      this.decoction.set(snap.decoction);
    }

    if (snap.tank) {
      this.tank.set(snap.tank);
    }

    this.cleaning.set(snap.cleaning);

    if (snap.coffee_strength !== undefined) {
      this.coffeeStrength.set(
        snap.coffee_strength
      );
    }

    if (snap.last_update) {
      this.lastUpdate.set(snap.last_update);
    }
  }

  // ==========================================
  // TELEMETRY LOG
  // ==========================================

  private logPacket(type: string, payload: any) {
    this.packetCounter++;

    const now = new Date();

    const timeStr =
      now.toLocaleTimeString() +
      '.' +
      String(now.getMilliseconds()).padStart(3, '0');

    const packet: RawTelemetryPacket = {
      id: `pkt-${this.packetCounter}`,
      timestamp: timeStr,
      type,
      payload
    };

    this.telemetryPackets.update((packets) => [
      packet,
      ...packets.slice(0, 49)
    ]);
  }

  // ==========================================
  // MENU & ORDER API METHODS
  // ==========================================

  fetchMenu() {
    this.http.get<MenuResponse>(
      `${this.apiBaseUrl()}/api/v1/menu`
    ).subscribe({
      next: (m) => this.menu.set(m),
      error: (err) =>
        console.warn('Failed to load menu from backend:', err)
    });
  }

  fetchCurrentOrder() {
    this.http.get<{ order: Order | null }>(
      `${this.apiBaseUrl()}/api/v1/orders/current`
    ).subscribe({
      next: (res) => this.currentOrder.set(res.order),
      error: (err) =>
        console.warn('Failed to fetch current order:', err)
    });
  }

  selectDrink(drinkId: number) {
    return this.http.post(
      `${this.apiBaseUrl()}/api/v1/dev/sim/select`,
      { drink: drinkId }
    );
  }

  setOrderStrength(
    strength: 'light' | 'medium' | 'strong'
  ) {
    return this.http.put<{ order: Order }>(
      `${this.apiBaseUrl()}/api/v1/orders/current/strength`,
      { strength }
    );
  }

  startDispense() {
    return this.http.post<{ order: Order }>(
      `${this.apiBaseUrl()}/api/v1/orders/current/start`,
      {}
    );
  }

  cancelOrder() {
    return this.http.post<{ order: Order }>(
      `${this.apiBaseUrl()}/api/v1/orders/current/cancel`,
      {}
    );
  }

  getQrImageUrl(): string {
    return `${this.apiBaseUrl()}/api/v1/orders/current/payment/qr?ts=${Date.now()}`;
  }

  payMockQr(qrId: string) {
    return this.http.post<{ paid: boolean }>(
      `${this.apiBaseUrl()}/api/v1/dev/payments/${qrId}/pay`,
      {}
    );
  }

  // ==========================================
  // MACHINE MAINTENANCE & DIAGNOSTICS
  // ==========================================

  refreshMachineStatus() {
    this.http.get<MachineSnapshot>(
      `${this.apiBaseUrl()}/api/v1/machine/status`
    ).subscribe({
      next: (snap) =>
        this.applyMachineSnapshot(snap),
      error: (err) =>
        console.error(
          'Failed to fetch machine status via REST:',
          err
        )
    });
  }

  acknowledgeError(code: number) {
    return this.http.post<{ errors: MachineError[] }>(
      `${this.apiBaseUrl()}/api/v1/machine/errors/${code}/ack`,
      {}
    );
  }

  resetCounts() {
    return this.http.post<{ counts: DrinkCounts }>(
      `${this.apiBaseUrl()}/api/v1/machine/counts/reset`,
      {}
    );
  }

  // ==========================================
  // DEVELOPER SIMULATOR
  // ==========================================

  devSimSelect(drinkId: number) {
    return this.selectDrink(drinkId);
  }

  devSimError(code: number) {
    return this.http.post(
      `${this.apiBaseUrl()}/api/v1/dev/sim/error`,
      { code }
    );
  }

  devSimService(enabled: boolean) {
    return this.http.post(
      `${this.apiBaseUrl()}/api/v1/dev/sim/service`,
      { enabled }
    );
  }

  devSimDecoction() {
    return this.http.post(
      `${this.apiBaseUrl()}/api/v1/dev/sim/decoction`,
      {}
    );
  }
}
