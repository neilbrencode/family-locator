"""Check-ins: who can check in, which place is named, who gets told, and the history the card reads."""

from __future__ import annotations

import asyncio
import logging
import sqlite3
import time
from types import SimpleNamespace

import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_mock_service

from homeassistant.core import Context, HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from homeassistant.setup import async_setup_component

from custom_components.family_locator import access, checkin
from custom_components.family_locator.const import DOMAIN
from custom_components.family_locator.db import PointDB

CLIENT_ID = "https://example.com/app"
TRK = "device_tracker.family_locator_{}"
GRANDMA = (51.5000, -0.1000)  # a made-up place
ELSEWHERE = (51.6000, -0.2000)


# ---------- the family ----------
async def _setup(hass: HomeAssistant):
    assert await async_setup_component(hass, "http", {})
    entry = MockConfigEntry(domain=DOMAIN, data={})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return hass.data[DOMAIN]


def _person(hass: HomeAssistant, slug: str, user=None, trackers: list[str] | None = None) -> None:
    attrs = {"device_trackers": trackers if trackers is not None else [TRK.format(slug)], "friendly_name": slug.title()}
    if user is not None:
        attrs["user_id"] = user.id
    hass.states.async_set(f"person.{slug}", "home", attrs)


def _at(fl, mid: str, where: tuple[float, float] = GRANDMA, age: float = 60) -> None:
    fl.last[mid] = {"tst": int(time.time() - age), "lat": where[0], "lon": where[1], "acc": 10}


def _phone(hass: HomeAssistant, user, name: str, registered: bool = True):
    """A Home Assistant app on a phone, as mobile_app leaves it.

    mobile_app itself can't load in this test environment (it needs turbojpeg), so this fills in the
    two things Family Locator reads, shaped as in Home Assistant 2026.2: the config entry
    (data: user_id, webhook_id, device_name) and the notify service's registered_targets
    (service name -> webhook id), which mobile_app.util.get_notify_service looks up.
    """
    slug = name.lower().replace(" ", "_")
    svc = f"mobile_app_{slug}"
    hook = f"hook_{slug}_{user.id[:6]}"
    if not registered:
        # Home Assistant didn't give this app the service name (another app has it): no service of its own.
        MockConfigEntry(
            domain="mobile_app", title=name,
            data={"user_id": user.id, "webhook_id": hook, "device_name": name,
                  "app_data": {"push_token": "t", "push_url": "https://example.com/push"}},
        ).add_to_hass(hass)
        hass.data.setdefault("mobile_app", {}).setdefault("notify", SimpleNamespace(registered_targets={}))
        return svc, None
    MockConfigEntry(
        domain="mobile_app", title=name,
        data={"user_id": user.id, "webhook_id": hook, "device_name": name,
              "app_data": {"push_token": "t", "push_url": "https://example.com/push"}},
    ).add_to_hass(hass)
    notify = hass.data.setdefault("mobile_app", {}).setdefault("notify", SimpleNamespace(registered_targets={}))
    notify.registered_targets[svc] = hook
    return svc, async_mock_service(hass, "notify", svc)


@pytest.fixture
async def family(hass: HomeAssistant, hass_admin_user):
    """Mom is an admin. Dad and Kid are ordinary logins. Tess has no linked person: her login's person
    uses her Family Locator tracker. Nana has no login at all."""
    fl = await _setup(hass)
    dad = await hass.auth.async_create_user("Dad", group_ids=["system-users"])
    kid = await hass.auth.async_create_user("Kid", group_ids=["system-users"])
    tess = await hass.auth.async_create_user("Tess", group_ids=["system-users"])
    for name in ("Mom", "Dad", "Kid"):
        await fl.async_add_member(name, person=f"person.{name.lower()}")
    await fl.async_add_member("Tess")
    await fl.async_add_member("Nana")
    await hass.async_block_till_done()
    _person(hass, "mom", hass_admin_user)
    _person(hass, "dad", dad)
    _person(hass, "kid", kid)
    _person(hass, "tess", tess)
    hass.states.async_set("zone.grandma", "0", {
        "latitude": GRANDMA[0], "longitude": GRANDMA[1], "radius": 100, "friendly_name": "Grandma's",
    })
    for mid in ("mom", "dad", "kid", "tess", "nana"):
        _at(fl, mid)
    return SimpleNamespace(fl=fl, mom=hass_admin_user, dad=dad, kid=kid, tess=tess)


async def _ws(hass, hass_ws_client, user):
    refresh = await hass.auth.async_create_refresh_token(user, CLIENT_ID)
    return await hass_ws_client(hass, hass.auth.async_create_access_token(refresh))


async def _call(ws, **msg):
    await ws.send_json_auto_id(msg)
    return await ws.receive_json()


def _rows(fl) -> list[dict]:
    conn = sqlite3.connect(fl.db._path)
    conn.row_factory = sqlite3.Row
    out = [dict(r) for r in conn.execute("SELECT * FROM checkins ORDER BY id")]
    conn.close()
    return out


async def _subscribe(fl, user, svc, page="/family/map"):
    await checkin.async_set_subscription(fl, user, [svc], page)


# ---------- who may check in ----------
async def test_person_checks_in_at_the_place_they_are(hass, hass_ws_client, family):
    ws = await _ws(hass, hass_ws_client, family.kid)
    r = await _call(ws, type="family_locator/checkin")
    assert r["success"], r
    assert r["result"]["place"] == "Grandma's"
    assert r["result"]["stale"] is False
    assert "lat" not in r["result"]  # coordinates only go back to admins, for Save as a place
    row = _rows(family.fl)[-1]
    assert (row["member"], row["by_user"], row["place"]) == ("kid", family.kid.id, "Grandma's")


async def test_member_without_a_linked_person_belongs_to_the_login_using_their_tracker(hass, family):
    assert checkin.owned_members(family.fl, family.tess) == ["tess"]
    out = await checkin.async_check_in(family.fl, family.tess)
    assert _rows(family.fl)[-1]["member"] == "tess" and out["place"] == "Grandma's"


async def test_login_linked_to_nobody_is_told_how_to_fix_it(hass, family):
    stranger = await hass.auth.async_create_user("Visitor", group_ids=["system-users"])
    with pytest.raises(checkin.Refused, match=r"pick your Home Assistant profile for your phone in Family Locator \(Phones\)") as err:
        await checkin.async_check_in(family.fl, stranger)
    assert err.value.code == "not_linked"


async def test_login_with_two_people_must_pick(hass, family):
    fl = family.fl
    await fl.async_update_member("nana", person="person.kid")
    with pytest.raises(checkin.Refused) as err:
        await checkin.async_check_in(fl, family.kid)
    assert err.value.code == "pick"
    await checkin.async_check_in(fl, family.kid, "nana")
    assert _rows(fl)[-1]["member"] == "nana"


async def test_linked_person_wins_over_someone_else_using_the_tracker(hass, family):
    """Dad's member is linked to person.dad; Kid's person also lists Dad's tracker. Only Dad speaks for Dad."""
    _person(family.fl.hass, "kid", family.kid, trackers=[TRK.format("kid"), TRK.format("dad")])
    assert "dad" not in checkin.owned_members(family.fl, family.kid)
    with pytest.raises(checkin.Refused) as err:
        await checkin.async_check_in(family.fl, family.kid, "dad")
    assert err.value.code == "not_allowed"
    await checkin.async_check_in(family.fl, family.dad, "dad")


async def test_two_logins_using_an_unlinked_tracker_means_nobody_owns_it(hass, family):
    _person(family.fl.hass, "kid", family.kid, trackers=[TRK.format("kid"), TRK.format("tess")])
    assert checkin.owner_user_id(family.fl, "tess") is None


async def test_nobody_checks_in_someone_else_not_even_an_admin(hass, hass_ws_client, family):
    for user in (family.kid, family.mom):
        ws = await _ws(hass, hass_ws_client, user)
        r = await _call(ws, type="family_locator/checkin", member="dad")
        assert not r["success"] and r["error"]["code"] == "not_allowed"
    assert _rows(family.fl) == []


async def test_inactive_login_is_refused(hass, family):
    await hass.auth.async_update_user(family.kid, is_active=False)
    assert await checkin.async_active_user(hass, family.kid.id) is None
    with pytest.raises(checkin.Refused) as err:
        await checkin.async_check_in(family.fl, await checkin.async_active_user(hass, family.kid.id))
    assert err.value.code == "no_login"


# ---------- the action ----------
async def test_action_checks_in_whoever_ran_it(hass, family):
    await hass.services.async_call(DOMAIN, "check_in", {"place": "Football"}, blocking=True,
                                   context=Context(user_id=family.kid.id))
    row = _rows(family.fl)[-1]
    assert (row["member"], row["place"]) == ("kid", "Football")


async def test_action_without_a_login_is_refused(hass, family):
    with pytest.raises(ServiceValidationError, match="own login"):
        await hass.services.async_call(DOMAIN, "check_in", {"member": "kid"}, blocking=True)
    assert _rows(family.fl) == []


async def test_action_accepts_the_tracker_picked_in_the_ui(hass, family):
    await hass.services.async_call(DOMAIN, "check_in", {"member": TRK.format("kid")}, blocking=True,
                                   context=Context(user_id=family.kid.id))
    assert _rows(family.fl)[-1]["member"] == "kid"


async def test_action_accepts_a_renamed_tracker(hass, family):
    from homeassistant.helpers import entity_registry as er

    reg = er.async_get(hass)
    reg.async_update_entity(reg.async_get_entity_id("device_tracker", DOMAIN, f"{DOMAIN}_kid"), new_entity_id="device_tracker.kids_phone")
    await hass.async_block_till_done()
    await hass.services.async_call(DOMAIN, "check_in", {"member": "device_tracker.kids_phone"}, blocking=True,
                                   context=Context(user_id=family.kid.id))
    assert _rows(family.fl)[-1]["member"] == "kid"


async def test_script_run_by_a_person_checks_in_that_person(hass, family):
    """A dashboard button that runs a script: the script carries the login of whoever pressed it."""
    assert await async_setup_component(hass, "script", {"script": {
        "check_me_in": {"sequence": [{"action": "family_locator.check_in", "data": {"place": "School gate"}}]},
    }})
    await hass.services.async_call("script", "check_me_in", {}, blocking=True, context=Context(user_id=family.kid.id))
    await hass.async_block_till_done()
    row = _rows(family.fl)[-1]
    assert (row["member"], row["by_user"], row["place"]) == ("kid", family.kid.id, "School gate")


async def test_action_after_unload_fails_cleanly(hass, family):
    await hass.config_entries.async_unload(family.fl.entry.entry_id)
    with pytest.raises(ServiceValidationError, match="isn't set up"):
        await hass.services.async_call(DOMAIN, "check_in", {}, blocking=True, context=Context(user_id=family.kid.id))


async def test_action_works_after_reload(hass, family):
    await hass.config_entries.async_reload(family.fl.entry.entry_id)
    await hass.async_block_till_done()
    fl = hass.data[DOMAIN]
    assert fl is not family.fl
    _at(fl, "kid")
    await hass.services.async_call(DOMAIN, "check_in", {}, blocking=True, context=Context(user_id=family.kid.id))
    assert _rows(fl)[-1]["member"] == "kid"


# ---------- which place ----------
async def test_no_location_yet(hass, family):
    family.fl.last.pop("kid")
    with pytest.raises(checkin.Refused, match="no location for Kid yet") as err:
        await checkin.async_check_in(family.fl, family.kid)
    assert err.value.code == "no_location"



async def test_old_location_needs_a_typed_place(hass, family):
    fl = family.fl
    _at(fl, "kid", age=2 * 3600)
    with pytest.raises(checkin.Refused, match="2 h old") as err:
        await checkin.async_check_in(fl, family.kid)
    assert err.value.code == "stale"
    with pytest.raises(checkin.Refused):  # the untouched suggestion doesn't count as typed
        await checkin.async_check_in(fl, family.kid, place="Grandma's", place_auto=True)
    out = await checkin.async_check_in(fl, family.kid, place="Mom's")
    assert out == {"id": out["id"], "tst": out["tst"], "place": "Mom's", "stale": True}
    row = _rows(fl)[-1]
    assert row["stale"] == 1 and row["lat"] is None and row["lon"] is None and row["acc"] is None
    assert row["pos_tst"] == fl.last["kid"]["tst"]


async def test_fifteen_minutes_is_the_limit(hass, family):
    _at(family.fl, "kid", age=checkin.FRESH_S - 30)
    assert (await checkin.async_check_in(family.fl, family.kid))["stale"] is False
    _at(family.fl, "kid", age=checkin.FRESH_S + 30)
    with pytest.raises(checkin.Refused):
        await checkin.async_check_in(family.fl, family.kid)


async def test_location_from_the_future_is_not_trusted(hass, family):
    _at(family.fl, "kid", age=-180)  # phone clock three minutes ahead
    with pytest.raises(checkin.Refused, match="clock looks wrong") as err:
        await checkin.async_check_in(family.fl, family.kid)
    assert err.value.code == "stale"


async def test_zone_is_picked_as_the_card_picks_it(hass, family):
    """Passive zones don't count, and the smallest place you're in wins (family-locator.js _zoneIdAt)."""
    hass.states.async_set("zone.town", "0", {"latitude": GRANDMA[0], "longitude": GRANDMA[1], "radius": 5000, "friendly_name": "Town"})
    hass.states.async_set("zone.secret", "0", {"latitude": GRANDMA[0], "longitude": GRANDMA[1], "radius": 50,
                                               "friendly_name": "Hidden spot", "passive": True})
    assert (await checkin.async_check_in(family.fl, family.kid))["place"] == "Grandma's"
    hass.states.async_remove("zone.grandma")
    assert (await checkin.async_check_in(family.fl, family.kid))["place"] == "Town"
    hass.states.async_set("zone.home", "0", {"latitude": GRANDMA[0], "longitude": GRANDMA[1], "radius": 100, "friendly_name": "zone.home"})
    assert (await checkin.async_check_in(family.fl, family.kid))["place"] == "Home"


async def test_not_at_a_place_and_nothing_typed_says_just_checked_in(hass, family):
    _at(family.fl, "kid", where=ELSEWHERE)
    assert (await checkin.async_check_in(family.fl, family.kid))["place"] is None


async def test_moved_since_the_box_opened(hass, family):
    fl = family.fl
    shown = {"tst": fl.last["kid"]["tst"] - 120, "lat": GRANDMA[0] + 0.00108, "lon": GRANDMA[1]}  # ~120 m away
    with pytest.raises(checkin.Refused) as err:
        await checkin.async_check_in(fl, family.kid, shown=shown)
    assert err.value.code == "moved"
    shown["lat"] = GRANDMA[0] + 0.00045  # ~50 m: same place, the newer point is used
    await checkin.async_check_in(fl, family.kid, shown=shown)
    assert _rows(fl)[-1]["pos_tst"] == fl.last["kid"]["tst"]


async def test_shown_position_never_reads_an_older_point(hass, family):
    """Even someone who can't see their own history gets nothing back but their current position."""
    fl = family.fl
    fl.data["access"][family.kid.id] = {"see": "all", "history": "none", "live": False}
    old = int(time.time()) - 600
    await hass.async_add_executor_job(fl.db.add, "kid", {"tst": old, "lat": 1.0, "lon": 2.0, "received": old, "backfilled": 0})
    out = await checkin.async_check_in(fl, family.kid, shown={"tst": old, "lat": GRANDMA[0], "lon": GRANDMA[1]})
    assert "lat" not in out and "lon" not in out
    assert _rows(fl)[-1]["lat"] == GRANDMA[0]


async def test_admin_gets_the_coordinates_for_save_as_a_place(hass, family):
    out = await checkin.async_check_in(family.fl, family.mom)
    assert (out["lat"], out["lon"]) == GRANDMA


@pytest.mark.parametrize(("typed", "shown"), [
    ("<b>Mom's</b>", "<b>Mom's</b>"),            # kept as text; the card escapes it
    ("Mom's\nhouse\t ", "Mom's house"),
    ("Mo\x00m\u2028's", "Mo m 's"),
    ("Café 🏡", "Café 🏡"),
])
async def test_typed_place_is_one_clean_line(hass, family, typed, shown):
    assert (await checkin.async_check_in(family.fl, family.kid, place=typed))["place"] == shown


async def test_blank_place_uses_the_zone_and_long_place_is_refused(hass, family):
    assert (await checkin.async_check_in(family.fl, family.kid, place="   \n "))["place"] == "Grandma's"
    with pytest.raises(checkin.Refused) as err:
        await checkin.async_check_in(family.fl, family.kid, place="x" * 81)
    assert err.value.code == "too_long"
    assert (await checkin.async_check_in(family.fl, family.kid, place="x" * 80))["place"] == "x" * 80


# ---------- storage ----------
async def test_existing_points_database_gets_the_new_table(hass, tmp_path):
    path = tmp_path / "points.db"
    conn = sqlite3.connect(path)
    conn.execute("CREATE TABLE points (member TEXT NOT NULL, tst INTEGER NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL,"
                 " acc REAL, vel REAL, alt REAL, cog REAL, batt INTEGER, bs INTEGER, conn TEXT, trig TEXT,"
                 " received INTEGER NOT NULL, backfilled INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (member, tst))")
    conn.execute("INSERT INTO points (member,tst,lat,lon,received) VALUES ('sam',100,1,2,100)")
    conn.commit()
    conn.close()
    db = PointDB(str(path))
    cid = db.add_checkin("sam", {"tst": 200, "place": "Park"})
    db.close()
    db = PointDB(str(path))
    assert db.latest(("sam"))["tst"] == 100
    assert db.checkins_page("sam", 0, 300) == [{"id": cid, "tst": 200, "place": "Park", "stale": False}]
    db.close()


async def test_pages_split_inside_one_second_without_losing_any(tmp_path):
    db = PointDB(str(tmp_path / "p.db"))
    for i in range(501):
        db.add_checkin("sam", {"tst": 1000 + (i // 3), "place": str(i)})  # three to a second
    first = db.checkins_page("sam", 0, 10**6, limit=500)
    last = first[-1]
    rest = db.checkins_page("sam", 0, 10**6, after=(last["tst"], last["id"]), limit=500)
    assert len(first) == 500 and len(rest) == 1
    assert [r["place"] for r in first + rest] == [str(i) for i in range(501)]
    db.close()


async def test_prune_and_delete_cover_check_ins(tmp_path):
    db = PointDB(str(tmp_path / "p.db"))
    now = int(time.time())
    db.add_checkin("sam", {"tst": now - 40 * 86400, "place": "old"})
    db.add_checkin("sam", {"tst": now, "place": "new"})
    db.add_checkin("ali", {"tst": now, "place": "hers"})
    db.prune(30)
    assert [r["place"] for r in db.checkins_page("sam", 0, now + 1)] == ["new"]
    db.delete_member("sam")
    assert db.checkins_page("sam", 0, now + 1) == []
    assert db.member_ids("ali") == {"ali"} and db.member_ids("sam") == set()
    db.close()


# ---------- who gets told ----------
async def test_subscriber_gets_the_message_and_tapping_opens_the_person(hass, family):
    fl = family.fl
    svc, calls = _phone(hass, family.dad, "Pixel Dad")
    await _subscribe(fl, family.dad, svc, page="/family/map")
    out = await checkin.async_check_in(fl, family.kid, place="Football")
    await hass.async_block_till_done(wait_background_tasks=True)
    assert len(calls) == 1
    assert calls[0].data == {
        "title": "Family Locator",
        "message": "Kid checked in at Football",
        "data": {"tag": f"fl_checkin_{out['id']}", "channel": "Family Locator check-ins",
                 "clickAction": "/family/map?member=kid", "url": "/family/map?member=kid"},
    }


async def test_message_uses_the_linked_persons_name(hass, family):
    """A member called "JC" linked to Jo's person checks in as Jo."""
    fl = family.fl
    await fl.async_update_member("kid", name="JC")
    hass.states.async_set("person.kid", "home", {"device_trackers": [TRK.format("kid")], "friendly_name": "Jo Carter",
                                                 "user_id": family.kid.id})
    svc, calls = _phone(hass, family.dad, "Pixel Dad")
    await _subscribe(fl, family.dad, svc)
    await checkin.async_check_in(fl, family.kid, place="Mom's")
    await checkin.async_check_in(fl, family.tess, place="School")  # no linked person: the member's name
    await hass.async_block_till_done(wait_background_tasks=True)
    assert [c.data["message"] for c in calls] == ["Jo checked in at Mom's", "Tess checked in at School"]


async def test_sender_and_people_who_didnt_ask_get_nothing(hass, family):
    fl = family.fl
    kid_svc, kid_calls = _phone(hass, family.kid, "Pixel Kid")
    _dad_svc, dad_calls = _phone(hass, family.dad, "Pixel Dad")
    await _subscribe(fl, family.kid, kid_svc)
    await checkin.async_check_in(fl, family.kid)
    await hass.async_block_till_done(wait_background_tasks=True)
    assert kid_calls == [] and dad_calls == []


async def test_deleted_or_switched_off_subscriber_gets_nothing(hass, family):
    fl = family.fl
    svc, calls = _phone(hass, family.dad, "Pixel Dad")
    await _subscribe(fl, family.dad, svc)
    await hass.auth.async_update_user(family.dad, is_active=False)
    await checkin.async_check_in(fl, family.kid)
    await hass.async_block_till_done(wait_background_tasks=True)
    assert calls == []
    await hass.auth.async_remove_user(family.dad)
    await checkin.async_check_in(fl, family.kid)
    await hass.async_block_till_done(wait_background_tasks=True)
    assert calls == []


@pytest.mark.parametrize(("see", "gets"), [
    (["person.kid"], True),          # allowed through the person
    ([TRK.format("kid")], True),     # allowed through the tracker
    (["person.mom"], False),         # someone else only
])
async def test_restricted_subscriber_only_hears_about_people_they_can_see(hass, family, see, gets):
    fl = family.fl
    fl.data["access"][family.dad.id] = {"see": see, "history": "own", "live": False}
    svc, calls = _phone(hass, family.dad, "Pixel Dad")
    await _subscribe(fl, family.dad, svc)
    await checkin.async_check_in(fl, family.kid)
    await hass.async_block_till_done(wait_background_tasks=True)
    assert bool(calls) is gets


async def test_phone_home_assistant_gave_to_someone_else_is_never_used(hass, family):
    """Two apps named alike: Home Assistant gave the service name to Kid's, so Dad's isn't his to use."""
    fl = family.fl
    svc, calls = _phone(hass, family.kid, "Pixel")
    _phone(hass, family.dad, "Pixel", registered=False)
    assert checkin.owned_phones(fl, family.kid.id) == [{"svc": svc, "name": "Pixel"}]
    assert checkin.owned_phones(fl, family.dad.id) == []
    with pytest.raises(checkin.Refused) as err:
        await _subscribe(fl, family.dad, svc)
    assert err.value.code == "not_your_phone"
    fl.data["checkin_subs"][family.dad.id] = {"phones": [svc], "page": "/x"}  # saved before it changed hands
    await checkin.async_check_in(fl, family.mom)
    await hass.async_block_till_done(wait_background_tasks=True)
    assert calls == []  # Kid's phone: Kid didn't subscribe, and Dad's saved choice isn't his phone


async def test_phone_gone_when_sending_is_skipped(hass, family, caplog):
    fl = family.fl
    svc, _calls = _phone(hass, family.dad, "Pixel Dad")
    await _subscribe(fl, family.dad, svc)
    hass.services.async_remove("notify", svc)
    assert checkin.owned_phones(fl, family.dad.id) == []
    with caplog.at_level(logging.WARNING):
        await checkin.async_check_in(fl, family.kid)
        await hass.async_block_till_done(wait_background_tasks=True)
    assert "Couldn't send check-in" not in caplog.text  # skipped, not tried and failed


async def test_one_phone_failing_doesnt_stop_the_others(hass, family, caplog):
    fl = family.fl
    bad, _ = _phone(hass, family.dad, "Old Phone")

    async def broken(call):
        raise RuntimeError("push service down")

    hass.services.async_register("notify", bad, broken)
    good, calls = _phone(hass, family.mom, "Pixel Mom")
    await _subscribe(fl, family.dad, bad)
    await _subscribe(fl, family.mom, good)
    events = []
    hass.bus.async_listen(checkin.EVENT, events.append)
    with caplog.at_level(logging.WARNING):
        await checkin.async_check_in(fl, family.kid)
        await hass.async_block_till_done(wait_background_tasks=True)
    assert len(calls) == 1 and len(events) == 1 and len(_rows(fl)) == 1
    assert f"notify.{bad}" in caplog.text and "push service down" in caplog.text


async def test_database_failure_sends_nothing(hass, family, monkeypatch):
    fl = family.fl
    svc, calls = _phone(hass, family.dad, "Pixel Dad")
    await _subscribe(fl, family.dad, svc)
    events = []
    hass.bus.async_listen(checkin.EVENT, events.append)

    def boom(*_a, **_k):
        raise sqlite3.OperationalError("disk full")

    monkeypatch.setattr(fl.db, "add_checkin", boom)
    with pytest.raises(sqlite3.OperationalError):
        await checkin.async_check_in(fl, family.kid)
    await hass.async_block_till_done(wait_background_tasks=True)
    assert events == [] and calls == []


async def test_event_carries_no_coordinates_or_login(hass, family):
    events = []
    hass.bus.async_listen(checkin.EVENT, events.append)
    out = await checkin.async_check_in(family.fl, family.kid, place="Football")
    await hass.async_block_till_done()
    assert events[0].data == {"id": out["id"], "member": "kid", "name": "Kid", "place": "Football"}


# ---------- the card's commands ----------
async def test_card_learns_who_it_can_check_in_and_its_phones(hass, hass_ws_client, family):
    svc, _ = _phone(hass, family.kid, "Pixel Kid")
    ws = await _ws(hass, hass_ws_client, family.kid)
    r = (await _call(ws, type="family_locator/members"))["result"]
    assert r["checkin_members"] == ["kid"]
    assert r["checkin_phones"] == [{"svc": svc, "name": "Pixel Kid"}]
    assert r["checkin_sub"] is None
    r = await _call(ws, type="family_locator/checkin_subs", phones=[svc], page="/family/map")
    assert r["result"] == {"phones": [svc], "page": "/family/map"}
    r = await _call(ws, type="family_locator/checkin_subs", phones=[])
    assert r["success"] and family.kid.id not in family.fl.data["checkin_subs"]


async def test_subscription_needs_a_dashboard_on_this_home_assistant(hass, family):
    svc, _ = _phone(hass, family.dad, "Pixel Dad")
    for page in ("https://example.com/x", "//example.com", "/api/states", ""):
        with pytest.raises(checkin.Refused) as err:
            await checkin.async_set_subscription(family.fl, family.dad, [svc], page)
        assert err.value.code == "bad_page"
    assert family.dad.id not in family.fl.data["checkin_subs"]


async def test_subscription_that_couldnt_be_saved_is_undone(hass, family, monkeypatch):
    fl = family.fl
    svc, _ = _phone(hass, family.dad, "Pixel Dad")

    async def broken_save():
        raise OSError("disk full")

    monkeypatch.setattr(fl, "async_save", broken_save)
    with pytest.raises(OSError):
        await checkin.async_set_subscription(fl, family.dad, [svc], "/family/map")
    assert family.dad.id not in fl.data["checkin_subs"]  # turning on failed: still off
    fl.data["checkin_subs"][family.dad.id] = {"phones": [svc], "page": "/family/map"}
    with pytest.raises(OSError):
        await checkin.async_set_subscription(fl, family.dad, [], "")
    assert fl.data["checkin_subs"][family.dad.id] == {"phones": [svc], "page": "/family/map"}  # turning off failed: still on


async def test_failed_save_doesnt_undo_a_newer_change(hass, family, monkeypatch):
    """Phones changed in one browser while Stop was tapped in another: the failed save leaves Stop alone."""
    fl = family.fl
    svc, _ = _phone(hass, family.dad, "Pixel Dad")
    fl.data["checkin_subs"][family.dad.id] = {"phones": [svc], "page": "/family/map"}

    async def save_then_fail():
        fl.data["checkin_subs"].pop(family.dad.id, None)  # the other browser's Stop, saved meanwhile
        raise OSError("disk full")

    monkeypatch.setattr(fl, "async_save", save_then_fail)
    with pytest.raises(OSError):
        await checkin.async_set_subscription(fl, family.dad, [svc], "/elsewhere")
    assert family.dad.id not in fl.data["checkin_subs"]


async def test_two_failed_saves_at_once_leave_it_off(hass, family, monkeypatch):
    """Both browsers' saves fail: nothing that wasn't saved stays switched on."""
    fl = family.fl
    a, _ = _phone(hass, family.dad, "Pixel Dad")
    b, _ = _phone(hass, family.dad, "Tablet Dad")
    started = asyncio.Event()

    async def slow_fail():
        started.set()
        await asyncio.sleep(0.05)
        raise OSError("disk full")

    monkeypatch.setattr(fl, "async_save", slow_fail)
    results = await asyncio.gather(
        checkin.async_set_subscription(fl, family.dad, [a], "/x"),
        checkin.async_set_subscription(fl, family.dad, [b], "/x"),
        return_exceptions=True,
    )
    assert all(isinstance(r, OSError) for r in results)
    assert family.dad.id not in fl.data["checkin_subs"]


async def test_removed_person_takes_their_grants_with_them(hass, family):
    """A login allowed to see Nana's tracker doesn't hear about a new Nana added later."""
    fl = family.fl
    fl.data["access"][family.dad.id] = {"see": [TRK.format("nana"), "person.kid"], "history": "own", "live": False}
    await fl.async_remove_member("nana")
    assert fl.data["access"][family.dad.id]["see"] == ["person.kid"]
    nana = await fl.async_add_member("Nana")
    assert nana["id"] == "nana"
    assert not access.can_see(fl, family.dad, "nana")


async def test_history_pages_follow_on_without_losing_any(hass, hass_ws_client, family):
    fl = family.fl
    now = int(time.time())
    for i in range(checkin.PAGE + 1):
        await hass.async_add_executor_job(fl.db.add_checkin, "kid", {"tst": now - 1000 + i // 3, "place": str(i)})
    ws = await _ws(hass, hass_ws_client, family.kid)
    first = (await _call(ws, type="family_locator/checkins", member="kid", start=0))["result"]
    assert len(first["items"]) == checkin.PAGE and first["next"] == [first["items"][-1]["tst"], first["items"][-1]["id"]]
    rest = (await _call(ws, type="family_locator/checkins", member="kid", start=0, after=first["next"]))["result"]
    assert rest["next"] is None
    assert [c["place"] for c in first["items"] + rest["items"]] == [str(i) for i in range(checkin.PAGE + 1)]


async def test_history_follows_trip_permission_and_hides_the_login(hass, hass_ws_client, family):
    fl = family.fl
    await checkin.async_check_in(fl, family.dad, place="Work")
    await checkin.async_check_in(fl, family.kid, place="Football")
    ws = await _ws(hass, hass_ws_client, family.kid)  # a new login: own trips only
    r = await _call(ws, type="family_locator/checkins", member="kid", start=0)
    assert r["success"]
    assert [set(i) for i in r["result"]["items"]] == [{"id", "tst", "place", "stale"}]
    assert r["result"]["next"] is None
    r = await _call(ws, type="family_locator/checkins", member="dad", start=0)
    assert not r["success"]
    last = (await _call(ws, type="family_locator/members"))["result"]["checkin_last"]
    assert set(last) == {"kid"}


async def test_removed_person_with_kept_history_is_not_readable(hass, hass_ws_client, family):
    fl = family.fl
    await checkin.async_check_in(fl, family.dad, place="Work")
    await fl.async_remove_member("dad", delete_history=False)
    ws = await _ws(hass, hass_ws_client, family.mom)
    r = await _call(ws, type="family_locator/checkins", member="dad", start=0)
    assert not r["success"] and r["error"]["code"] == "not_found"


async def test_get_check_ins_survives_a_restart(hass, family):
    svc, _ = _phone(hass, family.dad, "Pixel Dad")
    await _subscribe(family.fl, family.dad, svc)
    await hass.config_entries.async_reload(family.fl.entry.entry_id)
    await hass.async_block_till_done()
    assert hass.data[DOMAIN].data["checkin_subs"] == {family.dad.id: {"phones": [svc], "page": "/family/map"}}
