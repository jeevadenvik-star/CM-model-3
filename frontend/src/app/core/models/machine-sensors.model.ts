export interface MachineTemps {
  gemini: number;       // Gemini / Decoction boiler (°C)
  hot_water: number;    // Hot water boiler (°C)
  warmer: number;       // Cup / plate warmer (°C)
  milk: number;         // Milk reservoir (°C)
}

export interface DrinkCounts {
  coffee: number;
  black_coffee: number;
  milk: number;
  hot_water: number;
}

export interface DrinkStatusMap {
  coffee: boolean | null;
  black_coffee: boolean | null;
  milk: boolean | null;
  hot_water: boolean | null;
}

export interface MachineError {
  code: number;
  text: string;
  since: number;
}

export type DecoctionState = 'unknown' | 'preparing' | 'brewed' | 'tank_empty';
export type TankState = 'idle' | 'filling' | 'filled' | 'stopped';

export interface MachineSnapshot {
  controller_connected: boolean;
  service_enabled: boolean;
  temps: MachineTemps | null;
  counts: DrinkCounts | null;
  ready: DrinkStatusMap;
  dispensing: {
    coffee: boolean;
    black_coffee: boolean;
    milk: boolean;
    hot_water: boolean;
  };
  errors: MachineError[];
  decoction: DecoctionState;
  tank: TankState;
  cleaning: boolean;
  coffee_strength: number | null;
  last_update: number | null;
}

export interface SystemStatus {
  controller_connected: boolean;
  internet: boolean;
  mqtt_connected: boolean;
  wifi: {
    connected?: boolean;
    ssid?: string;
    signal?: number;
    ip?: string;
    [key: string]: any;
  } | null;
  upi_enabled: boolean;
  service_enabled: boolean;
  env: string;
  version: string;
  device_id: string;
  uptime_s: number;
}

export type OrderState =
  | 'awaiting_flavour'
  | 'awaiting_payment'
  | 'ready_to_start'
  | 'dispensing'
  | 'done'
  | 'cancelled'
  | 'payment_timeout'
  | 'payment_failed'
  | 'dispense_failed'
  | 'expired';

export interface Order {
  id: string;
  drink: number;
  drink_name: string;
  mode: 'upi' | 'cash';
  state: OrderState;
  strength?: 'light' | 'medium' | 'strong' | null;
  price_rupees?: number | null;
  paid: boolean;
  qr_id?: string | null;
  created_at: number;
  updated_at: number;
  paid_at?: number | null;
  dispense_sent_at?: number | null;
  completed_at?: number | null;
  refund_needed: boolean;
  reason?: string | null;
  note?: string | null;
  needs_strength?: boolean;
  payment?: {
    close_by?: number;
    amount?: number;
    [key: string]: any;
  };
}

export interface MenuItem {
  id: number;
  key: 'coffee' | 'black_coffee' | 'milk' | 'hot_water';
  name: string;
  price_rupees: number | null;
  needs_strength: boolean;
  ready: boolean | null;
}

export interface MenuResponse {
  upi_enabled: boolean;
  service_enabled: boolean;
  items: MenuItem[];
}

export interface WebSocketSnapshotData {
  status: SystemStatus;
  machine: MachineSnapshot;
  order: Order | null;
  server_time: number;
}

export interface RawTelemetryPacket {
  id: string;
  timestamp: string;
  type: string;
  payload: any;
}
