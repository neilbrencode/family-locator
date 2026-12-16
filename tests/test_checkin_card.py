"""Check-ins in the card: what the Check in box suggests, the timeline order, and the ?member= link.

The helpers are cut out of family-locator.js and run in node, like tests/test_v082.py does.
"""

from __future__ import annotations

import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

CARD = Path(__file__).parents[1] / "custom_components/family_locator/frontend/family-locator.js"

pytestmark = pytest.mark.skipif(not shutil.which("node"), reason="needs node")


def _run(body: str):
    src = CARD.read_text(encoding="utf-8")
    helpers = re.search(
        r"/\* -+ check-ins: pure helpers.*?\*/\n(.*?)\n\s*/\* -+ end of check-in helpers", src, re.S
    ).group(1)
    out = subprocess.run(["node", "-e", helpers + "\nconsole.log(JSON.stringify((() => {" + body + "})()));"],
                         capture_output=True, text=True, check=True).stdout
    return json.loads(out)


NOW = 1_800_000_000_000  # ms


def test_suggests_the_place_then_the_street_and_never_a_placeholder():
    r = _run(f"""
      const now = {NOW}, last = {{ tst: now / 1000 - 60, lat: 1, lon: 2 }};
      return [
        checkinSuggest(last, "Grandma's", {{ short: '12 High St' }}, now),
        checkinSuggest(last, '', {{ short: '12 High St', addr: '12 High St, Town' }}, now),
        checkinSuggest(last, '', {{ short: '', addr: 'Town' }}, now),
        checkinSuggest(last, '', null, now),          // address not looked up yet: empty, not "Looking up…"
        checkinSuggest(last, '', undefined, now),
      ];
    """)
    assert r == [
        {"text": "Grandma's", "stale": False},
        {"text": "12 High St", "stale": False},
        {"text": "Town", "stale": False},
        {"text": "", "stale": False},
        {"text": "", "stale": False},
    ]


def test_old_or_future_location_suggests_nothing():
    r = _run(f"""
      const now = {NOW};
      return [
        checkinSuggest({{ tst: now / 1000 - 901 }}, "Grandma's", null, now),
        checkinSuggest({{ tst: now / 1000 - 899 }}, "Grandma's", null, now),
        checkinSuggest({{ tst: now / 1000 + 180 }}, "Grandma's", null, now),
        checkinSuggest(null, "Grandma's", null, now),
      ];
    """)
    assert r == [
        {"text": "", "stale": True},
        {"text": "Grandma's", "stale": False},
        {"text": "", "stale": True},
        {"text": "", "stale": True},
    ]


def test_timeline_puts_check_ins_between_trips_newest_first():
    r = _run("""
      const trips = [{ t0: 5000e3 }, { t0: 1000e3 }];            // newest first, ms
      const cis = [{ tst: 3000, id: 1 }, { tst: 6000, id: 2 }];   // seconds
      return mergeTimeline(trips, cis).map((x) => x.kind + ':' + x.t);
    """)
    assert r == ["checkin:6000000", "trip:5000000", "checkin:3000000", "trip:1000000"]


def test_check_ins_in_the_same_second_newest_first():
    assert _run("return mergeTimeline([], [{ tst: 10, id: 1 }, { tst: 10, id: 2 }]).map((x) => x.ci.id);") == [2, 1]


def test_member_finds_its_map_entry():
    r = _run("""
      const states = {
        'person.ann': { attributes: { device_trackers: ['device_tracker.family_locator_ann'] } },
        'person.bob': { attributes: { device_trackers: ['device_tracker.bob_phone', 'device_tracker.family_locator_bob_2'] } },
        'device_tracker.family_locator_sam_2': { attributes: {} },
      };
      const persons = ['person.ann', 'person.bob', 'device_tracker.family_locator_sam_2'];
      return [
        pidForMember({ id: 'ann', person: 'person.ann' }, 'device_tracker.family_locator_ann', persons, states),
        pidForMember({ id: 'bob', person: null }, 'device_tracker.family_locator_bob_2', persons, states),   // person uses the _2 tracker
        pidForMember({ id: 'sam', person: null }, 'device_tracker.family_locator_sam_2', persons, states),   // tracker shown on its own
        pidForMember({ id: 'ann', person: 'person.ann' }, 'device_tracker.family_locator_ann', ['person.bob'], states),  // hidden from this login
        pidForMember(undefined, 'x', persons, states),
        memberMatches({ id: 'bob', person: null }, 'device_tracker.family_locator_bob_2', 'person.bob', states),
        memberMatches({ id: 'bob', person: null }, 'device_tracker.family_locator_bob_2', 'person.ann', states),
        // Ann is linked to person.ann; person.bob listing her tracker too doesn't put her check-ins on Bob's page.
        memberMatches({ id: 'ann', person: 'person.ann' }, 'device_tracker.family_locator_ann', 'person.bob',
          Object.assign({}, states, { 'person.bob': { attributes: { device_trackers: ['device_tracker.family_locator_ann'] } } })),
      ];
    """)
    assert r == ["person.ann", "person.bob", "device_tracker.family_locator_sam_2", None, None, True, False, False]


def test_save_as_a_place_is_greyed_out_for_existing_places():
    r = _run("""
      const zones = ['Home', "Grandma's", 'Town'];
      return [
        saveAsPlaceBlock('Home', 'Home', zones, false),          // the place you're at
        saveAsPlaceBlock(' home ', 'Home', zones, false),        // same name, any case or spacing
        saveAsPlaceBlock("grandma's", 'Town', zones, false),     // another saved place's name
        saveAsPlaceBlock('Football', 'Town', zones, false),      // a new place inside a big one: allowed
        saveAsPlaceBlock('   ', null, zones, false),
        saveAsPlaceBlock('Football', null, zones, true),         // old location
      ];
    """)
    assert r == ["here", "here", "taken", "", "empty", "stale"]


def test_timeline_with_only_check_ins():
    assert _run("return mergeTimeline([], [{ tst: 10, id: 1 }]).map((x) => x.kind);") == ["checkin"]


def test_member_link_is_read_and_checked():
    r = _run("""
      return [urlMember('?member=jo'), urlMember('?person=jo'), urlMember('?member=../x'),
              urlMember('?member=sam_2&checkin=1'), urlMember('')];
    """)
    assert r == ["jo", None, None, "sam_2", None]


def test_member_link_beats_focus_and_person():
    """Who the card opens on: ?member= first, then the card's focus option, ?person=, then Open on."""
    r = _run("""
      return [
        openWanted('person.alex', '?member=jo', 'leo'),
        openWanted('person.alex', '?person=jo', 'leo'),
        openWanted(null, '?person=jo', 'leo'),
        openWanted(null, '', 'leo'),
        openWanted(null, '', 'everyone'),
        openWanted('alex', '?member=../x', null),
      ];
    """)
    assert r == [
        {"member": "jo", "person": None},
        {"member": None, "person": "person.alex"},
        {"member": None, "person": "person.jo"},
        {"member": None, "person": "person.leo"},
        {"member": None, "person": None},
        {"member": None, "person": "person.alex"},
    ]
