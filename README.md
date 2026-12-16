# Family Locator for Home Assistant

<p align="center">
  <a href="https://github.com/hurrell87/family-locator/releases/latest"><img src="https://img.shields.io/github/v/release/hurrell87/family-locator?style=for-the-badge&label=Latest" alt="Latest release"></a>
  <a href="https://www.paypal.me/sjock2006"><img src="https://img.shields.io/badge/Support%20on-PayPal-00457C?style=for-the-badge&logo=paypal&logoColor=white" alt="Support on PayPal"></a>
</p>
<p align="center"><sub>Family Locator is free. If it helps your family, a small tip keeps it going. Thank you! 🙏</sub></p>

**A private family locator that runs on your own Home Assistant.** See where everyone is, follow a drive live, look back at trips, get alerts when someone arrives or leaves, and get an "Are you OK?" check after a sudden stop. Your family's locations are end-to-end encrypted and stored only in your home. There's no Family Locator company, account or subscription.

Free and open source. Works with **iPhone and Android** through the free [OwnTracks](https://owntracks.org) app.

**Setting up, or something not working?** The **[troubleshooting and setup guide](docs/troubleshooting.md)** covers setup links, phones that stop reporting, jumpy locations, alerts, iPhone Find My, units and language.

<p align="center">
  <img src="images/hero.jpg" width="49%" alt="Family Locator overview">
  <img src="images/security.jpg" width="49%" alt="Family Locator security">
</p>

<p align="center">
  <a href="images/family-locator-demo.mp4"><img src="images/demo-preview.gif" width="80%" alt="Family Locator demo video"></a><br>
  <sub>▶ <a href="images/family-locator-demo.mp4">Watch the 1-minute demo</a> · <a href="images/family-locator-demo-vertical.mp4">vertical version for phones</a></sub>
</p>

> The family, town and map in every screenshot and video are made up for the demo.

---

## What it does

| | |
|---|---|
| 📍 **Live family map** | Everyone on one map (street, satellite or 3D) with their place, speed and phone battery. Each pin shows their status, like "Driving · 45 mph" or "School · 20 min". |
| 🚗 **Driving and walking** | Shows "Driving" or "Walking" while someone is moving, then the place name when they arrive. Stop-and-go traffic stays "Driving" instead of flipping to Walking and Stopped. |
| 🛣️ **Real drive time home** | Distance and time home **by road**, never a straight line. |
| 🧭 **Trips** | Every trip is logged with start, end, miles, time, average and top speed. Trip lines follow the real roads. |
| 🌲 **Off-road aware** | Leave the road on an ATV or a trail and the line follows exactly where you went instead of jumping to the nearest road. |
| 📶 **No-signal gaps filled in** | The phone saves its path while it has no signal and sends it later. The map draws that stretch as a dotted line. |
| 🪫 **"No signal" vs "Phone dead"** | If a phone goes quiet, Family Locator checks on it. It tells you whether the phone lost signal or the battery died, using the last battery reading. |
| 🔔 **Smart alerts** | "Tell me when Mia gets home", "when Grandma leaves her house", or "if Leo isn't at school by 8:00 on weekdays". Alerts skip weeks when that person is somewhere else. |
| 🆘 **Crash check** | After a sudden stop from driving speed, the phone sounds an alarm and asks "Are you OK?". If nobody answers in 60 seconds, the family is alerted with the location. |
| 👶 **Kid accounts** | Kids are tracked but can't change settings or receive the parents' safety alerts. |
| 🔐 **Permissions per login** | Choose who each login can see, whether they see trip history, and whether they can follow someone live. |
| 🔗 **2-minute setup** | Send a one-time link. They install OwnTracks and tap Connect. |
| 🏷️ **Tags and trackers** | Car keys, a backpack or the family car on the same map: any Tile, AirTag, SmartTag or car tracker Home Assistant already sees. |
| 👣 **Retrace steps** | Turn on "Show all movement" to see every saved point as a line, walks included, for any day and time you pick. |
| ⚙️ **Your own settings** | The ⋮ menu has settings just for you (miles or kilometres, clock, language, map style, who the map opens on), a check of your family's phones, and what's new. |
| 🔒 **End-to-end encrypted** | Each location is encrypted on the phone and can only be unlocked by your Home Assistant. |

<p align="center">
  <img src="images/live.jpg" width="32%" alt="Follow a drive live">
  <img src="images/accuracy.jpg" width="32%" alt="Accurate trips">
  <img src="images/alerts.jpg" width="32%" alt="Smart alerts">
</p>
<p align="center">
  <img src="images/menu.jpg" width="32%" alt="The ⋮ menu">
  <img src="images/retrace.jpg" width="32%" alt="Retrace steps">
  <img src="images/tags.jpg" width="32%" alt="Tags and trackers">
</p>
<p align="center">
  <img src="images/crash.jpg" width="32%" alt="Crash check">
  <img src="images/findmy.jpg" width="32%" alt="iPhone Find My backup">
  <img src="images/setup.jpg" width="32%" alt="Easy setup">
</p>

## How private is it?

- **Your location history is stored only on your own Home Assistant**, in a small database in your config folder. It's deleted automatically after 90 days (you can change that). There's no Family Locator cloud or account.
- **End-to-end encryption.** Each location is encrypted on the phone (libsodium secretbox, XSalsa20-Poly1305) before it leaves. The relay in the middle (Home Assistant Cloud or Cloudflare) only passes along scrambled data it can't read.
- **The key never goes through a server.** It travels in the part of the setup link after `#`, which browsers never send anywhere. Every new setup link gets a new key.
- **No downgrades.** Once a phone sends encrypted data, unencrypted messages in its name are refused.
- **Each phone has its own secret address.** Setup links work once and expire after 24 hours. "New phone" cuts off the old phone instantly.
- **No router ports to open.** Phones reach your home over HTTPS through Home Assistant Cloud or a Cloudflare Tunnel.
- **No ads, no tracking and nothing sold.** The code is open for anyone to check.

- **What does leave your home:** to show street names, draw trips along roads and estimate drive times, the map asks free public services (OpenStreetMap Nominatim and OSRM) about coordinates, and the map tiles come from Esri and OpenFreeMap. They see the coordinates asked about, never names. Notifications go through Apple's or Google's push service, like any app notification.

The full details, including which service sees what, are in **[SECURITY.md](SECURITY.md)**.

## How accurate is it?

- **While driving:** the phone sends a GPS fix every few seconds (OwnTracks "Move" mode). Speed, heading and the trip line update live.
- **While parked:** it switches to a battery-saving mode and only reports when the phone moves.
- **Switching modes is automatic.** Leaving a saved place or picking up speed turns live tracking on. Stopping for a few minutes turns it off. When you follow someone on the map, their phone goes live for 15 minutes.
- **A `+follow` region keeps drives detailed on iPhone.** The setup link includes an OwnTracks region named `+follow` with a 100 m radius. OwnTracks re-centres it on the phone as you move, which keeps waking the app: on a test highway drive, points came about every 35 seconds instead of every 4-6 minutes. Phones set up before this need the region added by hand (a region named `+follow`, radius about 100 m).
- **Trips are matched to real roads**, except where nobody drives on a road (off-road, trails, shortcuts across a field).
- **iPhone and Android use the same accuracy settings.**

GPS is only as good as the phone's view of the sky. Inside buildings, a location can be off by 20–100 m.

---

## What you need

1. **Home Assistant 2025.1 or newer.**
2. **A way for phones to reach your Home Assistant from outside your home.** You need one of these:
   - **Home Assistant Cloud (Nabu Casa).** This is the easiest: Family Locator uses it automatically. Phones talk to it through private, random cloud addresses.
   - **A Cloudflare Tunnel** (free) with your own domain.
   - **Tailscale** (free VPN) using its secure ts.net address.

   Step-by-step guides for all three: **[docs/remote-access.md](docs/remote-access.md)**.

   Family Locator refuses to install without one of these, because phones couldn't send locations otherwise.
3. **The free OwnTracks app** on every phone you want to track ([iPhone](https://apps.apple.com/app/owntracks/id692424691), [Android](https://play.google.com/store/apps/details?id=org.owntracks.android)).
4. **Recommended:** the **Home Assistant app** on each parent's phone, for alerts and the crash check. On every tracked phone, it also lets Family Locator check whether a quiet phone is still on.

## Install

### Home Assistant 2026.11 and newer: Marketplace (recommended)

1. Go to **Settings → Marketplace → Add from link** and enter `hurrell87/family-locator`.
2. Connect GitHub if it asks, then install **Family Locator**.
3. **Restart Home Assistant.**
4. Go to **Settings → Devices & services → Add integration → Family Locator**.

### Home Assistant 2026.10 and older: HACS

1. In HACS, open the ⋮ menu → **Custom repositories**.
2. Add `https://github.com/hurrell87/family-locator` with type **Integration**.
3. Search for **Family Locator**, install it, then **restart Home Assistant**.
4. Go to **Settings → Devices & services → Add integration → Family Locator**.

### By hand

1. Download this repository, then copy the `custom_components/family_locator` folder into your Home Assistant `config/custom_components/` folder.
2. Restart Home Assistant.
3. Go to **Settings → Devices & services → Add integration → Family Locator**.

### Add the map to a dashboard

The map card is included and loads by itself. Edit a dashboard, then **Add card → Manual**, and paste:

```yaml
type: custom:people-map-card
```

For a phone-sized full-screen map, put it on its own dashboard view with the **Panel** layout. You can also set these options:

```yaml
type: custom:people-map-card
title: Family Locator   # header text
hours: 24               # how much trip history to show at first (24, 72 or 168)
map_mode: sat           # map, sat or 3d (the app remembers the last choice)
on_person_tap: follow   # follow (default): jump to them and follow live; trail: show all their trips at once
map_only: false         # true: just the map, full screen (great on a phone); admins keep a full card elsewhere
layout: auto            # auto: map on top with lists underneath when the card is narrower than 700 px,
                        #   side by side when wider; or stacked / side to always use one
units: auto             # auto (follows Home Assistant), metric (km/h, km) or imperial (mph, miles)
language: auto          # auto (each user's Home Assistant language) or de, es, fr, it, nl, pt, pl, sv, da, nb, fi, cs, tr, en
focus: person.leo       # open on one person instead of everyone (a link ending in ?person=leo does the same)
exclude:                # people never shown on this card
  - person.mqtt
trackers:               # other trackers to show on the map, e.g. Traccar or a car tracker
  - device_tracker.car
```

Tapping a person (or their pin) zooms to where they are right now and follows them live. Their trips are listed beside
the map; tap one to see it on the map, and close it to go back to following them.

**Only people with a phone are shown.** Home Assistant makes a person for every login, including wall displays and
logins for MQTT or other apps. Anyone without a phone (no device tracker) is left off automatically. To hide someone
else, tap them as an admin and choose **Hide from map**. They're hidden for everyone; you can bring them back
from **Hidden from the map** at the bottom of the People list.

**Other trackers (Traccar, a car tracker, the Home Assistant app):** anyone with a Home Assistant person shows on the map using whatever trackers are assigned to that person under **Settings → People**, so a Traccar tracker works if you add it there. To show a tracker that isn't a person, like a car, list it under `trackers:`. Family Locator's own features (live mode, encryption, crash check, "No signal" vs "Phone dead") need a phone set up with a Family Locator link.

## Add your family

Full walkthrough with screenshots: **[docs/adding-family.md](docs/adding-family.md)**.

1. On the map, scroll to **Phones** and tap **Add person**. Type their name, pick their Home Assistant person (optional), and tick **Kid** if it's a child.
2. Tap **Share…** or **Copy link** and send it to that person privately, for example by text.
3. On their phone they open the link, install OwnTracks, then tap **Connect my phone** → **Import**.
   - **Android:** in OwnTracks, first turn on ☰ → Preferences → Remote Control → **Allow external configuration**.
   - **iPhone:** in OwnTracks, first tap **ⓘ** on the map → **Settings** → **Remote Control** → turn on **Allow external configuration** → **Continue**.
4. Allow location **all the time** with **precise location** on. The setup page shows the exact taps for iPhone and Android.

When it's connected, the Phones list shows **Live** or **Online · 🔒 encrypted**.

Got a new phone? Tap **New phone** next to the person and send them the fresh link. The old phone stops working right away.

### iPhones: Find My as a backup

OwnTracks stops if someone swipes it closed. Tick **Also use Find My as a backup (iPhone)** when adding them (or
Phones → the person → **Add Find My backup**): they sign in to their own Apple Account on their setup link, and if
OwnTracks ever stops, Find My keeps them on the map and they're reminded to open it. You never see their Apple
password. Have them tick **Keep me signed in**, or Apple signs Find My out about once a day. Details and trade-offs: **[docs/find-my.md](docs/find-my.md)**.

### Someone who won't install OwnTracks

They can be located by a tracker Home Assistant already has instead: **Google Maps location sharing**, the
**Home Assistant app**, or another GPS tracker on their person. When adding them, pick their profile and choose the
tracker under **How to find them**. For someone already on the map, tap them in **Phones** → **Change source**.
Family Locator first shows what they give up: no encryption on the phone, rougher trips, no crash check.
Setup steps and a comparison: **[docs/google-maps.md](docs/google-maps.md)**.

This option comes from **Family Map** by [@woody4165](https://github.com/woody4165).

## Updates

When a new version is out, Home Assistant shows **Family Locator update available** under **Settings → Updates**,
and admins see a banner at the top of the Family Locator map with what's new and an **Update** button.

Want an email for every new version? On this GitHub page tap **Watch → Custom → Releases → Apply** (you need a free
GitHub account).

## On your phone

Home Assistant's phone apps can't show a live map as a home-screen widget, but you can get close:

- **One tap to the map.** Make a dashboard page with just `type: custom:people-map-card` and `map_only: true`, using the **Panel** layout.
  - **Android:** Home Assistant app → Settings → Companion app → **Manage shortcuts** → Dashboard, enter that page's path (for example `/family-map/0`), then **pin** it to your home screen.
  - **iPhone:** add the Home Assistant **Open Page** widget and pick that page.
- **Everyone's status on your home screen.** Each person has a `sensor.family_locator_<name>_status` with plain words like "At School since 3:15 PM", "Driving" or "No signal". Add it to the Home Assistant **Entities** or **Sensors** widget (iPhone) or the **Entity State** widget (Android).

## Who can see what

Admins always see everything. For anyone else with a Home Assistant login, tap them on the map and choose
**Permissions**: pick who they can see, whether they see trip history (everyone's, only their own, or none) and
whether they can follow someone live.

**Wall displays and tablets:** a login without a phone (a wall display, a kitchen tablet, a login made for MQTT)
is never shown on the map or in the People list, and it sees everything by default, like an admin, without being
able to change anything. To limit one, use **Phones → Permissions for wall displays and other logins**. Details and limits are in [SECURITY.md](SECURITY.md#permissions-for-each-login).

## Saved places and alerts

- **Saved places:** tap **Add place** on the map, or use any Home Assistant zone. Phones get your saved places when they connect, so arrivals and departures are detected right on the phone.
- **Edit a place:** tap **Edit** next to it to rename it, move it or change its size. Home's spot and size are set in Home Assistant (Settings → System → General).
- **A place's own address:** in the place's form, fill in **Address to show**. While someone is there, the map shows that address instead of the one looked up from the map, which can be off by a house or two.
- **Alerts:** tap **New alert**. Choose who, what (arrives at, leaves, or hasn't left or arrived by a time), the place, the days, and which phones get notified. Alerts are saved as normal Home Assistant automations, so you can pause, edit or delete them from the map.
- **Check-ins:** tap **Check in** to tell the family where you are ("Sam checked in at Grandma's"). People who turn on **Get check-ins** in Settings get a notification that opens the map on that person. See **[docs/check-ins.md](docs/check-ins.md)**, including a Check in button for your dashboard.

## Crash check

See **[docs/crash-detection.md](docs/crash-detection.md)** for how it decides and how to test it.

In short: if a phone goes from **25+ mph to almost stopped within about 6 seconds** with a strong slowdown (around 0.9 g), and is still stopped a minute later, that phone gets a loud alarm and a spoken "Are you OK?". It works even on silent (iPhone needs Critical Alerts allowed for the Home Assistant app). Traffic jams, normal hard braking, dropped phones and bad GPS don't set it off.

If nobody taps **I'm OK** within 60 seconds, the other adults get an alert with the location. **Need help** alerts them immediately.

To test it on one phone (nobody else is alerted), go to **Developer tools → Actions**, choose **Family Locator: Test crash alert** and pick the person under **Member**. Or switch to **YAML mode** and run:

```yaml
action: family_locator.test_crash_alert
data:
  member: device_tracker.family_locator_sam   # their Family Locator tracker (their member id, sam, also works)
```

`member:` goes on its own line under `data:`, indented two spaces. Replace the `data: {}` that Home Assistant fills in, or the test is sent without a member and fails.

> ⚠️ The crash check is a helpful extra, not an emergency service. It depends on the phone's GPS, battery and signal. Always call emergency services directly in an emergency.

## Driving reports

Tap someone on the map, then **Driving report** (or the steering-wheel button next to their phone under **Phones**). Like Life360's driving screen, you get:
- **This week:** miles and top speed.
- **Week picker:** the last four weeks; weeks start on Monday.
- **Tiles with a trend against the week before:** all drives, speeding, hard braking and rapid acceleration.
- **A four-week bar chart:** tap a tile to switch what it counts.
- **Every drive, day by day:** where it started and ended, miles, minutes, top speed and any events. Tap a drive to see it on the map, with a marker where each event happened; tap a marker to see what it was.
- **Play it back:** press play under the map to watch the drive (or any trip) unfold, with the time and speed as it goes. Drag the slider to jump, and tap the speed button for 10× to 120×.

### How speeding works

- **Where the speed comes from:** each phone measures its own speed with GPS and sends it with every location. Nothing is needed in the car.
- **One speeding speed for the whole family**, default **80 mph**. An admin changes it in the card: **⋮ → Settings → Speeding starts at** (or Settings → Devices & services → Family Locator → Configure). Pick what suits your family: 70 mph flags going well over a 55 or 65 mph highway, 80 mph only very fast driving.
- **What counts:** driving at that speed or faster for **10 seconds or more**. Dropping under it for less than 30 seconds is still the same stretch, so one fast stretch is one event.
- **Road speed limits aren't used.** It's one speed for every road.
- **Only while driving**, so a GPS glitch at home can't count. A very short burst between two location reports can be missed.
- **Speeding alerts:** Alerts → New alert → **Is speeding**, for one person or several. You get one notification per stretch, with how fast they were going.
- Changing the speed applies to alerts straight away, and to driving reports (older weeks included) the next time they're opened.

How it decides (all from the speed the phone reports, see [driving.py](custom_components/family_locator/driving.py)):
- **Drive:** movement between stops of 8+ minutes. It must cover 0.25 mi and reach 15 mph, so walks don't count.
- **Speeding:** at or over the family's speeding speed (default **80 mph**, see [How speeding works](#how-speeding-works)) for 10+ seconds. One event per stretch.
- **Hard braking:** losing about 10 mph in a second (0.45 g) from 15 mph or more. Crash-level stops are left to the crash check.
- **Rapid acceleration:** gaining speed at 0.40 g or more.

Events are most complete on drives tracked live, which is what phones switch to when driving. There's no "distracted driving": OwnTracks has no phone-use data.

**Alerts:** each event fires `family_locator_driving_event` with `member`, `name`, `person`, `kind` (`speeding`, `hard_brake` or `rapid_accel`), `mph`, `peak_mph`, `g`, `lat` and `lon`. For example:

```yaml
triggers:
  - trigger: event
    event_type: family_locator_driving_event
    event_data: { kind: speeding }
actions:
  - action: notify.mobile_app_parent_phone
    data:
      title: "{{ trigger.event.data.name }} is speeding"
      message: "{{ trigger.event.data.peak_mph }} mph"
```

**Sensors:** each person gets these, so automations can stop using Life360's `driving` and `speed`:
- `binary_sensor.family_locator_<name>_driving`
- `sensor.family_locator_<name>_speed`
- `sensor.family_locator_<name>_drives_this_week`
- `sensor.family_locator_<name>_miles_this_week`
- `sensor.family_locator_<name>_speeding_this_week`

## Settings

**Settings → Devices & services → Family Locator → Configure:**
- **Keep location history for (days):** default 90.
- **Switch phones to live tracking above this speed (mph).**
- **Count it as speeding at or above this speed (mph):** default 80. Admins can also change it in the card: ⋮ → Settings.

**Actions** you can use in your own automations:
- `family_locator.watch`: put someone's phone in live mode for a number of minutes.
- `family_locator.test_crash_alert`: send a test crash check to one phone only.

Both are admin-only when a person runs them from the dashboard; automations and scripts can always use them.

Each person also gets a `device_tracker.family_locator_<name>` entity (with status, speed, battery, drive time home and more), a phone battery sensor and a status sensor (`sensor.family_locator_<name>_status`). You can use them anywhere in Home Assistant.

Speeds and distances follow your Home Assistant unit system (**Settings → System → General**), so metric homes see km/h and km. Anyone can change that just for themselves in the card: **⋮ → Settings → Units**.

### Holiday decorations

From December 1 to December 26 every year, the map gets Christmas lights, Santa hats, and a sleigh for whoever is
driving (their name stays under it). It turns itself off on December 27. To turn it off sooner, tap **Turn off** in
the Happy Holidays greeting, or turn off **Holiday decorations** in Settings. For a dashboard that should never show
it, add `holiday: false` to the card.

### The ⋮ menu

The ⋮ button at the top of the card keeps everything else off the main screen:

- **Settings** (just for you, saved to your login so they follow you to every device): units, show all movement and its
  colours, who the map opens on, map style, 12- or 24-hour clock, language.
- **Troubleshooting**: checks your own family's phones and says what to tap to fix anything it finds, then common
  problems, everything fixed in earlier versions, and a link to the [full guide](docs/troubleshooting.md).
- **What's new**: the version you have, whether an update is out, and what's in this release.

### Tags and trackers

Phones → **+ Add a tag or tracker** puts anything Home Assistant already tracks on the family map with its own name and
icon: a Tile on the keys, an AirTag or SmartTag shared into Home Assistant, the car, a GPS tracker. Tags only update
when a phone with their app passes nearby, so they can be minutes or hours behind.

## Troubleshooting

See the **[troubleshooting and setup guide](docs/troubleshooting.md)**. The most common fixes:

- **Android says "External configuration loading is disabled":** turn on OwnTracks → Preferences → Remote Control → Allow external configuration, then tap the link again.
- **Someone jumps between two spots on the map:** they still have a second tracker, usually the Home Assistant app's location sharing. Turn off that app's location sensors, or remove that tracker from their Home Assistant person.
- **iPhone updates are slow:** don't swipe OwnTracks closed, keep Background App Refresh on, and avoid Low Power Mode.
- **Android stops reporting:** set OwnTracks battery use to **Unrestricted**.
- **The card doesn't show or looks old after an update:** refresh the page, or in the phone app use Settings → Companion app → Reset frontend cache.

## Map services used

The map library (MapLibre) ships with the integration. The map uses free public services: Esri and OpenFreeMap map tiles, OpenStreetMap Nominatim for street names, and OSRM for road matching and drive times. They receive coordinates but no names. Please use them fairly. Details are in [SECURITY.md](SECURITY.md).

## Credits

- **Per-person location sources** (Google Maps location sharing and the Home Assistant app as alternatives to
  OwnTracks) come from **Family Map** by [@woody4165](https://github.com/woody4165), a project derived from
  Family Locator. Thank you for the idea, the approach and the collaboration!
- Thanks to everyone who reported issues and suggested features: @iacsha, @rainman149, @HQOFIQ, @whistleon,
  @richsimpson, @xgfreon, @erhanmete (Turkish) and more.

## License

[MIT](LICENSE). Free to use, change and share.

---

## Support this project

Family Locator is free and always will be. **If you'd like to support this project, that would be wonderful.** If not, I'd still love to hear how it works for you, and please let me know if you have any problems by opening an [issue](https://github.com/hurrell87/family-locator/issues). Thank you! 🙏

<p align="center">
  <a href="https://www.paypal.me/sjock2006"><img src="https://img.shields.io/badge/Support%20on-PayPal-00457C?style=for-the-badge&logo=paypal&logoColor=white" alt="Support on PayPal"></a>
</p>

Set `hide_header: true` on a `custom:people-map-card` to hide the title and back button. The time selector moves to the right of the People heading. The menu remains available as an overlay. The default layout is unchanged.

### Automatic overview zoom

The overview smoothly pans and zooms to keep family members in view.
Moving or zooming the map manually pauses automatic framing until you tap
**Re-center**. Set `auto_zoom: false` to keep framing manual even after
re-centering. Individual and trip views are unaffected.

```yaml
type: custom:people-map-card
auto_zoom: true
```
