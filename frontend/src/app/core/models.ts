export type DrinkKey = 'coffee' | 'black_coffee' | 'milk' | 'hot_water';
export type Strength = 'light' | 'medium' | 'strong';

export type OrderState =
  | 'AWAITING_FLAVOUR' | 'AWAITING_PAYMENT' | 'READY_TO_START' | 'DISPENSING' | 'DONE'
  | 'CANCELLED' | 'PAYMENT_TIMEOUT' | 'PAYMENT_FAILED' | 'DISPENSE_FAILED' | 'EXPIRED';

export const ACTIVE_STATES: readonly OrderState[] =
  ['AWAITING_FLAVOUR', 'AWAITING_PAYMENT', 'READY_TO_START', 'DISPENSING'];

export interface Order {
  id: string;
  drink: number;
  drink_name: string;
  mode: 'upi' | 'cash';
  state: OrderState;
  strength: Strength | null;
  price_rupees: number | null;
  paid: boolean;
  qr_id: string | null;
  refund_needed: boolean;
  reason: string | null;
  note: string | null;
  needs_strength?: boolean;
  payment?: Record<string, unknown>;
}

export interface MenuItem {
  id: number; key: DrinkKey; name: string; price_rupees: number | null;
  needs_strength: boolean; ready: boolean | null;
}
export interface Menu { upi_enabled: boolean; service_enabled: boolean; items: MenuItem[]; }

export interface MachineError { code: number; text: string; since: number; }
export interface MachineState {
  controller_connected: boolean;
  service_enabled: boolean;
  temps: Record<'gemini' | 'hot_water' | 'warmer' | 'milk', number | null>;
  counts: Record<string, number | null>;
  ready: Record<DrinkKey, boolean>;
  dispensing: Record<string, boolean>;
  errors: MachineError[];
  decoction: 'unknown' | 'preparing' | 'brewed' | 'tank_empty';
  tank: 'idle' | 'filling' | 'filled' | 'stopped';
  cleaning: boolean;
  coffee_strength: number | null;
  last_update: number | null;
}
export interface SystemStatus {
  controller_connected: boolean; internet: boolean; mqtt_connected: boolean;
  wifi: { level?: string; ssid?: string | null } | null;
  upi_enabled: boolean; service_enabled: boolean; env: string; version: string;
  device_id: string; uptime_s: number;
}
export interface Snapshot { status: SystemStatus; machine: MachineState; order: Order | null; server_time: number; }
export interface WsEvent { type: string; data: any; ts: number; }

export type Scope = 'settings' | 'payment' | 'override';
export interface ApiErrorBody { error?: { code: string; message: string; details?: unknown }; detail?: unknown; }
