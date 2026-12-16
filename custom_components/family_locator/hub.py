"""Core logic: members, setup links, OwnTracks webhooks, live status."""

from __future__ import annotations

import base64
import html
import json
import logging
import math
import re
import secrets
import time
import zlib
from collections import deque
from datetime import timedelta
from typing import Any
from urllib.parse import quote

import aiohttp
from aiohttp import web

from homeassistant.components import webhook
from homeassistant.const import UnitOfLength
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import Event, EventStateChangedData, HomeAssistant, State, callback
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import async_track_state_change_event
from homeassistant.helpers.network import NoURLAvailableError, get_url
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util, slugify

from . import access, driving, movement
from .access import async_grandfather
from .const import (
    BACKFILL_SECONDS,
    CONF_CRASH_CHECK,
    CONF_PUBLIC_URL,
    CONF_MOVE_SPEED_MPH,
    CONF_RETENTION_DAYS,
    CONF_SPEEDING_MPH,
    DB_DIR,
    DB_FILE,
    DEFAULT_CRASH_CHECK,
    DEFAULT_MOVE_SPEED_MPH,
    DEFAULT_RETENTION_DAYS,
    DEFAULT_SPEEDING_MPH,
    DOMAIN,
    DRIVING_MPH,
    EVENT_DRIVING,
    STATS_EVERY_SECONDS,
    INVITE_HOURS,
    MODE_MOVE,
    MODE_SIGNIFICANT,
    SIGNAL_MEMBER_ADDED,
    SIGNAL_MEMBER_UPDATED,
    STALE_MINUTES,
    STATUS_LIVE,
    STATUS_LOCATION_OFF,
    STATUS_NO_SIGNAL,
    STATUS_ONLINE,
    STATUS_PHONE_DEAD,
    STATUS_STATIONARY,
    STATUS_WAITING,
    SILENT_SECONDS,
    SOURCE_FINDMY,
    SOURCE_OWNTRACKS,
    ANSWER_SECONDS,
    RECHECK_SECONDS,
    STOP_MINUTES,
    STORAGE_KEY,
    STORAGE_VERSION,
    WATCH_DEFAULT_MINUTES,
)
from .crypto import decrypt_payload, encrypt_payload, new_key
from .db import PointDB
from .findmy_service import FindMyService
from .i18n import from_accept_language
from .page import render_page

_LOGGER = logging.getLogger(__name__)

KMH_TO_MPH = 0.621371

SIGNIFICANT_CFG = {
    "monitoring": MODE_SIGNIFICANT,
    "locatorInterval": 120,       # Android: fix every 2 min (balanced power)
    "locatorDisplacement": 50,
}
# iPhone only gives OwnTracks a "move" fix every few minutes while you drive, because
# iOS wakes the app only on a significant change. A region named "+follow" is moved by
# OwnTracks to wherever the phone is, so leaving it keeps waking the app: on a real
# drive this took the gap between points from 4-6 minutes to about 35 seconds. The radius
# matters: with none (or a tiny one) it never fires. ~100 m is the smallest iOS honours reliably.
FOLLOW_REGION = "+follow"
FOLLOW_RADIUS_M = 100

MOVE_CFG = {
    "monitoring": MODE_MOVE,
    "moveModeLocatorInterval": 2,   # Android: GPS fix every 2 s (fine enough to tell a crash from braking)
    "locatorInterval": 5,           # iOS: publish at least every 5 s
    "locatorDisplacement": 15,      # iOS: or every 15 m (about every 1-2 s at road speed)
}


RECENT_MAX = 400  # about 20 minutes of live-mode points: enough to tell a traffic jam from a walk


class FamilyLocator:
    """The running Family Locator service."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self.entry = entry
        self.db = PointDB(hass.config.path(DB_DIR, DB_FILE))
        self._store: Store = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self.data: dict[str, Any] = {"members": {}, "invites": {}, "access": {}, "hidden": [], "checkin_subs": {}}
        self.checkin_last: dict[str, int] = {}  # newest check-in id per member (see checkin.py)
        self.last: dict[str, dict[str, Any]] = {}
        self._recent: dict[str, deque] = {}
        self._pending: dict[str, list[dict[str, Any]]] = {}
        self.watch_until: dict[str, float] = {}
        self._rechecked: dict[str, float] = {}   # when we last woke the phone's Home Assistant app
        self._unreachable: dict[str, float] = {}  # phone didn't answer a check since this time
        self.drive: dict[str, dict[str, Any]] = {}  # drive home by road, per member
        self._driving_q: set[str] = set()
        self._removing: set[str] = set()  # member ids whose removal is still running (not free for reuse yet)
        self._started = time.time()  # app readings restored at startup aren't real check-ins
        self.safety = None
        self.findmy: FindMyService | None = None
        self._src_unsub = None
        self._sources: dict[str, str] = {}  # tracker entity -> member, for people not located by OwnTracks
        # Driving reports: end time of the last event fired per member and kind (no repeats),
        # this week's totals for the sensors, and who has new points since those were worked out.
        self._ev_last: dict[str, dict[str, int]] = {}
        self.week_stats: dict[str, dict[str, Any]] = {}
        self._stats_at: dict[str, float] = {}
        self._stats_dirty: set[str] = set(self.data["members"])

    # ---------- settings ----------
    @property
    def retention_days(self) -> int:
        return int(self.entry.options.get(CONF_RETENTION_DAYS, DEFAULT_RETENTION_DAYS))

    @property
    def move_mph(self) -> float:
        return float(self.entry.options.get(CONF_MOVE_SPEED_MPH, DEFAULT_MOVE_SPEED_MPH))

    @property
    def speeding_mph(self) -> float:
        return float(self.entry.options.get(CONF_SPEEDING_MPH, DEFAULT_SPEEDING_MPH))

    @property
    def crash_check(self) -> bool:
        return bool(self.entry.options.get(CONF_CRASH_CHECK, DEFAULT_CRASH_CHECK))

    @property
    def members(self) -> dict[str, dict[str, Any]]:
        return self.data["members"]

    # ---------- lifecycle ----------
    async def async_load(self) -> None:
        from .safety import CrashWatch  # noqa: PLC0415

        self.safety = CrashWatch(self)
        stored = await self._store.async_load()
        if stored:
            self.data = {
                "members": stored.get("members", {}),
                "invites": stored.get("invites", {}),
                "access": stored.get("access", {}),
                "hidden": stored.get("hidden", []),  # people an admin hid from the map (e.g. an mqtt login)
                "things": stored.get("things", []),  # tags and trackers shown on the map: Tile, AirTag, a car (#15, #25)
                "card_page": stored.get("card_page"),  # the dashboard page the card is on, for notifications to open
                "checkin_subs": stored.get("checkin_subs", {}),  # who gets check-ins, on which phones (checkin.py)
            }
            if "access" not in stored:
                # Upgrading from a version without permissions: nobody loses anything they could do before.
                await async_grandfather(self)
        for mid, m in self.members.items():
            self._register_member_hook(mid, m)
            latest = await self.hass.async_add_executor_job(self.db.latest, mid)
            if latest:
                self.last[mid] = latest
            pts = await self.hass.async_add_executor_job(self.db.recent, mid, 900)
            self._recent[mid] = deque(pts, maxlen=RECENT_MAX)
        self.checkin_last = await self.hass.async_add_executor_job(self.db.latest_checkin_ids)
        now = time.time()
        self._stats_dirty = set(self.members)  # sensors get this week's totals on the first tick
        for token, inv in list(self.data["invites"].items()):
            if inv["expires"] > now and not inv.get("used"):
                self._register_invite_hook(token)
            else:
                self.data["invites"].pop(token)
        self.findmy = FindMyService(self)
        self.findmy.load()
        self._listen_sources()
        await self._save()

    async def async_unload(self) -> None:
        if self.findmy:
            self.findmy.unload()
        if self._src_unsub:
            self._src_unsub()
        if self.safety:
            self.safety.unload()
        for m in self.members.values():
            webhook.async_unregister(self.hass, m["webhook_id"])
        for token in self.data["invites"]:
            webhook.async_unregister(self.hass, _invite_hook_id(token))
        await self.hass.async_add_executor_job(self.db.close)

    async def _save(self) -> None:
        await self._store.async_save(self.data)

    # ---------- where a tapped notification opens ----------
    @property
    def card_page(self) -> str | None:
        """The dashboard page an admin last opened the card on, like /family-locator/0."""
        return self.data.get("card_page")

    async def async_set_card_page(self, path: str) -> None:
        if valid_card_page(path) and path != self.data.get("card_page"):
            self.data["card_page"] = path
            await self._save()

    def open_card(self) -> dict[str, str]:
        """Notification data that opens the Family Locator card when tapped (nothing if it's not known yet)."""
        page = self.card_page
        return {"clickAction": page, "url": page} if page else {}

    async def async_save(self) -> None:
        await self._save()

    # ---------- units: follow Home Assistant's unit system ----------
    @property
    def metric(self) -> bool:
        return self.hass.config.units.length_unit == UnitOfLength.KILOMETERS

    def speed_text(self, mph: float) -> str:
        return f"{round(mph * 1.609344)} km/h" if self.metric else f"{round(mph)} mph"

    def clock(self, ts: float) -> str:
        return time.strftime("%H:%M" if self.metric else "%-I:%M %p", time.localtime(ts))

    async def async_housekeeping(self) -> None:
        """Expire invites, prune old points, end finished live-watch sessions."""
        now = time.time()
        changed = False
        for token, inv in list(self.data["invites"].items()):
            if inv["expires"] <= now or inv.get("used"):
                await self._drop_invite(token)
                changed = True
        if changed:
            await self._save()
        for mid, until in list(self.watch_until.items()):
            if until <= now:
                self.watch_until.pop(mid)
                if not self._is_moving(mid):
                    self._set_mode(mid, MODE_SIGNIFICANT)
        if self.safety:
            self.safety.tick(now)
        if self.findmy:
            self.findmy.tick(now)
        for mid, m in self.members.items():
            self._maybe_end_drive(mid, m, now)
            self._maybe_recheck(mid, m, now)
            self._maybe_drive_home(mid, now)
            async_dispatcher_send(self.hass, SIGNAL_MEMBER_UPDATED.format(mid))
        await self._maybe_week_stats(now)

    @callback
    def _maybe_end_drive(self, mid: str, m: dict[str, Any], now: float) -> None:
        """Live mode, and the phone went quiet after slowing down: they've arrived. Back to battery-saver.

        In live mode OwnTracks only reports after the phone moves about 15 m, so a parked phone goes
        quiet before _auto_mode sees the few minutes of "stopped" points it waits for. Without this
        the member stayed in live mode, showed "No signal" two minutes after parking, and stayed
        that way until the phone moved again.
        """
        if m.get("mode") != MODE_MOVE or self.watch_until.get(mid, 0) > now:
            return
        p = self.last.get(mid)
        if not p or now - p["tst"] < STOP_MINUTES * 60:
            return
        if self._mph(p) >= self.move_mph:
            return  # last heard at speed: really lost on the road, so keep showing "No signal"
        if self.in_jam(mid, now):
            return  # sitting in traffic: keep live tracking for when the queue moves (movement.py ends it)
        self._set_mode(mid, MODE_SIGNIFICANT)

    # ---------- the Home Assistant app on the same phone ----------
    def _companion_tracker(self, m: dict[str, Any]) -> tuple[str, er.RegistryEntry] | None:
        """Select the same registered Companion tracker for status and push commands.

        First the Home Assistant app tracker on the person. Many families put only Family Locator's own
        tracker on the person, so otherwise use the app signed in with that person's login (#44).
        """
        st = self.hass.states.get(m.get("person") or "")
        if st is None:
            return None
        ent_reg = er.async_get(self.hass)
        for trk in st.attributes.get("device_trackers", []):
            e = ent_reg.async_get(trk)
            if e and e.platform == "mobile_app" and e.device_id:
                return trk, e
        uid = st.attributes.get("user_id")
        for entry in self.companion_entries(uid):
            for e in er.async_entries_for_config_entry(ent_reg, entry.entry_id):
                if e.domain == "device_tracker" and e.device_id and not e.disabled_by:
                    return e.entity_id, e
        return None

    def companion_entries(self, user_id: str | None) -> list[Any]:
        """The Home Assistant app installs signed in with this login."""
        if not user_id:
            return []
        return [e for e in self.hass.config_entries.async_entries("mobile_app")
                if e.data.get("user_id") == user_id and not e.disabled_by]

    def notify_services_for(self, user_id: str | None) -> list[dict[str, str]]:
        """Notify services of the Home Assistant apps signed in with this login (for the card's alerts)."""
        dev_reg = dr.async_get(self.hass)
        out: list[dict[str, str]] = []
        for entry in self.companion_entries(user_id):
            names = [entry.data.get("device_name") or entry.title or ""]
            for dev in dr.async_entries_for_config_entry(dev_reg, entry.entry_id):
                names += [dev.name_by_user or "", dev.name or ""]
            for n in names:
                svc = f"mobile_app_{slugify(n)}" if n else ""
                if svc and self.hass.services.has_service("notify", svc):
                    if all(o["svc"] != svc for o in out):
                        out.append({"svc": svc, "name": entry.data.get("device_name") or entry.title or svc})
                    break
        return out

    def _companion_recheck_command(self, m: dict[str, Any]) -> str | None:
        """Use the Companion registration, not the OwnTracks platform or device name."""
        selected = self._companion_tracker(m)
        if selected is None:
            return None
        _trk, entity = selected
        entry = self.hass.config_entries.async_get_entry(entity.config_entry_id) if entity.config_entry_id else None
        if entry is None or entry.domain != "mobile_app":
            return None
        os_name = str(entry.data.get("os_name") or "").strip().casefold()
        if os_name == "android":
            return "command_update_sensors"
        if os_name in ("ios", "ipados", "iphone os"):
            return "request_location_update"
        # Unsupported commands can appear as ordinary push notifications.
        return None

    def _companion(self, m: dict[str, Any]) -> tuple[str | None, float | None, int | None, float | None]:
        """The member's Companion app: notify service, last report and battery data."""
        selected = self._companion_tracker(m)
        if selected is None:
            return None, None, None, None
        trk, e = selected
        ent_reg = er.async_get(self.hass)
        dev_reg = dr.async_get(self.hass)
        alive = batt = batt_t = None
        for ent in er.async_entries_for_device(ent_reg, e.device_id):
            if ent.domain != "sensor" or not ent.entity_id.endswith(
                ("_battery_level", "_battery_state", "_wifi_connection", "_last_update_trigger")
            ):
                continue
            s = self.hass.states.get(ent.entity_id)
            if s is None or s.state == "unavailable":
                continue
            t = s.last_reported.timestamp()
            if t <= self._started + 120:
                continue  # restored at startup, not a real report
            alive = max(alive or 0.0, t)
            if ent.entity_id.endswith("_battery_level"):
                try:
                    batt, batt_t = int(float(s.state)), s.last_updated.timestamp()
                except ValueError:
                    pass
        svc = None
        dev = dev_reg.async_get(e.device_id)
        for cand in (trk.split(".", 1)[1], slugify(dev.name_by_user or dev.name or "") if dev else ""):
            if cand and self.hass.services.has_service("notify", f"mobile_app_{cand}"):
                svc = f"mobile_app_{cand}"
                break
        return svc, alive, batt, batt_t

    def _checked_at(self, mid: str) -> float | None:
        """Latest sign of life from this phone: an OwnTracks report or the Home Assistant app."""
        p = self.last.get(mid)
        _svc, alive, _b, _bt = self._companion(self.members[mid])
        times = [t for t in ((p or {}).get("tst"), alive) if t]
        return max(times) if times else None

    def battery(self, mid: str) -> tuple[int | None, bool]:
        """Newest battery reading from either app, and whether it's charging."""
        p = self.last.get(mid) or {}
        _svc, _alive, cb, cbt = self._companion(self.members[mid])
        charging = p.get("bs") in (2, 3)
        if cb is not None and (p.get("batt") is None or (cbt or 0) > p.get("tst", 0)):
            return cb, charging
        return p.get("batt"), charging

    @callback
    def _maybe_recheck(self, mid: str, m: dict[str, Any], now: float) -> None:
        """Parked and quiet? Wake the Home Assistant app on that phone and see if it answers."""
        p = self.last.get(mid)
        if not p or self._is_moving(mid) or m.get("mode") == MODE_MOVE:
            return
        if now < self._started + 180:
            return  # let Home Assistant finish starting; readings restored at startup don't count
        checked = self._checked_at(mid) or 0
        sent = self._rechecked.get(mid, 0)
        if sent and checked >= sent:
            self._rechecked.pop(mid, None)      # it answered
            self._unreachable.pop(mid, None)
            sent = 0
        if sent and now - sent >= ANSWER_SECONDS:
            self._unreachable.setdefault(mid, sent)  # asked and heard nothing back
        if now - checked < RECHECK_SECONDS or (sent and now - sent < RECHECK_SECONDS):
            return
        svc, _alive, _b, _bt = self._companion(m)
        command = self._companion_recheck_command(m)
        if not svc or not command:
            return
        self._rechecked[mid] = now
        _LOGGER.debug("Rechecking %s through %s", mid, svc)
        self.hass.async_create_task(
            self.hass.services.async_call("notify", svc, {"message": command}, blocking=False)
        )

    # ---------- drive home by road ----------
    ROUTERS = (
        "https://router.project-osrm.org/route/v1/driving/",
        "https://routing.openstreetmap.de/routed-car/route/v1/driving/",
    )

    @callback
    def _maybe_drive_home(self, mid: str, now: float) -> None:
        """Keep a by-road distance and time home for anyone who isn't home."""
        p = self.last.get(mid)
        home = self.hass.states.get("zone.home")
        if not p or home is None or mid in self._driving_q:
            return
        hlat, hlon = home.attributes.get("latitude"), home.attributes.get("longitude")
        if hlat is None or hlon is None:
            return
        if _meters(p, {"lat": hlat, "lon": hlon}) <= float(home.attributes.get("radius", 100)) + 50:
            self.drive.pop(mid, None)
            return
        cur = self.drive.get(mid)
        if cur:
            moved = _meters(p, cur)
            if moved < 300 and now - cur["at"] < 3600:
                return  # same spot, still good
            if now - cur["at"] < 60:
                return  # on the move: at most once a minute
        self._driving_q.add(mid)
        self.hass.async_create_task(self._drive_home(mid, dict(p), hlat, hlon))

    async def _drive_home(self, mid: str, p: dict[str, Any], hlat: float, hlon: float) -> None:
        session = async_get_clientsession(self.hass)
        try:
            for base in self.ROUTERS:
                url = f"{base}{p['lon']:.5f},{p['lat']:.5f};{hlon:.5f},{hlat:.5f}?overview=false"
                try:
                    async with session.get(
                        url, timeout=aiohttp.ClientTimeout(total=12),
                        headers={"User-Agent": "FamilyLocator (Home Assistant custom integration)"},
                    ) as r:
                        if r.status != 200:
                            continue
                        j = await r.json(content_type=None)
                except (aiohttp.ClientError, TimeoutError, ValueError):
                    continue
                if j.get("code") == "Ok" and j.get("routes"):
                    rt = j["routes"][0]
                    self.drive[mid] = {
                        "lat": p["lat"], "lon": p["lon"], "at": time.time(),
                        "miles": round(rt["distance"] / 1609.34, 1), "minutes": round(rt["duration"] / 60),
                    }
                    async_dispatcher_send(self.hass, SIGNAL_MEMBER_UPDATED.format(mid))
                    return
            _LOGGER.debug("No road route home for %s right now", mid)
        finally:
            self._driving_q.discard(mid)

    async def async_prune(self) -> None:
        removed = await self.hass.async_add_executor_job(self.db.prune, self.retention_days)
        self.checkin_last = await self.hass.async_add_executor_job(self.db.latest_checkin_ids)
        if removed:
            _LOGGER.debug("Pruned %s old points", removed)

    # ---------- URLs ----------
    async def async_public_url(self, webhook_id: str) -> str:
        """Public URL for a webhook: the address set in Family Locator's options first (#59), then a
        Nabu Casa cloudhook, then Home Assistant's external URL."""
        if self.public_url:
            return f"{self.public_url}{webhook.async_generate_path(webhook_id)}"
        try:
            from homeassistant.components import cloud  # noqa: PLC0415

            if "cloud" in self.hass.config.components and cloud.async_active_subscription(self.hass):
                return await cloud.async_get_or_create_cloudhook(self.hass, webhook_id)
        except Exception:  # noqa: BLE001
            _LOGGER.debug("Cloudhook not available, using external URL", exc_info=True)
        base = get_url(self.hass, allow_internal=False, allow_ip=False, prefer_external=True)
        return f"{base}{webhook.async_generate_path(webhook_id)}"

    @property
    def public_url(self) -> str | None:
        """The address phones use, if it was typed in at setup or in the options (Cloudflare and the like)."""
        o, d = self.entry.options, self.entry.data
        url = o[CONF_PUBLIC_URL] if CONF_PUBLIC_URL in o else d.get(CONF_PUBLIC_URL)
        return url or None

    async def _delete_cloudhook(self, webhook_id: str) -> None:
        try:
            from homeassistant.components import cloud  # noqa: PLC0415

            if "cloud" in self.hass.config.components and cloud.async_is_logged_in(self.hass):
                await cloud.async_delete_cloudhook(self.hass, webhook_id)
        except Exception:  # noqa: BLE001
            pass

    # ---------- where each person's location comes from ----------
    # Idea and approach from Family Map by woody4165 (github.com/VicB3C/family-map), a project derived
    # from Family Locator: instead of OwnTracks, a person can be located by a tracker Home Assistant
    # already has, such as the Home Assistant app or Google Maps location sharing.
    @staticmethod
    def source_of(m: dict[str, Any]) -> str:
        return m.get("source") or SOURCE_OWNTRACKS

    def is_owntracks(self, m: dict[str, Any]) -> bool:
        return self.source_of(m) == SOURCE_OWNTRACKS

    def source_kind(self, tracker: str) -> str:
        """google, app or other, from the integration that made the tracker."""
        e = er.async_get(self.hass).async_get(tracker)
        plat = e.platform if e else (tracker.split(".", 1)[1].split("_", 2)[0] if "." in tracker else "")
        if plat == "google_maps" or tracker.startswith("device_tracker.google_maps_"):
            return "google"
        if plat == "mobile_app":
            return "app"
        return "other"

    def source_candidates(self, mid: str) -> list[dict[str, Any]]:
        """What could locate this person: their OwnTracks phone, and the GPS trackers on their Home Assistant person."""
        m = self.members[mid]
        out = [{
            "id": SOURCE_OWNTRACKS, "kind": "owntracks", "name": "OwnTracks",
            "ready": bool(m.get("connected")), "encrypted": True,
            "last": (self.last.get(mid) or {}).get("tst") if self.is_owntracks(m) else None,
        }]
        f = m.get("findmy")
        if f or m.get("platform") != "android":  # Find My only locates iPhones
            out.append({
                "id": SOURCE_FINDMY, "kind": "findmy", "name": (f or {}).get("device_name") or "iPhone",
                "ready": bool(f) and f.get("state") == "ok", "encrypted": False, "setup": bool(f),
                "last": (self.last.get(mid) or {}).get("tst") if self.source_of(m) == SOURCE_FINDMY else None,
            })
        st = self.hass.states.get(m.get("person") or "")
        used = {self.source_of(o): oid for oid, o in self.members.items() if oid != mid}
        for trk in (st.attributes.get("device_trackers", []) if st else []):
            if trk.startswith(f"device_tracker.{DOMAIN}_"):
                continue
            ts = self.hass.states.get(trk)
            if ts is None or ts.attributes.get("source_type") not in (None, "gps"):
                continue
            seen = _seen(ts)
            out.append({
                "id": trk, "kind": self.source_kind(trk),
                "name": ts.attributes.get("friendly_name") or trk,
                "ready": ts.state != "unavailable" and ts.attributes.get("latitude") is not None,
                "encrypted": False, "last": int(seen) if seen else None,
                "in_use_by": used.get(trk),
            })
        return out

    async def async_set_source(self, mid: str, source: str) -> None:
        """Locate this person from now on with OwnTracks or one of their Home Assistant trackers.

        Their trips so far stay where they are, whichever source recorded them.
        """
        m = self.members[mid]
        if source != SOURCE_OWNTRACKS:
            self._set_mode(mid, MODE_SIGNIFICANT)  # don't leave their OwnTracks phone in live mode
        self.watch_until.pop(mid, None)
        self._rechecked.pop(mid, None)
        self._unreachable.pop(mid, None)
        m["source"] = source
        m["source_kind"] = "owntracks" if source == SOURCE_OWNTRACKS else "findmy" if source == SOURCE_FINDMY else self.source_kind(source)
        await self._save()
        self._listen_sources()
        if source.startswith("device_tracker.") and (st := self.hass.states.get(source)):
            await self._tracker_point(mid, st)  # show where it last saw them right away
        async_dispatcher_send(self.hass, SIGNAL_MEMBER_UPDATED.format(mid))

    @callback
    def _listen_sources(self) -> None:
        self._sources = {self.source_of(m): mid for mid, m in self.members.items() if self.source_of(m).startswith("device_tracker.")}
        if self._src_unsub:
            self._src_unsub()
            self._src_unsub = None
        if self._sources:
            self._src_unsub = async_track_state_change_event(self.hass, list(self._sources), self._on_source_state)

    @callback
    def _on_source_state(self, event: Event[EventStateChangedData]) -> None:
        old, new = event.data["old_state"], event.data["new_state"]
        mid = self._sources.get(event.data["entity_id"])
        # Coming back from unavailable is an old position restored at startup, not a new fix.
        if mid and new and old and old.state != "unavailable":
            self.hass.async_create_task(self._tracker_point(mid, new))

    async def _tracker_point(self, mid: str, st: State) -> None:
        a = st.attributes
        if a.get("latitude") is None or a.get("longitude") is None:
            return
        seen = _seen(st)
        tst = int(seen or time.time())
        lat, lon = _num(a.get("latitude")), _num(a.get("longitude"))
        vel = None
        m = self.members[mid]
        if (m.get("source_kind") or self.source_kind(self.source_of(m))) == "app":
            speed = _num(a.get("speed"))  # m/s from the Home Assistant app; Google Maps has none
            vel = speed * 3.6 if speed is not None else None
        else:
            # Other trackers (Traccar, car integrations...) report speed in their own units
            # (km/h, mph or knots), so a "speed" attribute can't be trusted. Work it out from
            # how far they moved since the last fix instead.
            vel = _kmh_between(self._recent.get(mid), tst, lat, lon)
        ok = await self._add_point(mid, {
            "tst": tst, "lat": a.get("latitude"), "lon": a.get("longitude"),
            "acc": a.get("gps_accuracy"), "vel": vel,
            "alt": a.get("altitude"), "cog": a.get("course"), "batt": a.get("battery_level"),
            "bs": 2 if a.get("battery_charging") else None, "t": "tracker",
        })
        if ok:
            async_dispatcher_send(self.hass, SIGNAL_MEMBER_UPDATED.format(mid))

    # ---------- members & invites ----------
    async def async_add_member(self, name: str, kid: bool = False, person: str | None = None) -> dict[str, Any]:
        # An id that still has history (someone removed with "keep history") or is still being removed
        # isn't free: a new person with the same name would otherwise inherit that history.
        base = slugify(name) or "member"
        stored = await self.hass.async_add_executor_job(self.db.member_ids, base)
        mid, n = base, 2
        while mid in self.members or mid in stored or mid in self._removing:
            mid, n = f"{base}_{n}", n + 1
        m = {
            "id": mid,
            "name": name.strip(),
            "tid": _initials(name),
            "kid": bool(kid),
            "person": person,
            "webhook_id": secrets.token_hex(24),
            "created": int(time.time()),
            "mode": MODE_SIGNIFICANT,
            "platform": None,
            "connected": False,
            "device_status": None,
        }
        self.members[mid] = m
        self._recent[mid] = deque(maxlen=RECENT_MAX)
        self._register_member_hook(mid, m)
        await self._save()
        async_dispatcher_send(self.hass, SIGNAL_MEMBER_ADDED, mid)
        return m

    async def async_update_member(self, mid: str, **changes: Any) -> dict[str, Any]:
        m = self.members[mid]
        for key in ("name", "kid", "person"):
            if key in changes and changes[key] is not None:
                m[key] = changes[key]
        if "name" in changes and changes["name"]:
            m["tid"] = _initials(changes["name"])
        await self._save()
        async_dispatcher_send(self.hass, SIGNAL_MEMBER_UPDATED.format(mid))
        return m

    async def async_remove_member(self, mid: str, delete_history: bool = True) -> None:
        if self.findmy and self.members.get(mid, {}).get("findmy"):
            await self.findmy.async_stop(mid)
        self._removing.add(mid)
        try:
            # Logins allowed to see this person's tracker lose that grant with the tracker, so someone
            # added later under the same id doesn't start out visible to them.
            trk = access.tracker_id(self, mid)
            for perms in self.data.get("access", {}).values():
                if isinstance(perms.get("see"), list) and trk in perms["see"]:
                    perms["see"] = [x for x in perms["see"] if x != trk]
            m = self.members.pop(mid)
            webhook.async_unregister(self.hass, m["webhook_id"])
            await self._delete_cloudhook(m["webhook_id"])
            for token, inv in list(self.data["invites"].items()):
                if inv["member"] == mid:
                    await self._drop_invite(token)
            if delete_history:
                await self.hass.async_add_executor_job(self.db.delete_member, mid)
            self.checkin_last.pop(mid, None)
            self.last.pop(mid, None)
            await self._save()
            self._listen_sources()
            async_dispatcher_send(self.hass, SIGNAL_MEMBER_UPDATED.format(mid))
            reg = dr.async_get(self.hass)
            if dev := reg.async_get_device(identifiers={(DOMAIN, mid)}):
                reg.async_remove_device(dev.id)
        finally:
            self._removing.discard(mid)

    async def async_create_invite(self, mid: str, hours: int = INVITE_HOURS, findmy_backup: bool = False) -> dict[str, Any]:
        """New one-time setup link. Re-inviting also rotates the phone's secret."""
        m = self.members[mid]
        for token, inv in list(self.data["invites"].items()):
            if inv["member"] == mid:
                await self._drop_invite(token)
        if m.get("connected"):
            # New phone / reinstall: issue a fresh secret so the old one stops working.
            webhook.async_unregister(self.hass, m["webhook_id"])
            await self._delete_cloudhook(m["webhook_id"])
            m["webhook_id"] = secrets.token_hex(24)
            m["connected"] = False
            self._register_member_hook(mid, m)
        # A fresh end-to-end key with every link. It travels only in the link's #fragment, which
        # browsers never send to a server, so no relay (Nabu Casa, Cloudflare) ever sees it.
        m["enc_key"] = new_key()
        m["cfg_ver"] = 2  # 0.7.0 setup links (iPhone +follow region); the card suggests a new link for older ones
        m["enc_on"] = False
        token = secrets.token_urlsafe(18)
        inv = {"member": mid, "created": int(time.time()), "expires": int(time.time() + hours * 3600), "used": False}
        if findmy_backup and self.findmy:
            # Step 4 of their page: sign in to Find My themselves, as a backup for OwnTracks.
            inv["fm"] = (await self.findmy.async_create_link(mid, "backup", hours))["token"]
        self.data["invites"][token] = inv
        self._register_invite_hook(token)
        await self._save()
        url = await self.async_public_url(_invite_hook_id(token))
        return {"token": token, "url": f"{url}#k={m['enc_key']}", "expires": inv["expires"], "member": mid}

    async def async_revoke_invites(self, mid: str) -> None:
        for token, inv in list(self.data["invites"].items()):
            if inv["member"] == mid:
                await self._drop_invite(token)
        await self._save()

    async def _drop_invite(self, token: str) -> None:
        self.data["invites"].pop(token, None)
        hook = _invite_hook_id(token)
        webhook.async_unregister(self.hass, hook)
        await self._delete_cloudhook(hook)

    @callback
    def _register_member_hook(self, mid: str, m: dict[str, Any]) -> None:
        webhook.async_register(
            self.hass, DOMAIN, f"Family Locator: {m['name']}", m["webhook_id"],
            self._handle_location_hook, local_only=False, allowed_methods=("POST", "PUT"),
        )

    @callback
    def _register_invite_hook(self, token: str) -> None:
        webhook.async_register(
            self.hass, DOMAIN, "Family Locator setup link", _invite_hook_id(token),
            self._handle_invite_hook, local_only=False, allowed_methods=("GET", "HEAD"),
        )

    # ---------- setup page ----------
    async def _handle_invite_hook(self, hass: HomeAssistant, webhook_id: str, request: web.Request) -> web.Response:
        token = webhook_id.removeprefix("fljoin_")
        inv = self.data["invites"].get(token)
        ua = request.headers.get("User-Agent", "")
        lang = from_accept_language(request.headers.get("Accept-Language"))
        if not inv or inv["expires"] <= time.time() or inv.get("used") or inv["member"] not in self.members:
            return web.Response(text=render_page(None, None, ua, lang=lang), content_type="text/html")
        m = self.members[inv["member"]]
        url = await self.async_public_url(m["webhook_id"])
        cfg = self.owntracks_config(m, url)
        raw = json.dumps(cfg, separators=(",", ":")).encode()
        # OwnTracks wants standard, padded Base64, URL-encoded (+ / = must survive the query string).
        # The page adds the encryption key from the link's #fragment before building its own link.
        link = "owntracks:///config?inline=" + quote(base64.b64encode(raw).decode(), safe="")
        fm_url = None
        if inv.get("fm") and self.findmy and inv["fm"] in self.findmy.links:
            fm_url = await self.findmy.async_link_url(inv["fm"])
        return web.Response(text=render_page(m, link, ua, cfg, lang, fm_url), content_type="text/html")

    def _waypoints(self) -> list[dict[str, Any]]:
        out = []
        for st in self.hass.states.async_all("zone"):
            lat, lon = st.attributes.get("latitude"), st.attributes.get("longitude")
            if lat is None or lon is None or st.attributes.get("passive"):
                continue
            out.append({
                "_type": "waypoint",
                "desc": st.attributes.get("friendly_name", st.entity_id),
                "lat": lat, "lon": lon,
                "rad": int(st.attributes.get("radius", 100)),
                "tst": 1_700_000_000 + (zlib.crc32(st.entity_id.encode()) % 10_000_000),
            })
        # The follow region is placed at home to begin with; OwnTracks re-centres it on the phone.
        out.append({
            "_type": "waypoint",
            "desc": FOLLOW_REGION,
            "lat": self.hass.config.latitude, "lon": self.hass.config.longitude,
            "rad": FOLLOW_RADIUS_M,
            "tst": 1_700_000_000 + (zlib.crc32(FOLLOW_REGION.encode()) % 10_000_000),
        })
        return out

    def owntracks_config(self, m: dict[str, Any], url: str) -> dict[str, Any]:
        cfg = {
            "_type": "configuration",
            "mode": 3,                      # HTTP
            "url": url,
            "deviceId": "phone",
            "username": m["id"],
            "tid": m["tid"],
            "auth": False,
            "cmd": True,
            "remoteConfiguration": True,
            "allowRemoteLocation": True,
            "pubExtendedData": True,
            "extendedData": True,
            "ping": 15,
            "autostartOnBoot": True,
            "ignoreStaleLocations": 0,
            "ignoreInaccurateLocations": 0,
            "downgrade": 0,
            "waypoints": self._waypoints(),
            **SIGNIFICANT_CFG,
        }
        return cfg

    # ---------- incoming locations ----------
    async def _handle_location_hook(self, hass: HomeAssistant, webhook_id: str, request: web.Request) -> web.Response:
        mid = next((k for k, m in self.members.items() if m["webhook_id"] == webhook_id), None)
        if mid is None:
            return web.json_response([])
        m = self.members[mid]
        try:
            body = await request.json()
        except ValueError:
            return web.json_response([])
        msgs = body if isinstance(body, list) else [body]
        key = m.get("enc_key")
        clear: list[Any] = []
        for msg in msgs:
            if isinstance(msg, dict) and msg.get("_type") == "encrypted":
                if not key:
                    continue
                try:
                    inner = json.loads(decrypt_payload(key, msg.get("data", "")))
                except Exception:  # noqa: BLE001 - wrong key or tampered message
                    _LOGGER.warning("Family Locator: couldn't decrypt a message for %s (wrong key?)", mid)
                    continue
                if not m.get("enc_on"):
                    m["enc_on"] = True
                    await self._save()
                clear.extend(inner if isinstance(inner, list) else [inner])
            elif m.get("enc_on"):
                # This phone encrypts. Refuse anything unencrypted in its name.
                _LOGGER.warning("Family Locator: ignored an unencrypted message for %s", mid)
            else:
                clear.append(msg)
        msgs = clear
        ua = request.headers.get("User-Agent", "")
        if not m.get("platform"):
            m["platform"] = "ios" if ("iOS" in ua or "Darwin" in ua or "CFNetwork" in ua) else ("android" if "ndroid" in ua else None)

        changed = False
        for msg in msgs:
            if not isinstance(msg, dict):
                continue
            t = msg.get("_type")
            if t in ("location", "transition") and "lat" in msg and "lon" in msg:
                if not self.is_owntracks(m):
                    continue  # someone switched this person to another tracker; the OwnTracks phone is ignored
                if await self._add_point(mid, msg):
                    changed = True
                if t == "transition" and msg.get("event") == "leave" and int(time.time()) - int(msg.get("tst") or 0) < BACKFILL_SECONDS:
                    # Leaving a place usually means a trip is starting: go live right away.
                    # The command rides back on this same reply, so iPhones switch instantly.
                    self._set_mode(mid, MODE_MOVE)
            elif t == "status":
                m["device_status"] = msg
                m["device_status_at"] = int(time.time())
                if not m.get("platform"):
                    m["platform"] = "ios" if "iOS" in msg else ("android" if "android" in msg else None)
                changed = True
        if not m.get("connected"):
            m["connected"] = True
            for token, inv in list(self.data["invites"].items()):
                if inv["member"] == mid:
                    inv["used"] = True
                    await self._drop_invite(token)
            changed = True
        if changed:
            await self._save()
            async_dispatcher_send(self.hass, SIGNAL_MEMBER_UPDATED.format(mid))
        out = self._reply(mid)
        if out and key and m.get("enc_on"):
            # OwnTracks (iOS and the Recorder) expect ONE {"_type":"encrypted"} object here, not a list holding it.
            return web.json_response({"_type": "encrypted", "data": encrypt_payload(key, json.dumps(out, separators=(",", ":")))})
        return web.json_response(out)

    async def _add_point(self, mid: str, msg: dict[str, Any]) -> bool:
        now = int(time.time())
        try:
            tst = int(msg.get("tst") or now)
            p = {
                "tst": tst,
                "lat": float(msg["lat"]), "lon": float(msg["lon"]),
                "acc": _num(msg.get("acc")), "vel": _num(msg.get("vel")),
                "alt": _num(msg.get("alt")), "cog": _num(msg.get("cog")),
                "batt": _int(msg.get("batt")), "bs": _int(msg.get("bs")),
                "conn": msg.get("conn"),
                "trig": msg.get("t") or msg.get("event"),
                "received": now,
                "backfilled": 1 if now - tst > BACKFILL_SECONDS else 0,
            }
        except (TypeError, ValueError):
            return False
        if not await self.hass.async_add_executor_job(self.db.add, mid, p):
            return False
        if self.findmy and p["trig"] not in ("findmy", "tracker"):
            self.findmy.on_owntracks_point(mid, p)
        prev = self.last.get(mid)
        if prev is None or p["tst"] >= prev["tst"]:
            self.last[mid] = p
        self._unreachable.pop(mid, None)   # we just heard from it
        self._rechecked.pop(mid, None)
        if not p["backfilled"]:
            recent = self._recent.setdefault(mid, deque(maxlen=RECENT_MAX))
            prev = recent[-1] if recent and recent[-1]["tst"] < p["tst"] else None
            recent.append(p)
            # Crash check needs OwnTracks' frequent reports; other trackers report too seldom for it.
            if self.safety and self.crash_check and self.is_owntracks(self.members[mid]):
                self.safety.on_point(mid, prev, p)
            self._auto_mode(mid, p)
            self._check_driving(mid, p)
        self._stats_dirty.add(mid)
        return True

    # ---------- driving: live events, sensors, weekly report ----------
    def _check_driving(self, mid: str, p: dict[str, Any]) -> None:
        """Fire family_locator_driving_event for new speeding / hard braking / rapid acceleration.

        Runs the same detection the weekly report uses (driving.py) over the last ten minutes, so an
        alert and the report always agree. Only live points that just arrived can fire: a batch the
        phone delivers late (after a tunnel, say) still shows up in the report, without a burst of
        stale alerts.
        """
        if time.time() - p["tst"] > 60:
            return
        window = [q for q in self._recent.get(mid, ()) if q["tst"] >= p["tst"] - 600]
        if max((driving.mph(q) or 0 for q in window), default=0) < driving.ACCEL_TO_MPH:
            return  # parked or walking: nothing to score
        last = self._ev_last.setdefault(mid, {})
        m = self.members[mid]
        for e in driving.detect_events(window, self.speeding_mph):
            done = last.get(e["kind"], 0)
            if e["kind"] == "speeding":
                # One alert per episode: an episode that keeps going extends the same one.
                if e["tst"] <= done + driving.SPEEDING_JOIN_S:
                    last["speeding"] = max(done, e["end"])
                    continue
            elif e["end"] <= done:
                continue
            last[e["kind"]] = e["end"]
            self.hass.bus.async_fire(EVENT_DRIVING, {
                "member": mid, "name": m["name"], "person": m.get("person"), **e,
                "threshold_mph": round(self.speeding_mph),
            })
            _LOGGER.info("Driving event for %s: %s", mid, e)

    def speed_mph(self, mid: str) -> float:
        p = self.last.get(mid)
        if not p or time.time() - p["tst"] > 180:
            return 0.0
        return round(self._mph(p), 1)

    def is_driving(self, mid: str) -> bool:
        """Moving at driving speed within the last few minutes (Life360's `driving`)."""
        cutoff = time.time() - STOP_MINUTES * 60
        return any(self._mph(q) >= DRIVING_MPH for q in self._recent.get(mid, ()) if q["tst"] >= cutoff)

    def _weeks(self, count: int) -> list[tuple[int, int]]:
        """(start, end) of the last `count` weeks, Monday 00:00 local, oldest first."""
        today = dt_util.start_of_local_day()
        monday = today - timedelta(days=today.weekday())
        out = []
        for k in range(count - 1, -1, -1):
            s = monday - timedelta(weeks=k)
            out.append((int(s.timestamp()), int((s + timedelta(weeks=1)).timestamp())))
        return out

    def _place(self, pt: dict[str, Any]) -> str | None:
        """Name of the zone a point is in, if any (the card looks up street names itself)."""
        best = None
        for st in self.hass.states.async_all("zone"):
            lat, lon = st.attributes.get("latitude"), st.attributes.get("longitude")
            if lat is None or lon is None:
                continue
            d = _meters(pt, {"lat": lat, "lon": lon})
            if d <= float(st.attributes.get("radius", 100)) and (best is None or d < best[0]):
                best = (d, st.attributes.get("friendly_name", st.entity_id))
        return best[1] if best else None

    async def async_driving_report(self, mid: str, weeks: int = 4) -> dict[str, Any]:
        bounds = self._weeks(weeks)
        now = time.time()
        # A day of lead-in so a drive that started before Monday still has its stop.
        pts = await self.hass.async_add_executor_job(
            self.db.driving_points, mid, bounds[0][0] - 86400, int(now) + 60
        )
        rep = await self.hass.async_add_executor_job(driving.week_report, pts, bounds, now, self.speeding_mph)
        for w in rep:
            for d in w["drives"]:
                d["from_place"] = self._place(d["from"])
                d["to_place"] = self._place(d["to"])
        return {"member": mid, "speeding_mph": round(self.speeding_mph), "weeks": rep, "now": int(now)}

    async def _maybe_week_stats(self, now: float) -> None:
        for mid in list(self._stats_dirty):
            if mid not in self.members:
                self._stats_dirty.discard(mid)
                continue
            if now - self._stats_at.get(mid, 0) < STATS_EVERY_SECONDS and mid in self.week_stats:
                continue
            self._stats_dirty.discard(mid)
            self._stats_at[mid] = now
            try:
                rep = await self.async_driving_report(mid, weeks=1)
            except Exception:  # noqa: BLE001 - never let reporting break housekeeping
                _LOGGER.exception("Family Locator: couldn't work out driving totals for %s", mid)
                continue
            self.week_stats[mid] = {**rep["weeks"][-1]["totals"], "week_start": rep["weeks"][-1]["start"]}
            async_dispatcher_send(self.hass, SIGNAL_MEMBER_UPDATED.format(mid))

    # ---------- Move / battery-saver switching ----------
    def _mph(self, p: dict[str, Any] | None) -> float:
        if not p or p.get("vel") is None:
            return 0.0
        return max(0.0, float(p["vel"])) * KMH_TO_MPH

    def _is_moving(self, mid: str) -> bool:
        cutoff = time.time() - STOP_MINUTES * 60
        return any(self._mph(p) >= 5 for p in self._recent.get(mid, ()) if p["tst"] >= cutoff)

    def _auto_mode(self, mid: str, p: dict[str, Any]) -> None:
        m = self.members[mid]
        if self._mph(p) >= self.move_mph:
            self._set_mode(mid, MODE_MOVE)
            return
        if m.get("mode") == MODE_MOVE and self.watch_until.get(mid, 0) < time.time() and not self.in_jam(mid, p["tst"]):
            pts = [q for q in self._recent.get(mid, ()) if q["tst"] >= p["tst"] - STOP_MINUTES * 60]
            # Stopped = barely moved for a few minutes (walking still counts as moving).
            if pts and p["tst"] - pts[0]["tst"] >= (STOP_MINUTES - 1) * 60 and max(
                _meters(pts[0], q) for q in pts
            ) < 75 and all(self._mph(q) < 3 for q in pts):
                self._set_mode(mid, MODE_SIGNIFICANT)

    def _set_mode(self, mid: str, mode: int) -> None:
        m = self.members.get(mid)
        if m is None or m.get("mode") == mode:
            return
        if not self.is_owntracks(m) and mode == MODE_MOVE:
            return  # live mode is an OwnTracks setting; other trackers report at their own pace
        m["mode"] = mode
        cfg = {"_type": "configuration", **(MOVE_CFG if mode == MODE_MOVE else SIGNIFICANT_CFG)}
        q = [c for c in self._pending.get(mid, []) if c.get("action") != "setConfiguration"]
        q.append({"_type": "cmd", "action": "setConfiguration", "configuration": cfg})
        self._pending[mid] = q
        self.hass.async_create_task(self._save())

    def watch(self, mid: str, minutes: int = WATCH_DEFAULT_MINUTES) -> None:
        """Someone is watching this person live: high accuracy for a while."""
        self.watch_until[mid] = time.time() + minutes * 60
        self._set_mode(mid, MODE_MOVE)
        q = self._pending.setdefault(mid, [])
        if not any(c.get("action") == "reportLocation" for c in q):
            q.append({"_type": "cmd", "action": "reportLocation"})

    def _reply(self, mid: str) -> list[dict[str, Any]]:
        out = self._pending.pop(mid, [])
        # Share everyone else's latest position so the OwnTracks map shows the family too.
        for other, om in self.members.items():
            if other == mid or other not in self.last:
                continue
            lp = self.last[other]
            topic = f"owntracks/{other}/phone"
            out.append({"_type": "card", "name": om["name"], "tid": om["tid"], "topic": topic})
            out.append({
                "_type": "location", "topic": topic, "tid": om["tid"],
                "lat": lp["lat"], "lon": lp["lon"], "tst": lp["tst"],
                **({"acc": int(lp["acc"])} if lp.get("acc") is not None else {}),
                **({"vel": int(lp["vel"])} if lp.get("vel") is not None else {}),
                **({"batt": lp["batt"]} if lp.get("batt") is not None else {}),
            })
        return out

    # ---------- status ----------
    def status(self, mid: str) -> dict[str, Any]:
        m = self.members[mid]
        p = self.last.get(mid)
        now = time.time()
        if not p:
            return {"status": STATUS_WAITING, "age": None}
        age = now - p["tst"]
        mph = self._mph(p)
        # How long a silence is normal right now. In live mode the phone reports every 10-15 s,
        # so a couple of missed minutes means it lost signal. While moving in battery-saver mode,
        # iPhones report at most every 5 min and Android every ~2 min.
        live_now = m.get("mode") == MODE_MOVE and not any(
            c.get("action") == "setConfiguration" for c in self._pending.get(mid, [])
        )
        if live_now:
            # Slow or stopped in live mode is normal quiet (the phone only reports after moving), and
            # _maybe_end_drive switches it back to battery-saver after STOP_MINUTES.
            quiet_ok = 120 if mph >= self.move_mph else STOP_MINUTES * 60 + 60
            if mph < self.move_mph and self.in_jam(mid):
                quiet_ok = movement.HOLD_ROAD_S + 60  # standing in traffic: the phone only reports when it moves
        elif mph >= 5:
            quiet_ok = 7 * 60 if m.get("platform") == "ios" else 5 * 60
        else:
            quiet_ok = STALE_MINUTES * 60
        batt, _charging = self.battery(mid)
        lost = STATUS_PHONE_DEAD if batt is not None and batt <= 5 else STATUS_NO_SIGNAL
        has_app = self._companion(m)[0] is not None
        if _location_off(m, p):
            st = STATUS_LOCATION_OFF
        elif (live_now or mph >= 5) and age > quiet_ok:
            st = lost
        elif mid in self._unreachable:
            st = lost                  # we checked on the phone and it didn't answer
        elif age <= STALE_MINUTES * 60:
            if live_now or (mph >= 2 and age < 120):
                st = STATUS_LIVE if live_now else STATUS_ONLINE
            elif mph < 2 and age > 600:
                st = STATUS_STATIONARY
            else:
                st = STATUS_ONLINE
        elif mph >= 5 or p.get("conn") == "o":
            st = lost
        elif not has_app and age > SILENT_SECONDS:
            st = lost                  # no Home Assistant app to check with: fall back to a long silence
        else:
            st = STATUS_STATIONARY
        checked = self._checked_at(mid)
        return {"status": st, "age": int(age), "mph": round(mph, 1), "checked": int(checked) if checked else None}

    def motion(self, mid: str, now: float | None = None) -> str | None:
        """drive, drive_stopped, walk or stop right now, with stop-and-go traffic kept as a drive (movement.py)."""
        now = time.time() if now is None else now
        pts = [q for q in self._recent.get(mid, ()) if q["tst"] >= now - 20 * 60]
        last = self.last.get(mid)
        if last and last["tst"] >= now - 20 * 60 and (not pts or last["tst"] > pts[-1]["tst"]):
            pts.append(last)
        return movement.current(pts, now)

    def in_jam(self, mid: str, now: float | None = None) -> bool:
        """In the car and not moving (traffic, a long light), away from any saved place."""
        p = self.last.get(mid)
        return bool(p) and self.motion(mid, now) == "drive_stopped" and not self.in_zone(p)

    def in_zone(self, p: dict[str, Any]) -> bool:
        try:
            from homeassistant.components.zone import async_active_zone  # noqa: PLC0415

            return async_active_zone(self.hass, p["lat"], p["lon"], p.get("acc") or 0) is not None
        except Exception:  # noqa: BLE001 - zones not loaded yet
            return False

    def member_info(self, mid: str) -> dict[str, Any]:
        m = self.members[mid]
        p = self.last.get(mid)
        info = {
            "id": mid, "name": m["name"], "tid": m["tid"], "kid": m.get("kid", False),
            "person": m.get("person"), "platform": m.get("platform"),
            "connected": m.get("connected", False), "mode": "move" if m.get("mode") == MODE_MOVE else "battery_saver",
            "watching": self.watch_until.get(mid, 0) > time.time(),
            "invite_pending": any(i["member"] == mid for i in self.data["invites"].values()),
            "encrypted": bool(m.get("enc_on")) and self.is_owntracks(m),
            "source": self.source_of(m),
            "source_kind": m.get("source_kind") or "owntracks",
            "findmy": self.findmy.info(mid) if self.findmy else None,
            "cfg_ver": m.get("cfg_ver", 1),
            **self.status(mid),
            "motion": self.motion(mid),
        }
        if p:
            info["last"] = {k: p.get(k) for k in ("tst", "lat", "lon", "acc", "vel", "batt", "bs", "conn", "backfilled")}
        return info


def member_device_info(m: dict[str, Any]) -> DeviceInfo:
    """One device per family member's phone, holding its location and battery."""
    return DeviceInfo(
        identifiers={(DOMAIN, m["id"])},
        name=m["name"],
        manufacturer="OwnTracks",
        model="Family Locator member",
        entry_type=dr.DeviceEntryType.SERVICE,
    )


def valid_card_page(path: Any) -> bool:
    """A path on this Home Assistant (never another site), as the card reports location.pathname."""
    return (
        isinstance(path, str) and 1 < len(path) <= 200 and path.startswith("/") and not path.startswith("//")
        and re.fullmatch(r"/[A-Za-z0-9_\-./%]*", path) is not None and not path.startswith(("/api/", "/auth/"))
    )


# iPhone's location permission when it's off. OwnTracks sends the name; Apple's numbers are accepted too.
_LOCATION_OFF = (1, 2, "kCLAuthorizationStatusRestricted", "kCLAuthorizationStatusDenied")


def _location_off(m: dict[str, Any], p: dict[str, Any]) -> bool:
    """The iPhone said location is turned off, and no newer position has come in since.

    OwnTracks only sends its status when asked, so it never tells us location is back on: a position
    recorded after the status does.
    """
    ds = m.get("device_status")
    ios = ds.get("iOS") if isinstance(ds, dict) else None
    if not isinstance(ios, dict) or ios.get("locationManagerAuthorizationStatus") not in _LOCATION_OFF:
        return False
    return p["tst"] <= m.get("device_status_at", 0)


def _invite_hook_id(token: str) -> str:
    return f"fljoin_{token}"


def _initials(name: str) -> str:
    parts = [w for w in re.split(r"\s+", name.strip()) if w]
    if not parts:
        return "FL"
    if len(parts) == 1:
        return parts[0][:2].upper()
    return (parts[0][0] + parts[-1][0]).upper()


def _meters(a: dict[str, Any], b: dict[str, Any]) -> float:
    lat1, lon1, lat2, lon2 = map(math.radians, (a["lat"], a["lon"], b["lat"], b["lon"]))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 12_742_000 * math.asin(math.sqrt(h))


def _seen(st: State) -> float | None:
    """When the tracker saw them there: Google Maps says so in last_seen, which can be a while ago."""
    seen = st.attributes.get("last_seen")
    if isinstance(seen, str):
        seen = dt_util.parse_datetime(seen)
    if seen is not None and getattr(seen, "tzinfo", None):
        return seen.timestamp()
    return st.last_updated.timestamp() if st.last_updated else None


def _num(v: Any) -> float | None:
    try:
        return None if v is None else float(v)
    except (TypeError, ValueError):
        return None


def _kmh_between(recent: Any, tst: float, lat: float | None, lon: float | None) -> float | None:
    """Speed in km/h from the previous stored fix, or None when it can't be told reliably."""
    if not recent or lat is None or lon is None:
        return None
    q = recent[-1]
    if q.get("lat") is None or q.get("lon") is None:
        return None
    dt = tst - q["tst"]
    if dt < 10 or dt > 15 * 60:
        return None  # too close together for GPS noise to average out, or too far apart to mean anything
    r = math.radians
    a = math.sin(r(lat - q["lat"]) / 2) ** 2 + math.cos(r(q["lat"])) * math.cos(r(lat)) * math.sin(r(lon - q["lon"]) / 2) ** 2
    km = 2 * 6371.0 * math.asin(min(1.0, math.sqrt(a)))
    if km < 0.03:
        return 0.0
    kmh = km / (dt / 3600)
    return round(kmh, 1) if kmh < 300 else None


def _int(v: Any) -> int | None:
    try:
        return None if v is None else int(v)
    except (TypeError, ValueError):
        return None


def escape(s: str) -> str:
    return html.escape(s, quote=True)
