"""Wi-Fi scan / connect / signal.

SECURITY: nothing here ever touches a shell. All commands are argv lists, and SSIDs/keys
are passed to wpa_cli as hex, so a network called  '; rm -rf ~ #  is just a weird name.
(The old connect_open_wifi() built an `echo ... | sudo tee` string with shell=True.)

Backends:  wpa_cli (your current wpa_supplicant setup) | nmcli (NetworkManager) | mock
"""
from __future__ import annotations

import asyncio
import hashlib
import logging
import re
from typing import Any, Dict, List, Optional, Tuple

from ..config import Settings

log = logging.getLogger("wifi")


# ---------------------------------------------------------------- helpers
def level_from_dbm(dbm: Optional[int]) -> str:
    """Same thresholds as the old get_wifi_strength()."""
    if dbm is None:
        return "disconnected"
    if dbm >= -50:
        return "good"
    if dbm >= -70:
        return "medium"
    return "low"


def ssid_hex(ssid: str) -> str:
    return ssid.encode("utf-8").hex()


def psk_hex(ssid: str, passphrase: str) -> str:
    """WPA2 PSK = PBKDF2-HMAC-SHA1(passphrase, ssid, 4096, 32). Equivalent to wpa_passphrase,
    so we pass a 64-char hex string and the raw passphrase never reaches a command line."""
    return hashlib.pbkdf2_hmac("sha1", passphrase.encode("utf-8"), ssid.encode("utf-8"), 4096, 32).hex()


def decode_wpa_ssid(text: str) -> str:
    """wpa_cli prints non-ASCII bytes as \\xNN."""
    out = bytearray()
    i = 0
    while i < len(text):
        m = re.match(r"\\x([0-9a-fA-F]{2})", text[i:])
        if m:
            out.append(int(m.group(1), 16))
            i += 4
        else:
            out.extend(text[i].encode("utf-8"))
            i += 1
    return out.decode("utf-8", errors="replace")


def validate_credentials(ssid: str, password: Optional[str]) -> None:
    if not ssid or len(ssid.encode("utf-8")) > 32:
        raise ValueError("SSID must be 1-32 bytes")
    if password:
        if not (8 <= len(password) <= 63):
            raise ValueError("WPA password must be 8-63 characters")


async def run(argv: List[str], timeout: float = 15.0, sudo: bool = False) -> Tuple[int, str]:
    if sudo:
        argv = ["sudo", "-n"] + argv
    try:
        proc = await asyncio.create_subprocess_exec(
            *argv, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT)
        out, _ = await asyncio.wait_for(proc.communicate(), timeout)
        return proc.returncode or 0, out.decode("utf-8", errors="replace")
    except asyncio.TimeoutError:
        try:
            proc.kill()
        except Exception:
            pass
        return 124, "timeout"
    except FileNotFoundError:
        return 127, f"{argv[0]} not found"


# ---------------------------------------------------------------- backends
class WifiBackend:
    async def current(self) -> Dict[str, Any]: ...
    async def scan(self) -> List[Dict[str, Any]]: ...
    async def connect(self, ssid: str, password: Optional[str]) -> bool: ...


class MockBackend(WifiBackend):
    def __init__(self) -> None:
        self.ssid: Optional[str] = "MockNet"
        self.connect_calls: List[Tuple[str, Optional[str]]] = []

    async def current(self) -> Dict[str, Any]:
        dbm = -48 if self.ssid else None
        return {"ssid": self.ssid, "signal_dbm": dbm, "level": level_from_dbm(dbm)}

    async def scan(self) -> List[Dict[str, Any]]:
        await asyncio.sleep(0.1)
        return [{"ssid": "MockNet", "security": "SECURED", "signal_dbm": -48, "level": "good"},
                {"ssid": "CafeGuest", "security": "OPEN", "signal_dbm": -66, "level": "medium"},
                {"ssid": "Far Away", "security": "SECURED", "signal_dbm": -82, "level": "low"}]

    async def connect(self, ssid: str, password: Optional[str]) -> bool:
        await asyncio.sleep(0.1)
        self.connect_calls.append((ssid, password))
        if ssid == "Far Away":
            return False
        self.ssid = ssid
        return True


class WpaCliBackend(WifiBackend):
    def __init__(self, interface: str, sudo: bool) -> None:
        self.iface = interface
        self.sudo = sudo

    async def _wpa(self, *args: str, timeout: float = 15.0) -> Tuple[int, str]:
        return await run(["wpa_cli", "-i", self.iface, *args], timeout, self.sudo)

    async def _status(self) -> Dict[str, str]:
        rc, out = await self._wpa("status")
        return dict(line.split("=", 1) for line in out.splitlines() if "=" in line) if rc == 0 else {}

    async def current(self) -> Dict[str, Any]:
        st = await self._status()
        ssid = st.get("ssid") if st.get("wpa_state") == "COMPLETED" else None
        dbm: Optional[int] = None
        if ssid:
            rc, out = await self._wpa("signal_poll")
            m = re.search(r"RSSI=(-?\d+)", out)
            if rc == 0 and m:
                dbm = int(m.group(1))
        return {"ssid": decode_wpa_ssid(ssid) if ssid else None, "signal_dbm": dbm, "level": level_from_dbm(dbm)}

    async def scan(self) -> List[Dict[str, Any]]:
        await self._wpa("scan")
        await asyncio.sleep(3.0)
        rc, out = await self._wpa("scan_results")
        best: Dict[str, Dict[str, Any]] = {}
        for line in out.splitlines()[1:]:
            parts = line.split("\t")
            if len(parts) < 5 or not parts[4]:
                continue
            ssid = decode_wpa_ssid(parts[4])
            try:
                dbm = int(parts[2])
            except ValueError:
                continue
            secured = any(tag in parts[3] for tag in ("WPA", "WEP", "RSN", "SAE"))
            if ssid not in best or dbm > best[ssid]["signal_dbm"]:
                best[ssid] = {"ssid": ssid, "security": "SECURED" if secured else "OPEN",
                              "signal_dbm": dbm, "level": level_from_dbm(dbm)}
        return sorted(best.values(), key=lambda n: -n["signal_dbm"])

    async def connect(self, ssid: str, password: Optional[str]) -> bool:
        validate_credentials(ssid, password)
        # drop old entries for this SSID so the config file doesn't grow on every attempt
        rc, out = await self._wpa("list_networks")
        for line in out.splitlines()[1:]:
            p = line.split("\t")
            if len(p) >= 2 and decode_wpa_ssid(p[1]) == ssid:
                await self._wpa("remove_network", p[0])
        rc, out = await self._wpa("add_network")
        net = out.strip().splitlines()[-1] if rc == 0 and out.strip() else ""
        if not net.isdigit():
            log.error("add_network failed: %s", out)
            return False
        await self._wpa("set_network", net, "ssid", ssid_hex(ssid))
        if password:
            await self._wpa("set_network", net, "psk", psk_hex(ssid, password))
        else:
            await self._wpa("set_network", net, "key_mgmt", "NONE")
        await self._wpa("enable_network", net)
        await self._wpa("select_network", net)
        for _ in range(20):                        # up to ~20 s
            await asyncio.sleep(1.0)
            st = await self._status()
            if st.get("wpa_state") == "COMPLETED" and decode_wpa_ssid(st.get("ssid", "")) == ssid:
                await self._wpa("save_config")
                return True
        await self._wpa("remove_network", net)     # wrong password etc.: don't keep a dead entry
        return False


class NmcliBackend(WifiBackend):
    def __init__(self, interface: str, sudo: bool) -> None:
        self.iface = interface
        self.sudo = sudo

    @staticmethod
    def _split(line: str) -> List[str]:
        return [p.replace("\\:", ":") for p in re.split(r"(?<!\\):", line)]

    @staticmethod
    def _dbm(pct: int) -> int:
        return int(pct / 2 - 100)

    async def _list(self, rescan: str) -> List[Dict[str, Any]]:
        rc, out = await run(["nmcli", "-t", "-f", "IN-USE,SSID,SIGNAL,SECURITY", "dev", "wifi", "list",
                             "ifname", self.iface, "--rescan", rescan], 20.0, self.sudo)
        rows = []
        for line in out.splitlines():
            p = self._split(line)
            if rc != 0 or len(p) < 4 or not p[1]:
                continue
            try:
                dbm = self._dbm(int(p[2]))
            except ValueError:
                continue
            rows.append({"in_use": p[0] == "*", "ssid": p[1], "signal_dbm": dbm, "level": level_from_dbm(dbm),
                         "security": "SECURED" if p[3] and p[3] != "--" else "OPEN"})
        return rows

    async def current(self) -> Dict[str, Any]:
        for r in await self._list("no"):
            if r["in_use"]:
                return {"ssid": r["ssid"], "signal_dbm": r["signal_dbm"], "level": r["level"]}
        return {"ssid": None, "signal_dbm": None, "level": "disconnected"}

    async def scan(self) -> List[Dict[str, Any]]:
        best: Dict[str, Dict[str, Any]] = {}
        for r in await self._list("yes"):
            if r["ssid"] not in best or r["signal_dbm"] > best[r["ssid"]]["signal_dbm"]:
                best[r["ssid"]] = {k: v for k, v in r.items() if k != "in_use"}
        return sorted(best.values(), key=lambda n: -n["signal_dbm"])

    async def connect(self, ssid: str, password: Optional[str]) -> bool:
        validate_credentials(ssid, password)
        argv = ["nmcli", "dev", "wifi", "connect", ssid, "ifname", self.iface]
        if password:
            argv += ["password", password]
        rc, out = await run(argv, 40.0, self.sudo)
        if rc != 0:
            log.warning("nmcli connect failed (rc=%s)", rc)
        return rc == 0


# ---------------------------------------------------------------- service
class WifiService:
    def __init__(self, settings: Settings, backend: Optional[WifiBackend] = None) -> None:
        self.settings = settings
        if backend is not None:
            self.backend = backend
        elif settings.wifi_backend == "nmcli":
            self.backend = NmcliBackend(settings.wifi_interface, settings.wifi_sudo)
        elif settings.wifi_backend == "mock":
            self.backend = MockBackend()
        else:
            self.backend = WpaCliBackend(settings.wifi_interface, settings.wifi_sudo)
        self.busy = False

    async def current(self) -> Dict[str, Any]:
        try:
            return await self.backend.current()
        except Exception:
            log.exception("wifi current failed")
            return {"ssid": None, "signal_dbm": None, "level": "disconnected"}

    async def scan(self) -> List[Dict[str, Any]]:
        try:
            return await self.backend.scan()
        except Exception:
            log.exception("wifi scan failed")
            return []

    async def connect(self, ssid: str, password: Optional[str]) -> bool:
        try:
            return await self.backend.connect(ssid, password or None)
        except ValueError as exc:
            log.warning("rejected wifi credentials: %s", exc)
            return False
        except Exception:
            log.exception("wifi connect failed")
            return False
