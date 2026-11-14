
import { Injectable, computed, inject, signal } from '@angular/core';
import { ApiService } from './api.service';
import {
  ACTIVE_STATES,
  MachineState,
  Menu,
  Order,
  Snapshot,
  SystemStatus,
  WsEvent
} from './models';

@Injectable({ providedIn: 'root' })
export class StoreService {
  private readonly api = inject(ApiService);

  private socket: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  readonly wsConnected = signal(false);
  readonly started = signal(false);
  readonly status = signal<SystemStatus | null>(null);
  readonly machine = signal<MachineState | null>(null);
  readonly menu = signal<Menu | null>(null);
  readonly order = signal<Order | null>(null);
  readonly result = signal<Order | null>(null);
  readonly lastWifiResult = signal<{ ssid: string; ok: boolean } | null>(null);

  readonly controllerOnline = computed(
    () => this.machine()?.controller_connected ?? false
  );

  readonly inService = computed(
    () => this.machine()?.service_enabled ?? true
  );

  readonly errors = computed(
    () => this.machine()?.errors ?? []
  );

  /**
   * Connect to the backend WebSocket.
   * Backend endpoint: /ws
   */
  connect(): void {
    // Avoid creating duplicate connections.
    if (
      this.socket &&
      (this.socket.readyState === WebSocket.CONNECTING ||
        this.socket.readyState === WebSocket.OPEN)
    ) {
      return;
    }

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    const protocol =
      window.location.protocol === 'https:' ? 'wss:' : 'ws:';

    const socketUrl =
      `${protocol}//${window.location.host}/ws`;

    const ws = new WebSocket(socketUrl);
    this.socket = ws;

    ws.onopen = () => {
      this.wsConnected.set(true);
      console.log('Backend WebSocket connected');
    };

    ws.onmessage = (message: MessageEvent) => {
      try {
        const event = JSON.parse(message.data) as WsEvent;

        if (event.type !== 'pong') {
          this.onEvent(event);
        }
      } catch (error) {
        console.error('Invalid WebSocket message:', error);
      }
    };

    ws.onerror = (error) => {
      console.error('Backend WebSocket error:', error);
      this.wsConnected.set(false);
    };

    ws.onclose = () => {
      this.wsConnected.set(false);
      this.started.set(true);

      if (this.socket === ws) {
        this.socket = null;
      }

      // Automatically reconnect after 3 seconds.
      if (!this.reconnectTimer) {
        this.reconnectTimer = setTimeout(() => {
          this.reconnectTimer = null;
          this.connect();
        }, 3000);
      }
    };
  }

  dismissResult(): void {
    this.result.set(null);
  }

  private onEvent(event: WsEvent): void {
    switch (event.type) {
      case 'snapshot': {
        const snapshot = event.data as Snapshot;

        this.started.set(true);
        this.status.set(snapshot.status);
        this.machine.set(snapshot.machine);
        this.setOrder(snapshot.order);

        void this.refreshMenu();
        break;
      }

      case 'machine.status':
        this.machine.set(event.data as MachineState);
        void this.refreshMenu();
        break;

      case 'machine.counts':
        this.machine.update(machine =>
          machine
            ? {
              ...machine,
              counts: event.data.counts,
              temps: event.data.temps
            }
            : machine
        );
        break;

      case 'controller.changed':
        this.machine.update(machine =>
          machine
            ? {
              ...machine,
              controller_connected: event.data.connected
            }
            : machine
        );
        break;

      case 'connectivity.changed':
        this.status.update(status =>
          status
            ? {
              ...status,
              ...event.data
            }
            : status
        );
        break;

      case 'order.updated':
        this.setOrder(event.data.order as Order);
        break;

      case 'order.cleared':
        this.order.set(null);
        break;

      case 'order.completed':
        this.setOrder(event.data.order as Order);
        break;

      case 'service_mode.changed':
        this.machine.update(machine =>
          machine
            ? {
              ...machine,
              service_enabled: event.data.enabled
            }
            : machine
        );
        void this.refreshMenu();
        break;

      case 'settings.updated':
        if (event.data.section === 'payment') {
          void this.refreshMenu();
        }
        break;

      case 'wifi.result':
        this.lastWifiResult.set({
          ssid: event.data.ssid,
          ok: event.data.ok
        });
        break;
    }
  }

  private setOrder(order: Order | null): void {
    if (order && !ACTIVE_STATES.includes(order.state)) {
      this.result.set(order);
      this.order.set(null);
    } else {
      this.order.set(order);

      if (order) {
        this.result.set(null);
      }
    }
  }

  private async refreshMenu(): Promise<void> {
    try {
      this.menu.set(await this.api.menu());
    } catch {
      // Offline state is handled by the dashboard.
    }
  }
}
