"""A new person never gets the id (and so the history) of someone removed with "keep history"."""

from __future__ import annotations

import asyncio
import time

from pytest_homeassistant_custom_component.common import MockConfigEntry

from homeassistant.core import HomeAssistant

from custom_components.family_locator.const import DOMAIN


async def _setup(hass: HomeAssistant):
    entry = MockConfigEntry(domain=DOMAIN, data={})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return hass.data[DOMAIN]


async def _point(hass: HomeAssistant, fl, mid: str, tst: int) -> None:
    await hass.async_add_executor_job(
        fl.db.add, mid, {"tst": tst, "lat": 51.5, "lon": -0.1, "received": tst, "backfilled": 0}
    )


async def test_kept_history_keeps_its_id(hass: HomeAssistant) -> None:
    fl = await _setup(hass)
    sam = await fl.async_add_member("Sam")
    await _point(hass, fl, sam["id"], int(time.time()))
    await fl.async_remove_member(sam["id"], delete_history=False)

    new = await fl.async_add_member("Sam")

    assert new["id"] == "sam_2"
    assert await hass.async_add_executor_job(fl.db.track, new["id"], 0, 2**31) == []


async def test_numbered_ids_with_kept_history_stay_taken(hass: HomeAssistant) -> None:
    fl = await _setup(hass)
    for expected in ("sam", "sam_2"):
        m = await fl.async_add_member("Sam")
        assert m["id"] == expected
        await _point(hass, fl, m["id"], int(time.time()))
        await fl.async_remove_member(m["id"], delete_history=False)
    assert (await fl.async_add_member("Sam"))["id"] == "sam_3"
    assert (await fl.async_add_member("Samantha"))["id"] == "samantha"  # a longer name isn't caught by the range


async def test_deleted_history_frees_the_id(hass: HomeAssistant) -> None:
    fl = await _setup(hass)
    sam = await fl.async_add_member("Sam")
    await _point(hass, fl, sam["id"], int(time.time()))
    await fl.async_remove_member(sam["id"], delete_history=True)

    assert (await fl.async_add_member("Sam"))["id"] == "sam"


async def test_id_is_free_again_once_its_history_is_pruned(hass: HomeAssistant) -> None:
    """Documented limit: the guarantee lasts as long as the history does."""
    fl = await _setup(hass)
    sam = await fl.async_add_member("Sam")
    await _point(hass, fl, sam["id"], int(time.time()) - 400 * 86400)
    await fl.async_remove_member(sam["id"], delete_history=False)
    await hass.async_add_executor_job(fl.db.prune, 30)

    assert (await fl.async_add_member("Sam"))["id"] == "sam"


async def test_same_name_added_twice_at_once_gets_two_ids(hass: HomeAssistant) -> None:
    fl = await _setup(hass)
    a, b = await asyncio.gather(fl.async_add_member("Sam"), fl.async_add_member("Sam"))
    assert {a["id"], b["id"]} == {"sam", "sam_2"}


async def test_id_being_removed_is_not_reused(hass: HomeAssistant) -> None:
    """An add that runs while a removal is still cleaning up must not take that id."""
    fl = await _setup(hass)
    sam = await fl.async_add_member("Sam")
    gate, entered = asyncio.Event(), asyncio.Event()
    real = fl._delete_cloudhook

    async def slow_cloudhook(webhook_id: str) -> None:
        entered.set()
        await gate.wait()
        await real(webhook_id)

    fl._delete_cloudhook = slow_cloudhook
    removing = hass.async_create_task(fl.async_remove_member(sam["id"]))
    await entered.wait()  # the member is popped, cleanup is paused

    new = await fl.async_add_member("Sam")
    gate.set()
    await removing

    assert new["id"] == "sam_2"
    assert "sam_2" in fl.members
