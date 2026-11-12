# Coffee Machine Telemetry & Sensor Dashboard (Angular)

A real-time industrial telemetry frontend built with **Angular (Standalone Components, Signals & RxJS)**. It monitors and visualizes every sensor output received by the FastAPI backend and ZeroMQ controller.

---

## Sensor Outputs Displayed

1. **Thermal & Boiler Sensors (4 Channels)**:
   - **Gemini Decoction Boiler (°C)** &mdash; primary espresso/decoction boiler with safety ceiling check (85°C limit).
   - **Hot Water Boiler (°C)** &mdash; Tea brewing water (80°C limit).
   - **Cup / Plate Warmer (°C)** &mdash; heated bed plate temperature (95°C limit).
   - **Fresh Milk Reservoir (°C)** &mdash; refrigerated/steamed milk reservoir (90°C limit).
   - Dynamic SVG ring gauges, percentage utilization, and status tags (`Optimal`, `Heating Up`, `Limit Alert`).

2. **Drink Dispense Flow & Readiness Telemetry (4 Channels)**:
   - **Filter Coffee**, **Black Coffee**, **Milk**, **Hot Water**.
   - Lifetime dispense counter per channel with percentage share breakdown.
   - Actuator Readiness sensors (`Ready` vs `Heating / Not Ready`).
   - Active Dispense status with pulsating animated badge (`DISPENSING IN PROGRESS...`).
   - "Reset Counts" hardware command with confirmation.

3. **Hydraulic, Tank & Extraction Process Sensors**:
   - **Decoction Extraction Unit**: Percolating / 7-minute extraction cycle (`preparing`), Brewed & ready (`brewed`), Powder refill required (`tank_empty`).
   - **Fresh Water Reservoir**: Hydraulic float switches, water level graphic (`filled`, `filling`, `stopped`, `idle`).
   - **Hygiene & Flush Cycle**: Line sanitization solenoids (`cleaning: true/false`).
   - **Coffee Strength Setpoint**: Extraction ratio percentage.
   - **Master Service Relay**: Operational status (`Service Online` vs `Out of Service`).

4. **Microcontroller Faults & Alarms**:
   - Active error codes (`[4, code]`), diagnostic error description, occurrence timestamp.
   - One-click **"Clear Error"** button sending `POST /api/v1/machine/errors/{code}/ack`.
   - "All Systems Nominal" status banner when no faults exist.

5. **Live Raw Sensor Stream**:
   - Terminal-style packet inspector capturing all inbound WebSocket / ZeroMQ payloads (`machine.counts`, `machine.status`, `error.raised`, `controller.changed`, etc.) with pause, filter, and clear actions.

6. **Interactive Hardware Simulation Panel**:
   - Built-in buttons to simulate drink button presses, inject fault codes, trigger decoction, or toggle service mode during development.

---

## How to Run

### Development Mode (with Live Reload)
1. In terminal 1, start the FastAPI backend:
   ```bash
   # From CM_backend root
   uvicorn app.main:create_app --factory --reload --port 8000
   ```
2. In terminal 2, start the Angular development server:
   ```bash
   cd frontend
   npm run start
   ```
3. Open your browser at **`http://localhost:4200`**. The dashboard automatically connects to `ws://127.0.0.1:8000/ws` and `http://127.0.0.1:8000`.

### Production Build (Served Directly by FastAPI)
1. Build the Angular app:
   ```bash
   cd frontend
   npm run build
   ```
   The built artifacts are output to `frontend/dist/frontend/browser`.

2. Point `CM_FRONTEND_DIST` to the build in your `.env`:
   ```bash
   CM_FRONTEND_DIST=./frontend/dist/frontend/browser
   ```
3. When you run `uvicorn app.main:create_app --factory`, FastAPI serves the complete dashboard at **`http://127.0.0.1:8000/`** with zero external web server or nginx required!
