"""Websocket commands used by the Family Locator map card."""

from __future__ import annotations

import time
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback

from . import access, checkin
from .const import CONF_SPEEDING_MPH, DOMAIN, INVITE_HOURS, SOURCE_FINDMY, SOURCE_OWNTRACKS, WATCH_DEFAULT_MINUTES


def _fl(hass: HomeAssistant):
    return hass.data.get(DOMAIN)


@callback
def async_register_websocket(hass: HomeAssistant) -> None:
    for cmd in (
        ws_members, ws_track, ws_driving, ws_add, ws_update, ws_remove, ws_invite, ws_revoke, ws_watch,
        ws_access_list, ws_access_set, ws_hidden_set, ws_things_set, ws_sources, ws_set_source, ws_findmy_link, ws_findmy_stop,
        ws_settings_set, ws_places_set, ws_checkin, ws_checkins, ws_checkin_subs,
    ):
        websocket_api.async_register_command(hass, cmd)


def _not_ready(connection, msg) -> None:
    connection.send_error(msg["id"], "not_ready", "Family Locator is not set up")


def _not_allowed(connection, msg) -> None:
    connection.send_error(msg["id"], websocket_api.ERR_UNAUTHORIZED, "Your login isn't allowed to do that")


@websocket_api.websocket_command({vol.Required("type"): "family_locator/members", vol.Optional("page"): str})
@callback
def ws_members(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    fl = _fl(hass)
    if fl is None:
        return _not_ready(connection, msg)
    user = connection.user
    if msg.get("page") and user and user.is_admin:
        # Where the card is, so a tapped notification (crash alert, Find My, OwnTracks stopped) opens it.
        hass.async_create_task(fl.async_set_card_page(msg["page"]))
    connection.send_result(msg["id"], {
        "members": [fl.member_info(mid) for mid in fl.members if access.can_see(fl, user, mid)],
        "now": int(time.time()),
        "admin": bool(user and user.is_admin),
        "me": access.perms_for(fl, user),
        "hidden": sorted(fl.data.get("hidden", [])),
        "things": fl.data.get("things", []),
        "places": fl.data.get("places", {}),
        "settings": {"speeding_mph": round(fl.speeding_mph)},
        "my_phones": fl.notify_services_for(connection.user.id if connection.user else None),
        **_checkin_info(fl, user),
    })


def _checkin_info(fl, user) -> dict[str, Any]:
    """What the card needs for check-ins: who this login can check in, its "Get check-ins" choice and
    phones, and the newest check-in of each person whose history it may see (to know when to refresh)."""
    uid = user.id if user else None
    return {
        "checkin_members": checkin.owned_members(fl, user),
        "checkin_sub": fl.data.get("checkin_subs", {}).get(uid) if uid else None,
        "checkin_phones": checkin.owned_phones(fl, uid),
        "checkin_last": {
            mid: cid for mid, cid in fl.checkin_last.items()
            if mid in fl.members and access.can_history(fl, user, mid)
        },
    }


def _refused(connection, msg, err: checkin.Refused) -> None:
    connection.send_error(msg["id"], err.code, str(err))


def _active(connection) -> bool:
    return connection.user is not None and connection.user.is_active


@websocket_api.websocket_command({
    vol.Required("type"): "family_locator/checkin",
    vol.Optional("member"): str,
    vol.Optional("place"): vol.Any(None, str),
    vol.Optional("place_auto", default=False): bool,
    vol.Optional("shown"): vol.Any(None, {
        vol.Required("tst"): vol.Coerce(float),
        vol.Required("lat"): vol.Coerce(float),
        vol.Required("lon"): vol.Coerce(float),
    }),
})
@websocket_api.async_response
async def ws_checkin(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    fl = _fl(hass)
    if fl is None:
        return _not_ready(connection, msg)
    if not _active(connection):
        return _not_allowed(connection, msg)
    try:
        result = await checkin.async_check_in(
            fl, connection.user, msg.get("member"), msg.get("place"), msg["place_auto"], msg.get("shown")
        )
    except checkin.Refused as err:
        return _refused(connection, msg, err)
    connection.send_result(msg["id"], result)


@websocket_api.websocket_command({
    vol.Required("type"): "family_locator/checkins",
    vol.Required("member"): str,
    vol.Required("start"): vol.Coerce(int),
    vol.Optional("end"): vol.Coerce(int),
    vol.Optional("after"): vol.All([vol.Coerce(int)], vol.Length(min=2, max=2)),
})
@websocket_api.async_response
async def ws_checkins(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """A person's check-ins, oldest first, a page at a time (same permission as their trips)."""
    fl = _fl(hass)
    if fl is None or msg["member"] not in fl.members:
        return connection.send_error(msg["id"], "not_found", "Unknown member")
    if not _active(connection) or not access.can_history(fl, connection.user, msg["member"]):
        return _not_allowed(connection, msg)
    end = msg.get("end") or int(time.time()) + 60
    after = tuple(msg["after"]) if msg.get("after") else None
    rows = await hass.async_add_executor_job(
        fl.db.checkins_page, msg["member"], msg["start"], end, after, checkin.PAGE + 1
    )
    more = len(rows) > checkin.PAGE
    rows = rows[:checkin.PAGE]
    connection.send_result(msg["id"], {
        "items": rows,
        "next": [rows[-1]["tst"], rows[-1]["id"]] if more else None,
    })


@websocket_api.websocket_command({
    vol.Required("type"): "family_locator/checkin_subs",
    vol.Required("phones"): [str],
    vol.Optional("page", default=""): str,
})
@websocket_api.async_response
async def ws_checkin_subs(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Turn "Get check-ins" on for some of this login's phones, or off with an empty list."""
    fl = _fl(hass)
    if fl is None:
        return _not_ready(connection, msg)
    if not _active(connection):
        return _not_allowed(connection, msg)
    try:
        sub = await checkin.async_set_subscription(fl, connection.user, msg["phones"], msg["page"])
    except checkin.Refused as err:
        return _refused(connection, msg, err)
    connection.send_result(msg["id"], sub)


@websocket_api.websocket_command({
    vol.Required("type"): "family_locator/track",
    vol.Required("member"): str,
    vol.Required("start"): vol.Coerce(int),
    vol.Optional("end"): vol.Coerce(int),
})
@websocket_api.async_response
async def ws_track(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    fl = _fl(hass)
    if fl is None or msg["member"] not in fl.members:
        return connection.send_error(msg["id"], "not_found", "Unknown member")
    if not access.can_history(fl, connection.user, msg["member"]):
        return _not_allowed(connection, msg)
    end = msg.get("end") or int(time.time()) + 60
    rows = await hass.async_add_executor_job(fl.db.track, msg["member"], msg["start"], end, TRACK_PAGE + 1)
    more = len(rows) > TRACK_PAGE
    rows = rows[:TRACK_PAGE]
    connection.send_result(msg["id"], {
        "fields": ["tst", "lat", "lon", "acc", "vel", "alt", "cog", "batt", "bs", "conn", "trig", "received", "backfilled"],
        "points": rows,
        # A long range comes in pages, oldest first: ask again from next_start for the rest (#68).
        "more": more,
        "next_start": int(rows[-1][0]) + 1 if more else None,
    })


TRACK_PAGE = 20000  # points per page of family_locator/track


@websocket_api.websocket_command({
    vol.Required("type"): "family_locator/driving_report",
    vol.Required("member"): str,
    vol.Optional("weeks", default=4): vol.All(vol.Coerce(int), vol.Range(1, 12)),
})
@websocket_api.async_response
async def ws_driving(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Weekly driving report: totals, drives and events per week (see driving.py).

    Built from location history, so it follows the same permission as the trip history.
    """
    fl = _fl(hass)
    if fl is None or msg["member"] not in fl.members:
        return connection.send_error(msg["id"], "not_found", "Unknown member")
    if not access.can_history(fl, connection.user, msg["member"]):
        return _not_allowed(connection, msg)
    connection.send_result(msg["id"], await fl.async_driving_report(msg["member"], msg["weeks"]))


@websocket_api.websocket_command({
    vol.Required("type"): "family_locator/add",
    vol.Required("name"): vol.All(str, vol.Length(min=1, max=60)),
    vol.Optional("kid", default=False): bool,
    vol.Optional("person"): vol.Any(str, None),
    vol.Optional("hours", default=INVITE_HOURS): vol.All(vol.Coerce(int), vol.Range(1, 168)),
    vol.Optional("source", default=SOURCE_OWNTRACKS): str,
    vol.Optional("findmy_backup", default=False): bool,
})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_add(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    fl = _fl(hass)
    if fl is None:
        return _not_ready(connection, msg)
    src = msg["source"]
    m = await fl.async_add_member(msg["name"], msg["kid"], msg.get("person"))
    if src == SOURCE_OWNTRACKS:
        inv = await fl.async_create_invite(m["id"], msg["hours"], findmy_backup=msg["findmy_backup"])
        return connection.send_result(msg["id"], {"member": fl.member_info(m["id"]), "invite": inv})
    if src == SOURCE_FINDMY:
        # Find My only: their setup link is just the Apple sign-in, done by them.
        link = await fl.findmy.async_create_link(m["id"], "only", msg["hours"])
        await fl.async_set_source(m["id"], SOURCE_FINDMY)
        return connection.send_result(msg["id"], {"member": fl.member_info(m["id"]), "invite": link})
    # Located by a tracker Home Assistant already has: no OwnTracks setup link.
    cand = {c["id"]: c for c in fl.source_candidates(m["id"])}
    if src not in cand or cand[src].get("in_use_by"):
        await fl.async_remove_member(m["id"])
        return connection.send_error(
            msg["id"], "bad_source",
            "That tracker isn't one of this person's, or it already locates someone else",
        )
    await fl.async_set_source(m["id"], src)
    connection.send_result(msg["id"], {"member": fl.member_info(m["id"]), "invite": None})


@websocket_api.websocket_command({
    vol.Required("type"): "family_locator/update",
    vol.Required("member"): str,
    vol.Optional("name"): str,
    vol.Optional("kid"): bool,
    vol.Optional("person"): vol.Any(str, None),
})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_update(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    fl = _fl(hass)
    if fl is None or msg["member"] not in fl.members:
        return connection.send_error(msg["id"], "not_found", "Unknown member")
    await fl.async_update_member(msg["member"], name=msg.get("name"), kid=msg.get("kid"), person=msg.get("person"))
    connection.send_result(msg["id"], fl.member_info(msg["member"]))


@websocket_api.websocket_command({
    vol.Required("type"): "family_locator/remove",
    vol.Required("member"): str,
    vol.Optional("delete_history", default=True): bool,
})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_remove(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    fl = _fl(hass)
    if fl is None or msg["member"] not in fl.members:
        return connection.send_error(msg["id"], "not_found", "Unknown member")
    await fl.async_remove_member(msg["member"], msg["delete_history"])
    connection.send_result(msg["id"], {"removed": msg["member"]})


@websocket_api.websocket_command({
    vol.Required("type"): "family_locator/invite",
    vol.Required("member"): str,
    vol.Optional("hours", default=INVITE_HOURS): vol.All(vol.Coerce(int), vol.Range(1, 168)),
})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_invite(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    fl = _fl(hass)
    if fl is None or msg["member"] not in fl.members:
        return connection.send_error(msg["id"], "not_found", "Unknown member")
    connection.send_result(msg["id"], await fl.async_create_invite(msg["member"], msg["hours"]))


@websocket_api.websocket_command({vol.Required("type"): "family_locator/revoke", vol.Required("member"): str})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_revoke(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    fl = _fl(hass)
    if fl is None or msg["member"] not in fl.members:
        return connection.send_error(msg["id"], "not_found", "Unknown member")
    await fl.async_revoke_invites(msg["member"])
    connection.send_result(msg["id"], {"revoked": msg["member"]})


@websocket_api.websocket_command({
    vol.Required("type"): "family_locator/watch",
    vol.Required("member"): str,
    vol.Optional("minutes", default=WATCH_DEFAULT_MINUTES): vol.All(vol.Coerce(int), vol.Range(1, 240)),
})
@callback
def ws_watch(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    fl = _fl(hass)
    if fl is None or msg["member"] not in fl.members:
        return connection.send_error(msg["id"], "not_found", "Unknown member")
    if not access.can_watch(fl, connection.user, msg["member"]):
        return _not_allowed(connection, msg)
    fl.watch(msg["member"], msg["minutes"])
    connection.send_result(msg["id"], fl.member_info(msg["member"]))


@websocket_api.websocket_command({vol.Required("type"): "family_locator/access/list"})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_access_list(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    fl = _fl(hass)
    if fl is None:
        return _not_ready(connection, msg)
    connection.send_result(msg["id"], {"logins": await access.async_list_logins(fl)})


@websocket_api.websocket_command({
    vol.Required("type"): "family_locator/access/set",
    vol.Required("user_id"): str,
    vol.Required("see"): vol.Any("all", [str]),
    vol.Required("history"): vol.In(access.HISTORY_CHOICES),
    vol.Required("live"): bool,
})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_access_set(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    fl = _fl(hass)
    if fl is None:
        return _not_ready(connection, msg)
    user = await hass.auth.async_get_user(msg["user_id"])
    if user is None or user.system_generated:
        return connection.send_error(msg["id"], "not_found", "Unknown login")
    perms = access.clean({"see": msg["see"], "history": msg["history"], "live": msg["live"]})
    fl.data.setdefault("access", {})[user.id] = perms
    await fl.async_save()
    connection.send_result(msg["id"], {"user_id": user.id, "perms": perms})


@websocket_api.websocket_command({
    vol.Required("type"): "family_locator/hidden/set",
    vol.Required("entity_id"): vol.Match(r"^(person|device_tracker)\.[a-z0-9_]+$"),
    vol.Required("hidden"): bool,
})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_hidden_set(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Hide someone from the map for everyone (service logins like mqtt, old people)."""
    fl = _fl(hass)
    if fl is None:
        return _not_ready(connection, msg)
    hidden = set(fl.data.get("hidden", []))
    if msg["hidden"]:
        hidden.add(msg["entity_id"])
    else:
        hidden.discard(msg["entity_id"])
    fl.data["hidden"] = sorted(hidden)
    await fl.async_save()
    connection.send_result(msg["id"], {"hidden": fl.data["hidden"]})


THING_KINDS = ("car", "keys", "bag", "pet", "bike", "tag")


@websocket_api.websocket_command({
    vol.Required("type"): "family_locator/things/set",
    vol.Required("things"): [vol.Schema({
        vol.Required("entity_id"): vol.Match(r"^device_tracker\.[a-z0-9_]+$"),
        vol.Required("name"): vol.All(str, vol.Length(min=1, max=40)),
        vol.Optional("kind", default="tag"): vol.In(THING_KINDS),
    })],
})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_things_set(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Tags and trackers on the family map: a Tile on the keys, an AirTag in a bag, the car (#15, #25)."""
    fl = _fl(hass)
    if fl is None:
        return _not_ready(connection, msg)
    seen, out = set(), []
    for t in msg["things"]:
        if t["entity_id"] in seen:
            continue
        seen.add(t["entity_id"])
        out.append({"entity_id": t["entity_id"], "name": t["name"].strip(), "kind": t.get("kind", "tag")})
    fl.data["things"] = out
    await fl.async_save()
    connection.send_result(msg["id"], {"things": out})


# Per-person location source. Idea from Family Map by woody4165 (github.com/VicB3C/family-map).
@websocket_api.websocket_command({vol.Required("type"): "family_locator/sources", vol.Required("member"): str})
@websocket_api.require_admin
@callback
def ws_sources(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    fl = _fl(hass)
    if fl is None:
        return _not_ready(connection, msg)
    if msg["member"] not in fl.members:
        return connection.send_error(msg["id"], "not_found", "Unknown member")
    m = fl.members[msg["member"]]
    connection.send_result(msg["id"], {
        "current": fl.source_of(m), "person": m.get("person"), "sources": fl.source_candidates(msg["member"]),
    })


@websocket_api.websocket_command({
    vol.Required("type"): "family_locator/set_source",
    vol.Required("member"): str,
    vol.Required("source"): str,
})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_set_source(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    fl = _fl(hass)
    if fl is None:
        return _not_ready(connection, msg)
    mid, src = msg["member"], msg["source"]
    if mid not in fl.members:
        return connection.send_error(msg["id"], "not_found", "Unknown member")
    if src == SOURCE_FINDMY:
        if not (fl.members[mid].get("findmy") or {}).get("state") == "ok":
            return connection.send_error(msg["id"], "findmy_not_set_up", "Send them a Find My setup link first")
    elif src != SOURCE_OWNTRACKS:
        cand = {c["id"]: c for c in fl.source_candidates(mid)}
        if src not in cand:
            return connection.send_error(msg["id"], "bad_source", "That tracker isn't one of this person's trackers")
        if cand[src].get("in_use_by"):
            return connection.send_error(msg["id"], "source_in_use", "That tracker already locates someone else")
    await fl.async_set_source(mid, src)
    connection.send_result(msg["id"], fl.member_info(mid))


# Find My for iPhones: the person signs in to Apple themselves, on their own setup link.
@websocket_api.websocket_command({
    vol.Required("type"): "family_locator/findmy_link",
    vol.Required("member"): str,
    vol.Optional("mode", default="backup"): vol.In(["backup", "only"]),
    vol.Optional("hours", default=INVITE_HOURS): vol.All(vol.Coerce(int), vol.Range(1, 168)),
})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_findmy_link(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    fl = _fl(hass)
    if fl is None:
        return _not_ready(connection, msg)
    if msg["member"] not in fl.members:
        return connection.send_error(msg["id"], "not_found", "Unknown member")
    connection.send_result(msg["id"], await fl.findmy.async_create_link(msg["member"], msg["mode"], msg["hours"]))


@websocket_api.websocket_command({vol.Required("type"): "family_locator/findmy_stop", vol.Required("member"): str})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_findmy_stop(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    fl = _fl(hass)
    if fl is None:
        return _not_ready(connection, msg)
    if msg["member"] not in fl.members:
        return connection.send_error(msg["id"], "not_found", "Unknown member")
    await fl.findmy.async_stop(msg["member"])
    connection.send_result(msg["id"], fl.member_info(msg["member"]))


@websocket_api.websocket_command({
    vol.Required("type"): "family_locator/settings/set",
    vol.Required("speeding_mph"): vol.All(vol.Coerce(int), vol.Range(min=30, max=120)),
})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_settings_set(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Family-wide settings an admin can change from the card. The speeding speed is read live by the
    driving report and the driving alerts, so it takes effect without restarting the integration."""
    fl = _fl(hass)
    if fl is None:
        return _not_ready(connection, msg)
    opts = {**fl.entry.options, CONF_SPEEDING_MPH: msg["speeding_mph"]}
    if opts != dict(fl.entry.options):
        fl.skip_reload = True
        hass.config_entries.async_update_entry(fl.entry, options=opts)
    connection.send_result(msg["id"], {"speeding_mph": round(fl.speeding_mph)})


@websocket_api.websocket_command({
    vol.Required("type"): "family_locator/places/set",
    vol.Required("zone"): vol.Match(r"^zone\.[a-z0-9_]+$"),
    vol.Optional("address", default=""): vol.All(str, vol.Length(max=200)),
})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_places_set(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """A saved place's own street address, shown instead of the looked-up one while someone is there (#65).
    An empty address goes back to the looked-up one."""
    fl = _fl(hass)
    if fl is None:
        return _not_ready(connection, msg)
    places = dict(fl.data.get("places", {}))
    addr = " ".join(msg["address"].split())
    if addr:
        places[msg["zone"]] = {**places.get(msg["zone"], {}), "address": addr}
    else:
        places.pop(msg["zone"], None)
    fl.data["places"] = places
    await fl.async_save()
    connection.send_result(msg["id"], {"places": places})
