// Family Locator card v2.18.2-checkin.3  https://github.com/hurrell87/family-locator
// custom:people-map-card -> live family map (Map / Satellite / 3D), trips, alerts, saved places, phones
(() => {
  const ML_VER = '4.7.1';
  const CARD_VER = '2.14.1';
  // Served by the integration itself (no CDN): works without internet access to unpkg and can't be swapped out.
  const ML_JS = `/family_locator_static/maplibre-gl.js?v=${ML_VER}`;
  const ML_CSS = `/family_locator_static/maplibre-gl.css?v=${ML_VER}`;
  const COLORS = ['#4fd1ff', '#ff6bd6', '#ffb020', '#3ddc84', '#a78bfa', '#ff7a59', '#f9f871'];
  const EMPTY = { type: 'FeatureCollection', features: [] };
  const STACK_BELOW = 700; // px of card width: narrower than this, the map goes on top and the lists underneath
  // Where a person's location comes from. Choosing a source per person is an idea from
  // Family Map by woody4165 (github.com/VicB3C/family-map), a project derived from Family Locator.
  const SRC_EN = { owntracks: 'OwnTracks', findmy: 'iPhone Find My', google: 'Google Maps', app: 'Home Assistant app', other: 'Other tracker' };
  const SRC = new Proxy(SRC_EN, { get: (o, k) => (o[k] == null ? undefined : tr(o[k])) });
  const SRC_ICON = { owntracks: 'mdi:lock', findmy: 'mdi:apple', google: 'mdi:google-maps', app: 'mdi:home-assistant', other: 'mdi:crosshairs-gps' };
  const GMAPS_GUIDE = 'https://github.com/hurrell87/family-locator/blob/main/docs/google-maps.md';
  const GUIDE_URL = 'https://github.com/hurrell87/family-locator/blob/main/docs/troubleshooting.md';
  const ISSUES_URL = 'https://github.com/hurrell87/family-locator/issues';
  const RELEASES_URL = 'https://github.com/hurrell87/family-locator/releases';
  const NEW_VERSION = '0.8.4';
  const NEW_IN = [
    'Holiday decorations from December 1 to 26: Christmas lights, Santa hats, and a sleigh for whoever is driving. Turn them off in Settings.',
    'Find My can stay signed in: tick Keep me signed in on the Find My link, and Apple no longer signs it out every day.',
    'Play back a trip or a drive: a dot moves along the route with the time and speed, at 10× to 120×.',
    'Edit saved places and alerts instead of deleting and making them again.',
    'Give a saved place its own address, shown when someone is there instead of the one looked up from the map.',
    'When a new version is out, admins see it at the top of the map with an Update button.',
    'The overview map zooms and pans by itself to keep everyone in view (card option auto_zoom).',
    'Compact layout without the title bar (card option hide_header).',
    'Tapping a crash alert or a Find My notice opens the Family Locator map.',
    'Stop-and-go traffic stays Driving instead of flipping between Driving, Walking and Stopped.',
    'iPhones on Find My stay signed in: Apple\u2019s sign-in is renewed by itself instead of asking for a new link every day or two.',
    'In a driving report, tapping Speeding, Hard braking or Rapid accel now lists only the drives that had them.',
    'Phones go back to battery saver after parking, instead of showing No signal after every drive.',
    'Android phones are no longer offered Find My (it only finds iPhones), and an unused Find My link can be cancelled.',
    'Speeding: set the speed it starts at for your family (⋮ → Settings), with how it\u2019s checked, and a new "Is speeding" alert.',
    'Tap a drive in a driving report to see it on the map, with a marker where each hard brake, rapid acceleration or speeding happened.',
    'A ⋮ menu with Settings, Troubleshooting and What\u2019s new.',
    'Settings just for you: miles or kilometres, clock, language, map style, who the map opens on.',
    'Show all movement: every saved point as a line, walks in their own colour, for retracing steps.',
    'Alerts for several people at once, and "arrives or leaves" in one alert.',
    'Tags and trackers (Tile, AirTag, SmartTag, a car) on the map.',
    'Status shows Walking, the place they\u2019re at, and an address for everyone.',
    'The People list and the live view always agree on Driving, Walking or Stopped.',
    'iPhones follow drives more closely (about every 35 seconds) and no longer get Android wake-up notices.',
    'Driving reports for each person.',
    'Turkish, and Find My in every language.',
  ];
  const FAQ = [
    ['Someone shows "No signal" but their phone is fine', 'Android: Settings → Apps → OwnTracks → Battery → Unrestricted. iPhone: don\u2019t swipe OwnTracks closed, keep Background App Refresh on, Location Always with Precise on, and avoid Low Power Mode.'],
    ['Live view doesn\u2019t move while they drive', 'Their phone has to switch to live tracking. Send them a new setup link once (Phones → New phone) so it has the latest settings. On iPhone, Location must be Always with Precise on.'],
    ['Someone jumps between two places', 'They have a second location source, usually the Home Assistant app. In that app: Settings → Companion app → Manage sensors, turn off Background location. Or remove that tracker from their person in Settings → People.'],
    ['The setup link says it expired', 'Links work once and last 24 hours. Phones → the person → New phone makes a new one.'],
    ['I don\u2019t get alerts', 'Your phone needs the Home Assistant app signed in with your login, and the alert must have your phone ticked under Send to. iPhone also needs Critical Alerts allowed for the crash check.'],
    ['Speeds are in the wrong units', '⋮ → Settings → Units. Automatic follows your Home Assistant; you can pick miles or kilometres just for you.'],
    ['The card looks old after an update', 'Refresh the page. In the phone app: Settings → Companion app → Reset frontend cache.'],
    ['iPhone shows "URI or file configuration not allowed"', 'In OwnTracks tap ⓘ → Settings → Remote Control, turn on Allow external configuration, then open the setup link again.'],
    ['Still "not allowed" after turning it on', 'Newer OwnTracks for iPhone (26.2.3 and later) turns Allow external configuration off again after an update. Check it is still on, also turn on Remote configuration if you see it, then open the setup link again.'],
  ];
  const FIXED = [
    ['0.8.4', ['"Location off" never showed for iPhones, even when OwnTracks reported it.']],
    ['0.8.3', ['The one-time holiday note sometimes didn\u2019t appear, or was hidden inside swipeable dashboards.']],
    ['0.8.1', ['Find My signed out every day or so, needing a new link each time.']],
    ['0.8.0', ['The address shown at a saved place could be a neighbor’s house number.', 'Saved places and alerts couldn’t be changed without deleting them.']],
    ['0.7.9', ['A moment of unknown speed counted as hard braking.', 'Two short bursts over the speeding speed counted as sustained speeding.', 'Long history ranges left out the newest points.']],
    ['0.7.8', ['A public address set in Configure was ignored when Home Assistant Cloud was on.', 'People without a Home Assistant login couldn\u2019t be picked when making an alert for several people.', 'The Find My "sign in again" notice kept repeating.']],
    ['0.7.7', ['In stop-and-go traffic the status kept switching between Driving, Walking and Stopped.']],
    ['0.7.6', ['Setup stopped with "needs to be reachable from outside your home" for Cloudflare Tunnel users.', 'iPhones signed in to the Home Assistant app showed "no phone" when making an alert.', 'Other trackers showed 0 and Stopped while driving.', 'Driving reports showed miles and mph for km/h users.']],
    ['0.7.5', ['Alerts for several people failed on a test run.', 'Copy link did nothing on http or in the Home Assistant app.']],
    ['0.7.4', ['Find My asked iPhones to sign in again every day or two.']],
    ['0.7.3', ['Event tiles in a driving report didn\u2019t filter the drives.']],
    ['0.7.2', ['Everyone in the car showed No signal a couple of minutes after parking.', 'Android phones were offered Find My, which only finds iPhones.']],
    ['0.7.1', ['Tapping a drive in the driving report did nothing.', 'Expanded sections in Settings and Troubleshooting snapped closed when a location updated.']],
    ['0.7.0', ['iPhones got Android "command_update_sensors" notices when they went quiet.', 'iPhones with encryption ignored commands, so they never switched to live tracking while driving.', 'The People list kept saying Driving after someone had stopped.']],
    ['0.6.1', ['Find My screens were only in English.']],
    ['0.6.0', ['On narrow dashboard columns the map was squeezed beside the lists.']],
    ['0.5.1', ['Some people showed up twice.']],
    ['0.5.0', ['People in the same spot hid each other\u2019s pins.', 'Top speed could be wrong on trips.']],
    ['0.4.0', ['Trackers other than OwnTracks couldn\u2019t be used.']],
    ['0.3.0', ['iPhone setup links were refused by newer OwnTracks.', 'The map library loaded from an outside site instead of your Home Assistant.']],
  ];

  // Translations: the English text is the key; other languages are loaded from i18n/<code>.json.
  // Placeholders like {name} are filled in after translating. Missing phrases fall back to English.
  const I18N = { lang: 'en', dict: {}, loading: null };
  const LANGS = ['de', 'es', 'fr', 'it', 'nl', 'pt', 'pl', 'sv', 'da', 'nb', 'fi', 'cs', 'tr'];
  const tr = (s, v) => {
    let r = I18N.dict[s] || s;
    if (v) r = r.replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? v[k] : m));
    return r;
  };
  // English for 1, the plural phrase otherwise (good enough for the languages we ship).
  const tn = (n, one, many, v) => tr(n === 1 ? one : many, Object.assign({ n }, v || {}));
  const pickLang = (want) => {
    const w = String(want || 'en').toLowerCase().replace(/_/g, '-');
    if (w === 'no' || w === 'nn') return 'nb';
    const base = w.split('-')[0];
    return LANGS.includes(base) ? base : 'en';
  };
  const LOC = () => (I18N.lang === 'en' ? [] : I18N.locale || I18N.lang);
  // One language per page (the dictionary is shared by every card). Every card that asks is told when it's ready.
  function loadLang(want, onReady) {
    const code = pickLang(want);
    let loc = want && code !== 'en' ? String(want).replace(/_/g, '-') : undefined;
    try { if (loc) Intl.getCanonicalLocales(loc); } catch (e) { loc = code; }
    I18N.locale = loc;
    I18N.waiting = I18N.waiting || new Set();
    if (I18N.loading && I18N.loading.code === code) { I18N.waiting.add(onReady); return; }
    if (code === I18N.lang) { I18N.loading = null; return; }
    const done = (dict) => {
      I18N.loading = null;
      I18N.lang = code;
      I18N.dict = dict || {};
      const cbs = [...I18N.waiting, onReady];
      I18N.waiting.clear();
      for (const cb of new Set(cbs)) { try { cb(); } catch (e) { /* a card that went away */ } }
    };
    if (code === 'en') { done({}); return; }
    const req = { code };
    I18N.loading = req;
    I18N.waiting.add(onReady);
    fetch(`/family_locator_static/i18n/${code}.json?v=${CARD_VER}`)
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({}))
      .then((d) => { if (I18N.loading === req) done(d); });
  }
  // Copy text to the clipboard. The modern clipboard needs a secure (https) page and can be blocked in the
  // Home Assistant app, so fall back to the older copy command before giving up.
  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
    } catch (e) { /* fall back below */ }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
    document.body.appendChild(ta);
    let ok = false;
    try { ta.select(); ta.setSelectionRange(0, text.length); ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Parked and fine: the latest sign of life (OwnTracks or the phone's Home Assistant app). Otherwise the last location.
  const seenAt = (st) => (st && st.attributes && ((!FL_STATUS[st.attributes.status] && st.attributes.last_checked) || st.attributes.last_seen)) || (st && st.last_updated);
  const FL_STATUS_EN = { no_signal: 'No signal', phone_dead: 'Phone off or battery dead', location_off: 'Location turned off', waiting_for_phone: 'Waiting for phone to connect' };
  const FL_STATUS = new Proxy(FL_STATUS_EN, { get: (o, k) => (o[k] == null ? undefined : tr(o[k])) });
  // A person with a Family Locator phone is placed by that phone only. Without this, a second
  // tracker (like the Home Assistant app still sharing location) makes them jump between spots.
  // flOwners maps a Home Assistant person to their Family Locator tracker, even when that tracker
  // was never added to the person in Home Assistant, so nobody shows up twice (#13).
  let flOwners = {}, flOwnersKey = '';
  let flCache = { src: null, key: null, out: null };
  const setFlOwners = (o) => { flOwners = o; flOwnersKey = JSON.stringify(o); };
  // Tags and trackers an admin added (⋮ Phones → + Add a tag or tracker): shown with their own name and icon.
  const THING_ICON = { car: 'mdi:car', keys: 'mdi:key-variant', bag: 'mdi:bag-personal', pet: 'mdi:paw', bike: 'mdi:bicycle', tag: 'mdi:tag-outline' };
  let thingsCache = { src: null, key: '', out: null };
  const thingView = (h, things) => {
    if (!h || !h.states || !things || !things.length) return h;
    const key = JSON.stringify(things);
    if (thingsCache.src !== h.states || thingsCache.key !== key) {
      const states = Object.assign({}, h.states);
      for (const t of things) {
        const st = states[t.entity_id];
        if (st) states[t.entity_id] = Object.assign({}, st, { attributes: Object.assign({}, st.attributes, { friendly_name: t.name, fl_thing: t.kind || 'tag', entity_picture: null }) });
      }
      thingsCache = { src: h.states, key, out: states };
    }
    return Object.assign(Object.create(Object.getPrototypeOf(h)), h, { states: thingsCache.out });
  };
  const flView = (h) => {
    if (!h || !h.states) return h;
    if (flCache.src === h.states && flCache.key === flOwnersKey) return flCache.out === h.states ? h : Object.assign(Object.create(Object.getPrototypeOf(h)), h, { states: flCache.out });
    const states = h.states;
    let out = null;
    for (const [id, st] of Object.entries(states)) {
      if (!id.startsWith('person.')) continue;
      const dts = st.attributes.device_trackers || [];
      const own = flOwners[id];
      const list = own && states[own] && !dts.includes(own) ? [own, ...dts] : dts;
      const fl = list.find((t) => t.startsWith('device_tracker.') && states[t] && (t.startsWith('device_tracker.family_locator_') || states[t].attributes.member_id) && states[t].attributes.latitude != null);
      if (list === dts && (!fl || st.attributes.source === fl)) continue;
      out = out || Object.assign({}, states);
      if (!fl) { out[id] = Object.assign({}, st, { attributes: Object.assign({}, st.attributes, { device_trackers: list }) }); continue; }
      const ft = states[fl];
      out[id] = Object.assign({}, st, {
        state: ft.state,
        last_updated: ft.last_updated,
        attributes: Object.assign({}, st.attributes, { latitude: ft.attributes.latitude, longitude: ft.attributes.longitude, gps_accuracy: ft.attributes.gps_accuracy, source: fl, device_trackers: list }),
      });
    }
    flCache = { src: states, key: flOwnersKey, out: out || states };
    return out ? Object.assign(Object.create(Object.getPrototypeOf(h)), h, { states: out }) : h;
  };
  const placeName = (st) => (st === 'home' ? tr('Home') : st === 'not_home' ? tr('Away') : (st === 'unknown' || st === 'unavailable') ? tr('No location yet') : st);
  const initials = (n) => String(n).split(/\s+/).map((x) => x[0] || '').slice(0, 2).join('').toUpperCase();
  const ago = (t) => {
    const m = Math.round((Date.now() - new Date(t).getTime()) / 60000);
    if (m < 1) return tr('just now');
    if (m < 60) return tr('{n} min ago', { n: m });
    const h = Math.round(m / 60);
    if (h < 24) return tr('{n} hr ago', { n: h });
    return tr('{n} d ago', { n: Math.round(h / 24) });
  };
  const miles = (a1, o1, a2, o2) => {
    const r = (x) => (x * Math.PI) / 180, R = 3958.8;
    const dA = r(a2 - a1), dO = r(o2 - o1);
    const q = Math.sin(dA / 2) ** 2 + Math.cos(r(a1)) * Math.cos(r(a2)) * Math.sin(dO / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(q)));
  };
  const mi = (p, q) => miles(p.lat, p.lon, q.lat, q.lon);

  // Driving / walking / stopped from a run of points, with stop-and-go traffic kept as driving.
  // The same rules as movement.py on the server (read its notes); keep the two in step.
  // Points: { t: ms, lat, lon, spd: m/s or null, acc?, cog? }.
  const MV = { VEH: 10, BURST: 7, STILL: 1.5, WALK_MAX: 4.5, HOLD_BURST: 240, HOLD_ROAD: 900, WALK_STEADY: 240,
    OFF_ROAD: 90, STILL_BEFORE_WALK: 60, NEAR_M: 40, CORRIDOR: 35, MAX_ACC: 100 };
  const bearing = (a, b) => {
    const r = Math.PI / 180, la1 = a.lat * r, la2 = b.lat * r, dlo = (b.lon - a.lon) * r;
    const y = Math.sin(dlo) * Math.cos(la2), x = Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dlo);
    return (Math.atan2(y, x) / r + 360) % 360;
  };
  const turnDeg = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
  function motionRun(pts) {
    const out = [];
    let inDrive = false, fast = null, heading = null, prev = null, kind = null;
    let stillSince = null, wasStill = false, slowSince = null, slowMax = 0, offSince = null;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], t = p.t / 1000;
      if ((p.acc || 0) > MV.MAX_ACC) { out.push(kind || 'stop'); continue; }
      let mph = 0;
      if (p.spd != null && p.spd >= 0) mph = p.spd * 2.23694;
      else if (prev) { const dt = (p.t - prev.t) / 1000; if (dt >= 3 && dt <= 300) mph = (mi(prev, p) * 1609.344 / dt) * 2.23694; }
      let relabel = null;
      if (mph >= MV.VEH || (inDrive && mph >= MV.BURST)) {
        if (fast && mi(fast, p) * 1609.344 >= 30) heading = bearing(fast, p);
        else if (p.cog != null) heading = +p.cog;
        inDrive = true; fast = p; stillSince = slowSince = offSince = null; wasStill = false; slowMax = 0;
        kind = 'drive';
      } else if (inDrive) {
        const moved = mi(fast, p) * 1609.344;
        const onRoad = moved <= MV.NEAR_M || heading == null || turnDeg(bearing(fast, p), heading) <= MV.CORRIDOR;
        if (mph < MV.STILL) {
          stillSince = stillSince || t;
          if (t - stillSince >= MV.STILL_BEFORE_WALK) wasStill = true;
          slowSince = null; slowMax = 0;
        } else { slowSince = slowSince || t; slowMax = Math.max(slowMax, mph); }
        offSince = onRoad ? null : (offSince || t);
        const walking = slowSince != null && mph >= MV.STILL && mph <= MV.WALK_MAX;
        const offFor = offSince == null ? 0 : t - offSince;
        let end = null;
        if (walking && !onRoad && ((wasStill && offFor >= 30) || offFor >= MV.OFF_ROAD)) end = wasStill && stillSince ? stillSince : offSince;
        else if (walking && t - slowSince >= MV.WALK_STEADY && slowMax <= MV.WALK_MAX) end = slowSince;
        else if (t - fast.t / 1000 > MV.HOLD_ROAD) end = fast.t / 1000 + 1;
        if (end != null && t - fast.t / 1000 > 20) {
          inDrive = false; fast = null; heading = null; relabel = end;
          kind = mph >= MV.STILL ? 'walk' : 'stop';
        } else kind = mph >= MV.STILL ? 'drive' : 'drive_stopped';
      } else kind = mph >= MV.STILL ? 'walk' : 'stop';
      out.push(kind);
      if (relabel != null) {
        for (let j = i - 1; j >= 0 && pts[j].t / 1000 >= relabel && (out[j] === 'drive' || out[j] === 'drive_stopped'); j--) {
          out[j] = out[j] === 'drive_stopped' ? 'stop' : 'walk';
        }
      }
      prev = p;
    }
    return { labels: out, inDrive, fast, kind };
  }
  const labelMotion = (pts) => motionRun(pts).labels;
  function motionNow(pts, nowMs) {
    if (!pts || !pts.length) return null;
    const r = motionRun(pts), age = (nowMs - pts[pts.length - 1].t) / 1000;
    if (r.inDrive && r.fast) {
      if ((nowMs - r.fast.t) / 1000 > MV.HOLD_ROAD) return 'stop';
      if (r.kind === 'drive' && age > 120) return 'drive_stopped';
      return r.kind;
    }
    return age > 300 ? 'stop' : r.kind;
  }
  // A tracker's "speed" in m/s, only from trackers known to report m/s: Family Locator's own and the
  // Home Assistant app. Others (Traccar, car integrations...) use km/h, mph or knots, so a 44 km/h
  // reading would show as 99 mph. For those, speed is worked out from movement instead.
  const speedMs = (h, eid) => {
    const st = eid && h.states[eid];
    if (!st || st.attributes.speed == null) return null;
    const v = +st.attributes.speed;
    if (isNaN(v) || v < 0) return null;
    if (st.attributes.member_id) return v;
    const e = h.entities && h.entities[eid];
    return e && e.platform === 'mobile_app' ? v : null;
  };
  // Personal settings, per Home Assistant login (the ⋮ menu → Settings). 'auto' = follow Home Assistant / the card.
  const PREF_DEFAULT = { units: 'auto', allMove: false, cDrive: '#4fd1ff', cWalk: '#ffffff', open: 'everyone', map: 'auto', clock: 'auto', lang: 'auto', holiday: true, holidayIntro: false };
  const PREF = Object.assign({}, PREF_DEFAULT);
  // Holiday decorations: December 1 to 26, every year, by the phone's own date. Nothing to release or undo.
  const HOLIDAY_SEASON = (d = new Date()) => d.getMonth() === 11 && d.getDate() <= 26;
  const XMAS_COLORS = ['#ff3b3b', '#ffd23f', '#3bdc6b', '#4fb3ff', '#ff7ad9'];
  const SLEIGH_SVG = '<svg class="sleigh" viewBox="0 0 64 64" aria-hidden="true"><path d="M8 40h40c6 0 10-6 10-12" fill="none" stroke="#ffd23f" stroke-width="4" stroke-linecap="round"/><path d="M12 22h26c4 0 6 3 6 6v6c0 3-2 5-5 5H17c-3 0-5-2-5-5z" fill="#fff"/><path d="M14 24h24c3 0 4 2 4 5v4c0 2-1 3-3 3H18c-2 0-4-1-4-3z" fill="#e0283f"/><path d="M8 18c4 0 6 3 6 6" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/><rect x="30" y="12" width="10" height="11" rx="2" fill="#3bdc6b"/><rect x="34" y="12" width="2" height="11" fill="#ffd23f"/><rect x="22" y="15" width="8" height="8" rx="2" fill="#4fb3ff"/><rect x="22" y="18" width="8" height="2" fill="#ffd23f"/><path d="M20 39v5M40 39v5" stroke="#ffd23f" stroke-width="3"/></svg>';
  const HAT_SVG = '<svg class="hat" viewBox="0 0 40 30" aria-hidden="true"><path d="M4 24 C10 6, 24 0, 34 10 L26 24 Z" fill="#e0283f"/><rect x="2" y="21" width="28" height="7" rx="3.5" fill="#fff"/><circle cx="35" cy="10" r="4.5" fill="#fff"/></svg>';
  // A string of lights for one edge of the map, drawn as an SVG that stretches to fit.
  function lightString(horizontal, n, shift) {
    const W = horizontal ? 1000 : 34, H = horizontal ? 34 : 1000, step = (horizontal ? W : H) / n;
    let wire = '', bulbs = '';
    for (let i = 0; i < n; i++) {
      const a = i * step, m = a + step / 2, col = XMAS_COLORS[(i + shift) % XMAS_COLORS.length], delay = ((i * 0.61 + shift) % 2.4).toFixed(2);
      if (horizontal) {
        wire += (i ? '' : `M0,6`) + ` Q${m},20 ${a + step},6`;
        bulbs += `<g class="bulb" style="animation-delay:-${delay}s"><rect x="${m - 2.5}" y="15" width="5" height="4" rx="1" fill="#2d3b2d"/><ellipse cx="${m}" cy="25" rx="9" ry="12" fill="${col}" opacity=".28"/><ellipse cx="${m}" cy="25" rx="4.6" ry="7" fill="${col}"/></g>`;
      } else {
        wire += (i ? '' : `M6,0`) + ` Q20,${m} 6,${a + step}`;
        bulbs += `<g class="bulb" style="animation-delay:-${delay}s"><rect x="15" y="${m - 2.5}" width="4" height="5" rx="1" fill="#2d3b2d"/><ellipse cx="25" cy="${m}" rx="12" ry="9" fill="${col}" opacity=".28"/><ellipse cx="25" cy="${m}" rx="7" ry="4.6" fill="${col}"/></g>`;
      }
    }
    return `<svg width="100%" height="100%" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path d="${wire}" fill="none" stroke="#1f3a24" stroke-width="2.2" vector-effect="non-scaling-stroke"/>${bulbs}</svg>`;
  }
  const H12 = () => (PREF.clock === '12' ? true : PREF.clock === '24' ? false : undefined);
  const fmtTime = (x) => new Date(x).toLocaleTimeString(LOC(), { hour: 'numeric', minute: '2-digit', hour12: H12() });
  // Units follow Home Assistant's unit system (metric: km/h and km), or the card's `units:` option.
  const U = { metric: false };
  const KM = 1.609344;
  const spd = (mph) => Math.round(U.metric ? mph * KM : mph);
  const spdU = () => (U.metric ? 'km/h' : 'mph');
  const PLAY_RATES = [10, 30, 60, 120];
  const distNum = (mi) => (U.metric ? mi * KM : mi);
  const dist = (mi) => { const v = distNum(mi); return (v < 10 ? v.toFixed(1) : String(Math.round(v))) + (U.metric ? ' km' : ' mi'); };
  const short = (ms) => {
    const m = Math.max(1, Math.round(ms / 60000));
    if (m < 60) return tr('{n} min', { n: m });
    const hr = Math.round(m / 60);
    return hr < 24 ? tr('{n} hr', { n: hr }) : tr('{n} d', { n: Math.round(hr / 24) });
  };
  const fmtDur = (ms) => {
    const m = Math.max(1, Math.round(ms / 60000));
    if (m < 60) return tr('{n} min', { n: m });
    return tr('{n} hr', { n: Math.floor(m / 60) }) + (m % 60 ? ' ' + tr('{n} min', { n: m % 60 }) : '');
  };
  const dayLabel = (t) => {
    const d = new Date(t), n = new Date();
    const sd = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((sd(n) - sd(d)) / 864e5);
    if (diff === 0) return tr('Today');
    if (diff === 1) return tr('Yesterday');
    return d.toLocaleDateString(LOC(), { weekday: 'long', month: 'short', day: 'numeric' });
  };

  let mlPromise = null;
  function loadMapLibre() {
    if (window.maplibregl) return Promise.resolve(window.maplibregl);
    if (mlPromise) return mlPromise;
    mlPromise = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = ML_JS;
      s.async = true;
      s.onload = () => (window.maplibregl ? res(window.maplibregl) : rej(new Error('map library missing')));
      s.onerror = () => { mlPromise = null; rej(new Error('could not download the map library')); };
      document.head.appendChild(s);
    });
    return mlPromise;
  }

  async function makeCard(cfg, hass) {
    if (!window.loadCardHelpers) throw new Error('Card helpers unavailable');
    const helpers = await window.loadCardHelpers();
    if (cfg.type && cfg.type.startsWith('custom:')) {
      await Promise.race([customElements.whenDefined(cfg.type.slice(7)), new Promise((r) => setTimeout(r, 8000))]);
    }
    const el = helpers.createCardElement(cfg);
    if (hass) el.hass = hass;
    return el;
  }

  function buildStyle() {
    const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';
    return {
      version: 8,
      sources: {
        dark: { type: 'raster', tiles: [`${ESRI}/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 16, attribution: 'Esri, HERE, Garmin, © OpenStreetMap contributors' },
        darkref: { type: 'raster', tiles: [`${ESRI}/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 16 },
        sat: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 19, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' },
        roads: { type: 'raster', tiles: [`${ESRI}/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 19 },
        labels: { type: 'raster', tiles: [`${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 19 },
        omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: '© OpenFreeMap' },
      },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#0b1424' } },
        { id: 'dark', type: 'raster', source: 'dark' },
        { id: 'darkref', type: 'raster', source: 'darkref' },
        { id: 'sat', type: 'raster', source: 'sat', layout: { visibility: 'none' } },
        { id: 'roads', type: 'raster', source: 'roads', layout: { visibility: 'none' }, paint: { 'raster-opacity': 0.55 } },
        { id: 'labels', type: 'raster', source: 'labels', layout: { visibility: 'none' } },
        {
          id: 'bld', type: 'fill-extrusion', source: 'omt', 'source-layer': 'building', minzoom: 14, layout: { visibility: 'none' },
          filter: ['!=', ['get', 'hide_3d'], true],
          paint: {
            'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6], 0, '#c9d6e3', 60, '#8fb4d9', 200, '#4fd1ff'],
            'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14, 0, 15.5, ['coalesce', ['get', 'render_height'], 6]],
            'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
            'fill-extrusion-opacity': 0.8,
          },
        },
      ],
    };
  }

  function circle(lat, lon, rM) {
    const c = [], dLat = rM / 111320, dLon = rM / (111320 * Math.cos((lat * Math.PI) / 180));
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * 2 * Math.PI;
      c.push([lon + dLon * Math.cos(a), lat + dLat * Math.sin(a)]);
    }
    return c;
  }

  // Break a trail where the phone went quiet and jumped a long way, so no fake straight lines.
  function splitLines(pts) {
    const out = [];
    let cur = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[i - 1];
      if (q && p.t - q.t > 30 * 60e3 && mi(q, p) > 1) {
        if (cur.length > 1) out.push(cur);
        cur = [];
      }
      cur.push([p.lon, p.lat]);
    }
    if (cur.length > 1) out.push(cur);
    return out;
  }

  // Top speed of a trip that a single bad GPS fix or a wrong unit can't blow up (a 1.5 mile city
  // trip once showed "top 99 mph"). Speed from movement is measured over 45+ second stretches so
  // GPS jitter averages out. A reported speed only counts when it agrees with how far they moved.
  // Drop single fixes that jump out and straight back (a bad GPS reading), for distance and speed.
  function despike(seg) {
    if (seg.length < 3) return seg;
    const out = [seg[0]];
    for (let i = 1; i < seg.length - 1; i++) {
      const p = out[out.length - 1], q = seg[i], r = seg[i + 1];
      const there = mi(p, q) + mi(q, r), direct = mi(p, r);
      const hrs = Math.max(1 / 3600, (r.t - p.t) / 3600e3);
      if (there > direct * 2.5 + 0.05 && there / hrs > 60) continue; // out and back faster than 60 mph: not a real U-turn
      out.push(q);
    }
    out.push(seg[seg.length - 1]);
    return out;
  }
  function topSpeed(seg, avgMph) {
    seg = despike(seg);
    const win = [];
    for (let i = 0, j = 1; i < seg.length - 1; i++) {
      if (j <= i) j = i + 1;
      while (j < seg.length - 1 && seg[j].t - seg[i].t < 45e3) j++;
      const dt = (seg[j].t - seg[i].t) / 3600e3;
      if (dt < 30 / 3600 || dt > 0.25) continue;
      let dd = 0;
      for (let k = i + 1; k <= j; k++) dd += mi(seg[k - 1], seg[k]);
      win.push(dd / dt);
    }
    win.sort((x, y) => x - y);
    // Second-fastest stretch, so one leftover jump in the data can't set the record.
    let vCalc = win.length ? win[Math.max(0, win.length - 2)] : 0;
    vCalc = Math.min(vCalc, Math.max(avgMph * 3, avgMph + 25), 120);
    const rep = seg.filter((p) => p.spd != null).map((p) => p.spd * 2.23694);
    if (!rep.length) return Math.max(vCalc, avgMph);
    const cap = Math.max(vCalc * 1.5 + 10, avgMph * 2.5 + 10);
    const ok = rep.filter((v) => v <= cap);
    // Most readings implausible: the tracker isn't reporting in m/s, so ignore its speeds.
    if (ok.length < rep.length * 0.7) return Math.max(vCalc, avgMph);
    return Math.max(avgMph, ok.reduce((m, v) => Math.max(m, v), 0));
  }

  // Stops = stayed within ~200 m for 8+ minutes. Trips = the movement between stops.
  function detectTrips(pts) {
    if (pts.length < 2) return [];
    const R = 0.12, MIN = 8 * 60e3;
    const stops = [];
    let a = 0;
    for (let i = 1; i <= pts.length; i++) {
      const p = pts[i];
      if (p && mi(pts[a], p) < R) continue;
      const t0 = pts[a].t, lastIn = pts[i - 1].t;
      let leave = lastIn;
      if (p) {
        const gap = p.t - lastIn;
        const travel = (mi(pts[i - 1], p) / 25) * 3600e3 + 60e3;
        if (gap > 5 * 60e3) leave = Math.max(lastIn, p.t - travel);
      } else {
        leave = Date.now();
      }
      if (leave - t0 >= MIN) stops.push({ a, b: i - 1, t0, t1: leave, open: !p });
      a = i;
    }
    const trips = [];
    const mk = (i0, i1, t0, t1, live, partial) => {
      const seg = pts.slice(i0, i1 + 1);
      if (seg.length < 2) return;
      const clean = despike(seg);
      let d = 0;
      for (let k = 1; k < clean.length; k++) d += mi(clean[k - 1], clean[k]);
      if (d < 0.25) return;
      const dur = Math.max(60e3, t1 - t0);
      const avgMph = d / (dur / 3600e3);
      trips.push({ pts: seg, t0, t1, dist: d, maxMph: topSpeed(seg, avgMph), avgMph, live, partial, from: seg[0], to: seg[seg.length - 1] });
    };
    const last = pts[pts.length - 1];
    if (!stops.length) {
      mk(0, pts.length - 1, pts[0].t, last.t, Date.now() - last.t < 15 * 60e3, true);
    } else {
      if (stops[0].a > 0) mk(0, stops[0].a, pts[0].t, stops[0].t0, false, true);
      for (let k = 0; k < stops.length - 1; k++) mk(stops[k].b, stops[k + 1].a, stops[k].t1, stops[k + 1].t0, false, false);
      const L = stops[stops.length - 1];
      if (!L.open && L.b < pts.length - 1) mk(L.b, pts.length - 1, L.t1, last.t, true, false);
    }
    return trips.reverse();
  }

  /* ---------- road snapping (public OSRM servers for now; swap for a self-hosted one later) ---------- */
  const SNAP_URL = {
    car: 'https://router.project-osrm.org/match/v1/driving/',
    foot: 'https://routing.openstreetmap.de/routed-foot/match/v1/driving/',
  };
  let snapQ = Promise.resolve();
  let lastSnapReq = 0;
  const snapMem = new Map();
  function snapQueued(fn) {
    const p = snapQ.then(async () => {
      const wait = lastSnapReq + 1100 - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      lastSnapReq = Date.now();
      return fn();
    });
    snapQ = p.catch(() => {});
    return p;
  }
  const snapKey = (t) => 'fl.snap.v2.' + Math.round(t.t0) + '.' + t.pts.length + '.' + Math.round(t.to.lat * 1e4) + '.' + Math.round(t.to.lon * 1e4);
  function snapSave(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) {
      try {
        Object.keys(localStorage).filter((k) => k.startsWith('fl.snap.')).slice(0, 40).forEach((k) => localStorage.removeItem(k));
        localStorage.setItem(key, JSON.stringify(val));
      } catch (e2) { /* storage full or unavailable */ }
    }
  }
  // Road snapping that leaves off-road stretches alone: a point counts as on a road only when the
  // matcher places it within 30 m of where the phone was, and a hop between two points only follows
  // the road when the road path is not a big detour. Everything else is drawn exactly as recorded.
  const OFFROAD_M = 30;
  async function snapTrip(t) {
    const key = snapKey(t);
    const mem = snapMem.get(key);
    if (mem && mem.coords) return mem;
    if (mem && mem.fail && Date.now() - mem.fail < 5 * 60e3) return null;
    try {
      const c = localStorage.getItem(key);
      if (c) { const v = JSON.parse(c); snapMem.set(key, v); return v; }
    } catch (e) { /* storage unavailable */ }
    const base = t.maxMph && t.maxMph < 12 ? SNAP_URL.foot : SNAP_URL.car;
    const pts = [];
    for (const p of t.pts) { const q = pts[pts.length - 1]; if (!q || mi(q, p) > 0.01) pts.push(p); }
    if (pts.length < 2) return null;
    const coords = [];
    const add = (c) => { const q = coords[coords.length - 1]; if (!q || q[0] !== c[0] || q[1] !== c[1]) coords.push(c); };
    let meters = 0, matched = false, offroad = 0;
    try {
      for (let i = 0; i < pts.length - 1; i += 89) {
        const chunk = pts.slice(i, i + 90);
        if (chunk.length < 2) break;
        let prev = 0;
        const ts = chunk.map((p) => { let v = Math.round(p.t / 1000); if (v <= prev) v = prev + 1; prev = v; return v; });
        const url = base + chunk.map((p) => p.lon.toFixed(6) + ',' + p.lat.toFixed(6)).join(';')
          + '?geometries=geojson&overview=false&steps=true&gaps=ignore'
          + '&timestamps=' + ts.join(';') + '&radiuses=' + chunk.map(() => 40).join(';');
        const res = await snapQueued(() => fetch(url).then((r) => { if (!r.ok && r.status !== 400) throw new Error('road matching ' + r.status); return r.json(); }));
        const tp = (res.code === 'Ok' && res.tracepoints) || [];
        const ms = (res.code === 'Ok' && res.matchings) || [];
        const on = chunk.map((p, k) => {
          const x = tp[k];
          return !!(x && x.location && mi(p, { lat: x.location[1], lon: x.location[0] }) * 1609.34 <= OFFROAD_M);
        });
        add([chunk[0].lon, chunk[0].lat]);
        for (let k = 0; k < chunk.length - 1; k++) {
          const a = tp[k], b = tp[k + 1], p = chunk[k], q = chunk[k + 1];
          const straight = mi(p, q) * 1609.34;
          let leg = null;
          if (on[k] && on[k + 1] && a && b && a.matchings_index === b.matchings_index && b.waypoint_index === a.waypoint_index + 1) {
            leg = ms[a.matchings_index] && ms[a.matchings_index].legs && ms[a.matchings_index].legs[a.waypoint_index];
            if (leg && leg.distance > straight * 2.5 + 150) leg = null; // road path is a big detour: they cut across
          }
          if (leg) {
            matched = true;
            meters += leg.distance || 0;
            for (const s of leg.steps || []) for (const c of (s.geometry && s.geometry.coordinates) || []) add(c);
          } else {
            offroad += straight;
            meters += straight;
            add([q.lon, q.lat]);
          }
        }
      }
    } catch (e) {
      snapMem.set(key, { fail: Date.now() });
      return null;
    }
    if (!matched && !offroad) { snapMem.set(key, { fail: Date.now() }); return null; }
    const val = { coords, miles: meters / 1609.34, offroadMiles: offroad / 1609.34 };
    snapMem.set(key, val);
    if (!t.live && matched) snapSave(key, val); // nothing matched at all: try the road service again next time
    return val;
  }

  async function driveHome(lat, lon, hLat, hLon) {
    const url = SNAP_URL.car.replace('/match/', '/route/') + lon.toFixed(5) + ',' + lat.toFixed(5) + ';' + hLon.toFixed(5) + ',' + hLat.toFixed(5) + '?overview=false';
    const res = await snapQueued(() => fetch(url).then((r) => r.json()));
    if (res.code !== 'Ok' || !res.routes || !res.routes.length) throw new Error('no route');
    return { mi: res.routes[0].distance / 1609.34, min: res.routes[0].duration / 60 };
  }

  /* ---------- check-ins: pure helpers (tests/test_checkin_card.py runs these in node) ---------- */
  const CHECKIN_FRESH_MS = 900e3;   // a location older than 15 minutes is too old to suggest a place
  const CHECKIN_FUTURE_MS = 120e3;  // a phone clock this far ahead isn't trusted either
  function checkinFresh(tstSec, now) {
    if (tstSec == null) return false;
    const t = tstSec * 1000;
    return t >= now - CHECKIN_FRESH_MS && t <= now + CHECKIN_FUTURE_MS;
  }
  // What the Check in box starts with: the place they're at, else the street address once it's known.
  // Nothing at all when the location is old (they type where they are), and never "Looking up…" or coordinates.
  function checkinSuggest(last, zoneName, geo, now) {
    const stale = !last || !checkinFresh(last.tst, now);
    if (stale) return { text: '', stale: true };
    if (zoneName) return { text: zoneName, stale: false };
    const street = geo ? geo.short || geo.addr || '' : '';
    return { text: street, stale: false };
  }
  // Trips (newest first, times in ms) and check-ins (times in seconds) in one list, newest first.
  function mergeTimeline(trips, checkins) {
    const out = (trips || []).map((t) => ({ kind: 'trip', t: t.t0, trip: t }))
      .concat((checkins || []).map((c) => ({ kind: 'checkin', t: c.tst * 1000, ci: c })));
    return out.sort((a, b) => b.t - a.t || (a.kind === b.kind ? (a.kind === 'checkin' ? b.ci.id - a.ci.id : 0) : a.kind === 'checkin' ? -1 : 1));
  }
  // Who the card opens on: a tapped check-in (?member=) wins over the card's focus option, then ?person=,
  // then the person picked under Settings -> Open on.
  function openWanted(focus, search, prefOpen) {
    const member = urlMember(search);
    if (member) return { member, person: null };
    const want = focus || new URLSearchParams(search || '').get('person') || (prefOpen && prefOpen !== 'everyone' ? prefOpen : null);
    return { member: null, person: want ? (want.startsWith('person.') ? want : 'person.' + want) : null };
  }
  // A notification for a check-in opens the card with ?member=<Family Locator member id>.
  function urlMember(search) {
    const v = new URLSearchParams(search || '').get('member');
    return v && /^[a-z0-9_]{1,64}$/.test(v) ? v : null;
  }
  // Does this map entry (a person, or a tracker shown on its own) show this Family Locator member?
  // m: the member from family_locator/members; trk: their tracker's entity id; states: Home Assistant states.
  // A member linked to a person belongs to that person only, as on the server (checkin.owner_user_id),
  // even if another person also lists their tracker.
  function memberMatches(m, trk, pid, states) {
    if (!m) return false;
    if (m.person && states[m.person]) return pid === m.person;
    if (pid === trk) return true;
    const a = states[pid] && states[pid].attributes;
    return !!(a && (a.device_trackers || []).includes(trk));
  }
  // The visible map entry for a member: their linked person, else the person using their tracker, else the tracker.
  function pidForMember(m, trk, persons, states) {
    if (!m) return null;
    if (m.person && states[m.person]) return persons.includes(m.person) ? m.person : null;
    return persons.find((p) => p !== trk && memberMatches(m, trk, p, states)) || (persons.includes(trk) ? trk : null);
  }
  // Why "Save as a place" is greyed out, or '' when it can be ticked: an old location, no name yet, the
  // name of the place you're already at, or the name of another saved place (no duplicate places).
  function saveAsPlaceBlock(text, hereName, zoneNames, stale) {
    if (stale) return 'stale';
    const key = (x) => String(x || '').trim().toLocaleLowerCase();
    const t = key(text);
    if (!t) return 'empty';
    if (hereName && t === key(hereName)) return 'here';
    if ((zoneNames || []).some((n) => key(n) === t)) return 'taken';
    return '';
  }
  /* ---------- end of check-in helpers ---------- */

  /* ---------- address + business names (public OpenStreetMap lookup for now; swap for self-hosted later) ---------- */
  const GEO_URL = 'https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18';
  let geoQ = Promise.resolve();
  let lastGeoReq = 0;
  const geoMem = new Map();
  const geoKey = (lat, lon) => 'fl.geo.' + (+lat).toFixed(4) + ',' + (+lon).toFixed(4);
  function geoCached(lat, lon) {
    const k = geoKey(lat, lon);
    if (geoMem.has(k)) return geoMem.get(k);
    try {
      const c = localStorage.getItem(k);
      if (c) { const v = JSON.parse(c); geoMem.set(k, v); return v; }
    } catch (e) { /* storage unavailable */ }
    return undefined;
  }
  function geoLabel(j) {
    const a = j.address || {};
    const street = [a.house_number, a.road].filter(Boolean).join(' ');
    const town = a.city || a.town || a.village || a.hamlet || a.suburb || '';
    const biz = j.name && j.category && !['highway', 'place', 'boundary', 'landuse', 'railway', 'natural', 'waterway'].includes(j.category) ? j.name : '';
    const addr = [street, town].filter(Boolean).join(', ') || String(j.display_name || '').split(',').slice(0, 2).join(',');
    return { name: biz, addr, road: a.road || '', short: biz || street || town || addr };
  }
  function reverseGeo(lat, lon) {
    const k = geoKey(lat, lon);
    const c = geoCached(lat, lon);
    if (c !== undefined) return Promise.resolve(c);
    if (geoMem.has(k + 'p')) return geoMem.get(k + 'p');
    const failAt = geoMem.get(k + 'f');
    if (failAt && Date.now() - failAt < 5 * 60e3) return Promise.resolve(null);
    const run = geoQ.then(async () => {
      const wait = lastGeoReq + 1200 - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      lastGeoReq = Date.now();
      const r = await fetch(`${GEO_URL}&lat=${(+lat).toFixed(5)}&lon=${(+lon).toFixed(5)}`);
      if (!r.ok) throw new Error('address lookup ' + r.status);
      return r.json();
    });
    geoQ = run.catch(() => {});
    const p = run.then((j) => {
      const v = j && !j.error ? geoLabel(j) : null;
      geoMem.set(k, v);
      try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full */ }
      return v;
    }).catch(() => { geoMem.set(k + 'f', Date.now()); return null; })
      .finally(() => geoMem.delete(k + 'p'));
    geoMem.set(k + 'p', p);
    return p;
  }

  /* ---------- alert rules ---------- */
  const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  const DAY_NAME_EN = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
  const DAY_NAME = new Proxy(DAY_NAME_EN, { get: (o, k) => (o[k] == null ? undefined : tr(o[k])) });
  const RULE_ICON = { arrive: 'mdi:map-marker-check', arrive_leave: 'mdi:map-marker-radius', leave: 'mdi:map-marker-off', not_left: 'mdi:clock-alert-outline', not_arrived: 'mdi:clock-alert-outline', speeding: 'mdi:speedometer' };
  const fmtClock = (hhmm) => {
    const [hh, mm] = String(hhmm || '00:00').split(':').map(Number);
    const d = new Date();
    d.setHours(hh || 0, mm || 0, 0, 0);
    return d.toLocaleTimeString(LOC(), { hour: 'numeric', minute: '2-digit', hour12: H12() });
  };
  const subsOf = (m) => m.subs || (m.owner ? { [m.owner]: m.notify || [] } : {});
  const peopleOf = (m) => (Array.isArray(m.people) && m.people.length ? m.people : m.person ? [m.person] : []);
  const daysLabel = (days) => {
    const s = DAYS.filter((d) => (days || []).includes(d));
    if (s.length === 7) return tr('Every day');
    if (s.join() === 'mon,tue,wed,thu,fri') return tr('Weekdays (Mon–Fri)');
    if (s.join() === 'sat,sun') return tr('Weekends');
    return s.map((d) => DAY_NAME[d]).join(', ');
  };

  /* ---------------- Family Locator page ---------------- */
  const PM_CSS = `
  :host{display:block;height:100%}
  .wrap{height:100%;box-sizing:border-box;display:flex;flex-direction:column;gap:12px;padding:14px 16px 30px;color:#e8f4ff;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
    background:radial-gradient(1200px 600px at 85% -10%,rgba(40,120,200,.28),transparent 60%),radial-gradient(900px 500px at -10% 110%,rgba(120,60,220,.22),transparent 60%),#070d18}
  header{display:flex;align-items:center;gap:10px;position:relative}
  .wrap.compact-header,.wrap.mobile.compact-header{position:relative;padding-top:0}
  .compact-header header{position:absolute;top:106px;left:8px;right:8px;justify-content:center;z-index:5;pointer-events:none}
  .compact-header .people-heading{display:flex;align-items:center;justify-content:space-between;gap:6px;letter-spacing:normal}
  .compact-header .people-heading .hours{margin-left:auto}
  .compact-header header>*{pointer-events:auto}
  .compact-header header .back,.compact-header header .ttl{display:none}
  .more{all:unset;cursor:pointer;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;color:#9fd8ff;flex:0 0 auto;-webkit-tap-highlight-color:transparent}
  .more:hover,.more.on{background:rgba(79,209,255,.12)}
  .menu{display:none;position:absolute;right:0;top:52px;z-index:30;min-width:230px;background:rgba(10,20,36,.97);border:1px solid rgba(79,209,255,.35);border-radius:14px;box-shadow:0 18px 40px rgba(0,0,0,.5);overflow:hidden}
  .menu.show{display:block}
  .menu button{all:unset;box-sizing:border-box;cursor:pointer;width:100%;display:flex;align-items:center;gap:12px;padding:13px 16px;font:600 15px system-ui,sans-serif;color:#e8f4ff;border-bottom:1px solid rgba(79,209,255,.12)}
  .menu button:last-child{border-bottom:0}
  .menu button:hover{background:rgba(79,209,255,.1)}
  .menu ha-icon{color:#4fd1ff;--mdc-icon-size:20px}
  .menu .ver{margin-left:auto;font-size:12px;padding:2px 8px;border-radius:8px;background:rgba(60,220,140,.15);color:#7ff0b4}
  .menu .ver.up{background:rgba(255,176,32,.18);color:#ffc24d}
  .pref{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 2px;border-bottom:1px solid rgba(79,209,255,.1)}
  .pref label{font-size:15px;color:#e8f4ff}
  .pref .d{display:block;font-size:12.5px;color:#8ea6bd;margin-top:2px;font-weight:400}
  .pref select{max-width:56%;background:rgba(8,18,32,.8);color:#e8f4ff;border:1px solid rgba(79,209,255,.3);border-radius:10px;padding:8px 10px;font:14px system-ui,sans-serif}
  .pref input[type=color]{width:44px;height:30px;border:1px solid rgba(79,209,255,.3);border-radius:8px;background:none;padding:2px}
  .pref input[type=checkbox]{width:22px;height:22px;accent-color:#4fd1ff}
  .chk2{display:flex;gap:12px;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(79,209,255,.12);margin:8px 0;font-size:14px;line-height:1.4}
  .chk2 ha-icon{flex:0 0 auto;--mdc-icon-size:20px}
  .chk2.bad ha-icon{color:#ffb020}.chk2.ok ha-icon{color:#3bd48a}.chk2.info ha-icon{color:#4fd1ff}
  .chk2 b{display:block;margin-bottom:2px}
  .chk2 .btn{margin-top:8px}
  details.faq{border-bottom:1px solid rgba(79,209,255,.1);padding:10px 2px}
  details.faq summary{cursor:pointer;font-size:14.5px;font-weight:600;color:#e8f4ff;list-style:none}
  details.faq summary::before{content:'▸ ';color:#4fd1ff}
  details.faq[open] summary::before{content:'▾ '}
  details.faq p{margin:8px 0 2px;font-size:13.5px;line-height:1.5;color:#b8c9da}
  .newl{margin:6px 0 0;padding-left:20px;font-size:14px;line-height:1.55;color:#cfe0ef}
  .newl li{margin:4px 0}
  .link{color:#4fd1ff;text-decoration:none;font-weight:600}
  .rangebox{margin:10px 0;padding:12px;border-radius:14px;background:rgba(255,255,255,.04);border:1px solid rgba(79,209,255,.15)}
  .rg{display:flex;gap:10px;flex-wrap:wrap;margin:8px 0}
  .rg label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:#8ea6bd;flex:1;min-width:140px}
  .rg input{background:rgba(8,18,32,.8);color:#e8f4ff;border:1px solid rgba(79,209,255,.3);border-radius:10px;padding:8px;font:14px system-ui,sans-serif;color-scheme:dark}
  .legend{display:flex;gap:16px;margin-top:8px;font-size:13px;color:#b8c9da}
  .legend i{display:inline-block;width:22px;height:6px;border-radius:3px;margin-right:6px;vertical-align:middle}
  .back{all:unset;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;width:48px;height:48px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.06);border:1px solid rgba(79,209,255,.3);color:#4fd1ff;flex:0 0 auto}
  .ttl{flex:1;display:flex;align-items:center;gap:8px;font-size:20px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;min-width:0}
  .ttl span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ttl ha-icon{color:#4fd1ff;filter:drop-shadow(0 0 6px #4fd1ff);flex:0 0 auto}
  .seg{display:flex;background:rgba(8,18,32,.75);border:1px solid rgba(79,209,255,.3);border-radius:12px;padding:3px;backdrop-filter:blur(8px)}
  .seg button{border:0;background:none;color:#9fb6cc;font:600 13px system-ui,sans-serif;padding:7px 11px;border-radius:9px;cursor:pointer;display:flex;align-items:center;gap:5px}
  .seg button ha-icon{--mdc-icon-size:16px}
  .seg button.on{background:rgba(79,209,255,.22);color:#fff;box-shadow:inset 0 0 0 1px rgba(79,209,255,.6)}
  .body{flex:1;min-height:0;display:grid;grid-template-columns:1.75fr 1fr;gap:14px}
  .mapbox{position:relative;min-height:0;border-radius:18px;overflow:hidden;border:1px solid rgba(79,209,255,.3);box-shadow:0 0 30px rgba(79,209,255,.14);background:#0b1424}
  .map{position:absolute;inset:0}
  .map canvas{touch-action:none;outline:none}
  .map>*{--ha-card-border-radius:0;--ha-card-border-width:0;--ha-card-box-shadow:none}
  .modes{position:absolute;top:10px;right:10px;z-index:3}
  .recenter{all:unset;position:absolute;top:58px;right:10px;z-index:3;width:38px;height:38px;border-radius:12px;display:grid;place-items:center;cursor:pointer;background:rgba(8,18,32,.75);border:1px solid rgba(79,209,255,.3);color:#4fd1ff;backdrop-filter:blur(8px)}
  .xmas{display:none}
  .wrap.holiday .xmas{display:block}
  .xmas .xl{position:absolute;z-index:3;pointer-events:none}
  .xmas .xl.top{top:-6px;left:0;right:0;height:34px}
  .xmas .xl.bot{bottom:-8px;left:0;right:0;height:34px;transform:scaleY(-1)}
  .xmas .xl.lft{left:-6px;top:0;bottom:0;width:34px}
  .xmas .xl.rgt{right:-6px;top:0;bottom:0;width:34px;transform:scaleX(-1)}
  .xmas .bulb{animation:fltw 2.4s ease-in-out infinite}
  @keyframes fltw{0%,100%{opacity:1}50%{opacity:.45}}
  @media (prefers-reduced-motion: reduce){.xmas .bulb{animation:none}}
  .wrap.holiday .maplibregl-ctrl-top-left{margin:16px 0 0 16px}
  .wrap.holiday .maplibregl-ctrl-bottom-right,.wrap.holiday .maplibregl-ctrl-bottom-left{margin:0 16px 14px}
  .wrap.holiday .modes{top:20px;right:20px}
  .wrap.holiday .recenter{top:68px;right:20px}
  .pm .pav.sleighing{background:#b3122e}
  .pm .pav .sleigh{width:32px;height:32px}
  .pm .hat{position:absolute;left:20px;top:-15px;width:28px;height:21px;transform:rotate(20deg);pointer-events:none;z-index:2}
  .xmasline{margin:4px 0 10px;padding:10px 12px;border-radius:12px;background:linear-gradient(90deg,rgba(179,18,46,.25),rgba(22,128,60,.25));border:1px solid rgba(255,255,255,.12);font-size:13px;display:flex;align-items:center;gap:8px}
  .xmasline .lnk{all:unset;margin-left:auto;font-size:12px;color:#9fb3c8;text-decoration:underline;cursor:pointer}
  .playbar{position:absolute;left:10px;bottom:10px;z-index:4;display:none;align-items:center;gap:8px;padding:6px 10px;border-radius:14px;background:rgba(8,18,32,.88);border:1px solid rgba(79,209,255,.45);backdrop-filter:blur(10px);max-width:calc(100% - 20px);box-sizing:border-box}
  .playbar.show{display:flex}
  .playbar button{all:unset;cursor:pointer;color:#4fd1ff;display:grid;place-items:center}
  .playbar .pp{width:32px;height:32px;border-radius:50%;background:rgba(79,209,255,.15)}
  .playbar input[type=range]{flex:1;min-width:70px;width:140px;accent-color:#4fd1ff}
  .playbar .pt{font-size:12px;color:#c5d6e6;white-space:nowrap;min-width:64px}
  .playbar .rate{font-size:12px;font-weight:600;padding:3px 7px;border-radius:8px;border:1px solid rgba(79,209,255,.35)}
  .playdot{width:18px;height:18px;border-radius:50%;background:#4fd1ff;border:3px solid #fff;box-shadow:0 0 0 5px rgba(79,209,255,.3),0 2px 8px rgba(0,0,0,.6);position:relative}
  .playdot span{position:absolute;bottom:26px;left:50%;transform:translateX(-50%);white-space:nowrap;font-size:12px;font-weight:600;padding:3px 8px;border-radius:8px;background:rgba(8,18,32,.92);border:1px solid rgba(79,209,255,.45);color:#fff}
  .mapnote{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);z-index:4;display:none;padding:8px 14px;border-radius:12px;background:rgba(8,18,32,.88);border:1px solid rgba(79,209,255,.4);font-size:13px;max-width:85%;text-align:center}
  .mapnote.show{display:block}
  .tripcard{position:absolute;left:10px;right:10px;bottom:10px;z-index:4;display:none;padding:12px 14px;border-radius:16px;background:rgba(8,18,32,.88);border:1px solid rgba(79,209,255,.45);backdrop-filter:blur(10px);box-shadow:0 0 20px rgba(0,0,0,.4)}
  .tripcard.show{display:block}
  .tclose{all:unset;position:absolute;top:8px;right:8px;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;cursor:pointer;background:rgba(255,255,255,.08);color:#c5d6e6}
  .route{display:flex;align-items:center;gap:6px;font-size:14px;font-weight:600;color:#e8f4ff;min-width:0;flex-wrap:wrap;margin-top:4px}
  .route ha-icon{--mdc-icon-size:16px;color:#7fa3c2}
  .route.big{font-size:15px;padding-right:34px}
  .route .dot{width:10px;height:10px;border-radius:50%;display:inline-block;border:2px solid #fff}
  .dot.a{background:#3ddc84}.dot.b{background:#ff5470}
  .sub{font-size:12px;color:#8aa3b8;margin-top:3px}
  .stats{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:10px}
  .stats div{background:rgba(255,255,255,.05);border-radius:10px;padding:6px 4px;text-align:center}
  .stats b{display:block;font-size:17px;color:#fff}
  .stats span{font-size:11px;color:#8aa3b8;text-transform:uppercase;letter-spacing:.06em}
  .side{min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding-right:2px}
  .sec{font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:#7fa3c2;margin:6px 2px 0}
  .person,.trip,.allback{all:unset;box-sizing:border-box;cursor:pointer}
  .person{display:flex;gap:12px;padding:12px;border-radius:16px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08);transition:all .2s}
  .person:active,.trip:active{transform:scale(.99)}
  .av{position:relative;flex:0 0 46px;height:46px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(135deg,#1f6fb2,#6a3fd1);font-weight:700;font-size:16px;box-shadow:0 0 0 2px var(--c,#4fd1ff)}
  .av img{width:100%;height:100%;border-radius:50%;object-fit:cover}
  .av i{position:absolute;right:-2px;bottom:-2px;width:13px;height:13px;border-radius:50%;border:2px solid #070d18;background:#6b7c8f}
  .av.sm{flex-basis:38px;height:38px;font-size:14px}
  .home .av i{background:#3ddc84;box-shadow:0 0 8px #3ddc84}.away .av i{background:#ffb020}.zone .av i{background:#4fd1ff;box-shadow:0 0 8px #4fd1ff}.off .av i{background:#ff6b6b}.drive .av i{background:#c084fc;box-shadow:0 0 8px #c084fc}
  .info{flex:1;min-width:0}
  .row1{display:flex;justify-content:space-between;gap:8px;align-items:baseline}
  .nm{font-weight:700;font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .st{font-size:13px;font-weight:700;color:#4fd1ff;white-space:nowrap}
  .home .st{color:#3ddc84}.away .st{color:#ffb020}.off .st{color:#ff7a7a}.drive .st{color:#c084fc}
  .addr{font-size:13px;color:#c5d6e6;margin-top:4px;display:flex;gap:4px;align-items:flex-start;line-height:1.35}
  .addr ha-icon{--mdc-icon-size:15px;color:#7fa3c2;flex:0 0 auto}
  .chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
  .chip{display:inline-flex;align-items:center;gap:4px;font-size:12px;padding:3px 8px;border-radius:999px;background:rgba(255,255,255,.07);color:#d7e6f3}
  .chip ha-icon{--mdc-icon-size:14px}
  .chip.moving{background:rgba(79,209,255,.22);color:#fff}.chip.low{background:rgba(255,90,90,.2);color:#ffb3b3}.chip.dim{color:#8aa3b8}
  .chip.go{background:rgba(79,209,255,.14);color:#4fd1ff}
  .chip.bad{background:rgba(255,90,90,.18);color:#ffb3b3}
  .dweek{display:flex;align-items:center;justify-content:space-between;gap:8px;text-align:center;padding:4px 0}
  .dweek button[disabled]{opacity:.3;pointer-events:none}
  .dtiles{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
  .dtile{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:2px;padding:10px 4px;border-radius:14px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08);text-align:center}
  .dtile.on{border-color:#4fd1ff;background:rgba(79,209,255,.12)}
  .dtile ha-icon{--mdc-icon-size:18px;color:#7fa3c2}
  .dtile b{font-size:20px;color:#fff}
  .dtile b i{font-style:normal;font-size:11px;margin-left:3px}.dtile b i.up{color:#ff8a8a}.dtile b i.down{color:#3ddc84}
  .dtile span{font-size:11px;color:#8aa3b8;line-height:1.2}
  .dchart{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;align-items:end;padding:4px 2px 0}
  .dbar{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:4px}
  .dbar div{width:60%;border-radius:6px 6px 2px 2px;background:rgba(127,163,194,.45)}
  .dbar.on div{background:#4fd1ff}
  .dbar b{font-size:13px;color:#fff}.dbar span{font-size:11px;color:#8aa3b8;text-align:center}
  .help{font-size:12px;color:#ffcf8a;margin-top:6px;line-height:1.4}
  .place{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.06)}
  .place ha-icon{color:#4fd1ff}
  .pn{flex:1;font-weight:600}
  .pw{font-size:13px;color:#c5d6e6;text-align:right}
  .dim{color:#6f879c}
  .hint{font-size:12px;color:#7fa3c2;padding:4px 2px 8px;line-height:1.4}
  .empty{padding:14px;border-radius:14px;background:rgba(255,255,255,.04);color:#c5d6e6;font-size:14px}
  .sech{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:6px}
  .form{display:flex;flex-direction:column;gap:9px;padding:14px;border-radius:16px;background:rgba(255,255,255,.04);border:1px solid rgba(79,209,255,.25)}
  .fh{font-size:18px;font-weight:700}
  label.f{font-size:12px;color:#7fa3c2;text-transform:uppercase;letter-spacing:.1em;margin-top:4px}
  .in{box-sizing:border-box;width:100%;min-width:0;padding:10px 12px;border-radius:12px;background:#0f1b2d;border:1px solid rgba(79,209,255,.3);color:#e8f4ff;font:15px system-ui,sans-serif;outline:none}
  .in:focus{border-color:#4fd1ff}
  .row{display:flex;gap:8px;align-items:center}
  .row .in{flex:1}
  .days{display:flex;gap:6px;flex-wrap:wrap}
  .day,.btn,.geo{all:unset;box-sizing:border-box;cursor:pointer}
  .day{padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.06);font-weight:600;font-size:13px;color:#9fb6cc}
  .day.on{background:rgba(79,209,255,.25);color:#fff;box-shadow:inset 0 0 0 1px #4fd1ff}
  .btn{text-align:center;padding:11px 14px;border-radius:12px;font-weight:700;font-size:14px;background:#4fd1ff;color:#04121f;display:inline-flex;align-items:center;justify-content:center;gap:6px;flex:1}
  .btn ha-icon{--mdc-icon-size:18px}
  .btn.ghost{background:rgba(255,255,255,.08);color:#c5d6e6}
  .btn.small{padding:6px 10px;font-size:13px;flex:0 0 auto;border-radius:10px}
  .btn.danger{color:#ff8a8a}
  .chk{display:flex;align-items:center;gap:8px;font-size:14px;color:#e8f4ff}
  .chk input{width:18px;height:18px;accent-color:#4fd1ff}
  .row.acts{flex-wrap:wrap}
  .maponly .side,.maponly .hours{display:none}
  .maponly .body{display:flex;flex-direction:column}
  .maponly .mapbox{flex:1;min-height:320px}
  @media (max-width:700px) and (orientation:portrait){
    .maponly .mapbox{height:calc(100vh - 140px);height:calc(100dvh - 140px)}
  }
  .picks{display:flex;flex-direction:column;gap:6px;padding:2px 0 4px 26px}
  .geo{display:block;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.05);font-size:13px;line-height:1.35}
  .msg{font-size:13px;color:#ffcf8a;line-height:1.4}
  .rule{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.06)}
  .rule>ha-icon{color:#4fd1ff;flex:0 0 auto}
  .rule .rt{flex:1;min-width:0;font-size:14px;font-weight:600}
  .rule.off{opacity:.55}
  .place .btn.small{margin-left:6px}
  .dd{all:unset;box-sizing:border-box;cursor:pointer;-webkit-tap-highlight-color:transparent;display:flex;align-items:center;gap:10px;width:100%;padding:12px 14px;margin-top:6px;border-radius:14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08)}
  .dd .ddt{font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:#7fa3c2}
  .dd .dds{flex:1;text-align:right;font-size:13px;color:#c5d6e6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .dd.warn .dds{color:#ffb020}
  .dd ha-icon,.phr ha-icon{color:#7fa3c2;transition:transform .2s;flex:0 0 auto}
  .dd.open ha-icon,.ph.open .phr ha-icon{transform:rotate(180deg)}
  .ddb{display:flex;flex-direction:column;gap:8px;margin-top:8px}
  .ddb .row{flex-wrap:wrap}
  .ph{border-radius:14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.06)}
  .phr{all:unset;box-sizing:border-box;cursor:pointer;-webkit-tap-highlight-color:transparent;display:flex;align-items:center;gap:10px;width:100%;padding:11px 12px}
  .phr .pn{flex:0 1 auto;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .phr .pw{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ph .dot{width:9px;height:9px;border-radius:50%;flex:0 0 auto}
  .ph .dot.ok{background:#3ddc84;box-shadow:0 0 6px #3ddc84}
  .ph .dot.bad{background:#ffb020;box-shadow:0 0 6px #ffb020}
  .phx{padding:0 12px 10px 31px;display:flex;flex-direction:column;gap:8px}
  .phx .pw{text-align:left}
  .phx .pw.warnx{color:#ffb020}
  .srcopt.cur{border:1px solid rgba(61,220,132,.5);border-radius:14px}
  .srcopt.off{opacity:.55;cursor:default}
  .srcopt{background:rgba(255,255,255,.04);border-radius:14px}
  .srcopt ha-icon{color:#4fd1ff}
  .form.warn .wi,.warn .wi{display:flex;gap:10px;align-items:flex-start;font-size:14px;line-height:1.45;margin:4px 0}
  .form.warn .wi ha-icon{flex:0 0 auto;--mdc-icon-size:20px}
  .form.warn .fh ha-icon{--mdc-icon-size:22px;vertical-align:-4px}
  .crosshair{position:absolute;left:50%;top:50%;width:30px;height:30px;margin:-15px 0 0 -15px;z-index:3;pointer-events:none;display:none;border:2px solid #fff;border-radius:50%;box-shadow:0 0 0 2px rgba(0,0,0,.4),0 0 12px #4fd1ff}
  .crosshair::after{content:'';position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:#4fd1ff}
  .crosshair.show{display:block}
  .lite .hours{display:none}
  .kid{display:inline-block;margin-left:6px;padding:1px 6px;border-radius:6px;background:rgba(255,176,32,.2);color:#ffb020;font-size:11px;font-weight:700;letter-spacing:.06em;vertical-align:middle}
  .allback{display:inline-flex;align-items:center;gap:2px;color:#4fd1ff;font-weight:600;font-size:14px;padding:4px 2px}
  .tphead{display:flex;align-items:center;gap:12px;padding:4px 2px}
  .trip{display:block;padding:12px;border-radius:16px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08);transition:all .2s}
  .trip.sel{border-color:#4fd1ff;background:rgba(79,209,255,.1);box-shadow:0 0 18px rgba(79,209,255,.25)}
  .trip.live{border-color:rgba(61,220,132,.6)}
  .follow{display:flex;gap:14px;align-items:center;padding-right:34px}
  .spd{flex:0 0 76px;height:76px;border-radius:50%;border:3px solid #4fd1ff;display:grid;place-content:center;text-align:center;box-shadow:0 0 18px rgba(79,209,255,.45);background:rgba(79,209,255,.08)}
  .spd b{font-size:28px;line-height:1;color:#fff}
  .spd span{font-size:11px;color:#8aa3b8;text-transform:uppercase;letter-spacing:.08em}
  .fi{min-width:0;flex:1}
  .mode{display:flex;gap:6px;align-items:center;font-weight:700;font-size:15px;color:#3ddc84}
  .mode ha-icon{--mdc-icon-size:18px}
  .mode.stopped{color:#ffb020}
  .where{font-size:15px;font-weight:600;margin-top:3px;color:#e8f4ff;line-height:1.3}
  .where .sub{font-weight:400;font-size:13px;color:#c5d6e6}
  .chip.follow-go{background:rgba(61,220,132,.18);color:#3ddc84}
  .tt{display:flex;justify-content:space-between;font-size:13px;color:#9fb6cc;font-weight:600}
  .lv{color:#3ddc84;animation:blink 1.6s infinite}
  @keyframes blink{50%{opacity:.4}}
  .pm{position:absolute;width:44px;height:44px;cursor:pointer}
  .pm .pav{position:absolute;inset:0;border-radius:50%;border:3px solid var(--c);background:#0b1424;display:grid;place-items:center;font:700 14px system-ui,sans-serif;color:#fff;box-shadow:0 0 14px var(--c);overflow:hidden}
  .pm .pav img{width:100%;height:100%;object-fit:cover}
  :host([offscreen]) *{animation-play-state:paused!important}
  .pm .pulse{position:absolute;inset:-10px;border-radius:50%;background:var(--c);opacity:.35;animation:pulse 2.2s ease-out infinite;pointer-events:none}
  @keyframes pulse{0%{transform:scale(.5);opacity:.5}100%{transform:scale(1.6);opacity:0}}
  .pm .pst{position:absolute;bottom:52px;left:50%;transform:translateX(-50%);white-space:nowrap;padding:3px 8px;border-radius:10px;background:rgba(8,18,32,.92);border:1px solid rgba(255,255,255,.18);font:600 11.5px system-ui,sans-serif;color:#e8f4ff;box-shadow:0 2px 8px rgba(0,0,0,.4);pointer-events:none}
  .pm .pst.drive{color:#3ddc84;border-color:rgba(61,220,132,.5)}
  .pm .pst.home{color:#4fd1ff}
  .pm .pst.off{color:#ffb020;border-color:rgba(255,176,32,.5)}
  .pm .ptag{position:absolute;top:50px;left:50%;transform:translateX(-50%);white-space:nowrap;padding:2px 8px;border-radius:8px;background:rgba(8,18,32,.88);border:1px solid var(--c);font:600 12px system-ui,sans-serif;color:#fff}
  .pm .needle{display:none;position:absolute;left:50%;top:50%;height:2px;margin-top:-1px;transform-origin:0 50%;background:var(--c);box-shadow:0 0 4px rgba(0,0,0,.8);pointer-events:none;z-index:-1}
  .pm .needle::after{content:'';position:absolute;right:-5px;top:-4px;width:10px;height:10px;border-radius:50%;background:var(--c);border:2px solid #fff;box-sizing:border-box;box-shadow:0 0 6px rgba(0,0,0,.7)}
  .pm.grp .needle{display:block}
  .pm.grp .pulse,.pm.grp .pst{display:none}
  .pm.grp .ptag{top:46px;font-size:11px;padding:1px 6px}
  .pm.grp:hover,.pm.grp.top{z-index:5}
  .pin{width:16px;height:16px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 10px rgba(0,0,0,.7)}
  .pin.a{background:#3ddc84}.pin.b{background:#ff5470}
  .evm{width:26px;height:26px;border-radius:50%;background:#e5333f;border:2px solid #fff;box-shadow:0 0 0 4px rgba(229,51,63,.3),0 2px 8px rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;cursor:pointer;color:#fff}
  .evm.speeding{background:#f59e0b;box-shadow:0 0 0 4px rgba(245,158,11,.3),0 2px 8px rgba(0,0,0,.6)}
  .evm ha-icon{--mdc-icon-size:15px}
  .evm.on{transform:scale(1.25)}
  .evpop{position:absolute;transform:translate(-50%,calc(-100% - 22px));background:#0f1726;color:#e9f1ff;border:1px solid rgba(255,255,255,.14);border-radius:12px;padding:9px 12px;font-size:13px;line-height:1.35;white-space:nowrap;box-shadow:0 8px 24px rgba(0,0,0,.55);pointer-events:none;z-index:5}
  .evpop b{display:block;font-size:14px;margin-bottom:2px}.evpop b.r{color:#ff6b75}.evpop b.o{color:#fbbf24}
  .updbar{display:flex;align-items:center;gap:10px;margin:2px 0 12px;padding:10px 12px;border-radius:14px;background:linear-gradient(90deg,rgba(79,209,255,.16),rgba(86,240,168,.12));border:1px solid rgba(79,209,255,.35)}
  .updbar ha-icon{color:#4fd1ff;--mdc-icon-size:26px;flex:none}
  .updbar .t{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;font-size:13px}
  .updbar .t b{font-size:14px}.updbar .t span{opacity:.8}.updbar .lnk{background:none;border:0;padding:0;font:inherit;color:#4fd1ff;text-decoration:underline;cursor:pointer}
  .dfilter{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:14px 0 2px;padding:10px 12px;border-radius:12px;background:rgba(79,209,255,.08);border:1px solid rgba(79,209,255,.25);font-size:13px;color:#cfe9ff}
  .chip.bad.hl{box-shadow:0 0 0 2px #ff6b75 inset;color:#fff}
  .trip.drv{cursor:pointer;text-align:left;width:100%;font:inherit;color:inherit}
  .trip.drv .go{margin-left:auto;font-size:12px;color:var(--accent,#4fd1ff);display:flex;align-items:center;gap:3px}
  .maplibregl-ctrl-group{background:rgba(8,18,32,.8)!important;border:1px solid rgba(79,209,255,.3);box-shadow:none!important}
  .maplibregl-ctrl-group button+button{border-top:1px solid rgba(79,209,255,.2)!important}
  .maplibregl-ctrl-group button .maplibregl-ctrl-icon{filter:invert(1) hue-rotate(180deg)}
  .maplibregl-ctrl-attrib{background:rgba(8,18,32,.7)!important;color:#9fb6cc}
  .maplibregl-ctrl-attrib a{color:#9fb6cc}
  .wrap.mobile{height:auto;min-height:100%;padding:12px 12px 56px}
  .mobile .body{display:flex;flex-direction:column}
  .mobile .mapbox{height:56vh;flex:0 0 auto}
  .mobile .side{overflow:visible}
  .mobile .ttl{font-size:17px}
  .mobile .seg button{padding:7px 9px}
  .mobile .modes span{display:none}
  .mobile .stats b{font-size:15px}
  @media (max-width:700px) and (orientation:portrait){
    .wrap{height:auto;min-height:100%;padding:12px 12px 56px}
    .body{display:flex;flex-direction:column}
    .mapbox{height:56vh;flex:0 0 auto}
    .side{overflow:visible}
    .ttl{font-size:17px}
    .seg button{padding:7px 9px}
    .modes span{display:none}
    .stats b{font-size:15px}
  }`;

  class PeopleMapCard extends HTMLElement {
    setConfig(c) {
      this._config = Object.assign({ hours: 24 }, c || {});
      this._root?.querySelector('.wrap')?.classList.toggle('compact-header', this._config.hide_header === true);
      this._placeHours();
      this._hours = Number(this._config.hours) || 24;
      let m = null;
      try { m = localStorage.getItem('familyLocator.mode'); } catch (e) { m = null; }
      this._mode = ['map', 'sat', '3d'].includes(m) ? m : this._config.map_mode || 'sat';
      this._panel = 'people';
      this._person = null;
      this._trip = null;
      this._hist = {};
      this._markers = {};
      this._pins = {};
      this._persons = [];
      this._me = null;        // what this login may see and do (from Family Locator)
      this._hidden = [];      // people an admin hid from the map (from Family Locator)
      this._meReady = false;
      this._followTrail = false;
      this._resetFrame();
      this._sig = '';
    }
    set hass(h) {
      if (!this._prefAsked && h.callWS) {
        this._prefAsked = true;
        h.callWS({ type: 'frontend/get_user_data', key: 'family_locator' })
          .then((r) => { Object.assign(PREF, (r && r.value) || {}); this._prefsOk = true; this._prefsLoaded(); })
          .catch(() => this._prefsLoaded());
      }
      const u = PREF.units !== 'auto' ? PREF.units : this._config.units;
      U.metric = u === 'metric' || (u !== 'imperial' && !!(h.config && h.config.unit_system && h.config.unit_system.length === 'km'));
      this._raw = h;
      this._hass = thingView(flView(h), this._things);
      // Language: the card's `language:` option, else the user's Home Assistant language.
      const cl = PREF.lang !== 'auto' ? PREF.lang : this._config.language;
      loadLang(cl && cl !== 'auto' ? cl : (h.locale && h.locale.language) || h.language, () => this._langReady());
      if (!this._root) this._init();
      else if (this._lang !== I18N.lang) this._langReady();
      if (this._fbMap) this._fbMap.hass = h;
      this._queue();
    }
    // perf: only refresh the map while its page is on screen, and at most once a second
    _queue() {
      if (!this._io) {
        this._io = new IntersectionObserver((es) => {
          const v = es.some((e) => e.isIntersecting);
          if (v === this._vis) return;
          this._vis = v; this.toggleAttribute('offscreen', !v);
          if (v) { this._sig = ''; this._update(); if (this._mapObj) this._mapObj.resize(); }
        });
        this._io.observe(this);
      }
      if (this._vis === false && this._mapReady) return;
      if (this._qt) return;
      this._qt = setTimeout(() => { this._qt = null; this._update(); }, this._mapReady ? 1000 : 50);
    }
    getCardSize() { return 10; }
    connectedCallback() {
      // A check-in notification tapped while the dashboard is already open changes the URL, not the card.
      if (!this._onUrl) this._onUrl = () => this._ciFromUrl();
      window.addEventListener('location-changed', this._onUrl);
      window.addEventListener('popstate', this._onUrl);
      clearInterval(this._tick);
      this._tick = setInterval(() => { if (this._vis === false) return; this._sig = ''; this._update(); }, 30000);
      if (this._mapObj) setTimeout(() => this._mapObj.resize(), 150);
    }
    disconnectedCallback() {
      if (this._onUrl) { window.removeEventListener('location-changed', this._onUrl); window.removeEventListener('popstate', this._onUrl); }
      if (this._ciClose) this._ciClose();
      this._playStop(true);
      clearTimeout(this._frameTimer);
      this._frameTimer = null; clearInterval(this._tick); }

    _init() {
      this._startSearch = location.search;
      this._root = this.attachShadow({ mode: 'open' });
      this._lang = I18N.lang;
      const mobile = this._stacked();
      const modes = [['map', 'mdi:map', tr('Map')], ['sat', 'mdi:satellite-variant', tr('Satellite')], ['3d', 'mdi:city-variant-outline', tr('3D')]];
      this._root.innerHTML = `<link rel="stylesheet" href="${ML_CSS}"><style>${PM_CSS}</style>
        <div class="wrap ${mobile ? 'mobile' : ''} ${this._lite() ? 'lite' : ''} ${this._config.map_only ? 'maponly' : ''} ${this._config.hide_header === true ? 'compact-header' : ''}">
          <header>
            <button class="back" title="${tr('Back')}"><ha-icon icon="mdi:chevron-left"></ha-icon></button>
            <div class="ttl"><ha-icon icon="mdi:radar"></ha-icon><span class="ttlt">${esc(this._config.title || tr('Family Locator'))}</span></div>
            <div class="seg hours">${[[24, '24h'], [72, '3d'], [168, '7d']].map(([v, l]) => `<button data-h="${v}">${tr(l)}</button>`).join('')}</div>
            <button class="more" title="${tr('More')}"><ha-icon icon="mdi:dots-vertical"></ha-icon></button>
            <div class="menu"></div>
          </header>
          <div class="body">
            <div class="mapbox">
              <div class="map"></div>
              <div class="seg modes">${modes.map(([v, i, l]) => `<button data-m="${v}"><ha-icon icon="${i}"></ha-icon><span>${l}</span></button>`).join('')}</div>
              <button class="recenter" title="${tr('Re-center')}"><ha-icon icon="mdi:crosshairs-gps"></ha-icon></button>
              <div class="crosshair"></div>
              <div class="xmas"><div class="xl top">${lightString(true, 14, 0)}</div><div class="xl bot">${lightString(true, 14, 3)}</div><div class="xl lft">${lightString(false, 16, 2)}</div><div class="xl rgt">${lightString(false, 16, 4)}</div></div>
              <div class="tripcard"></div>
              <div class="playbar"></div>
              <div class="mapnote"></div>
            </div>
            <div class="side"></div>
          </div>
        </div>`;
      const r = this._root;
      // Tap = pointerup on touch screens (some wall-display browsers drop the click); ignore the click that follows.
      const bk = r.querySelector('.back');
      const fireBack = () => { const t = Date.now(); if (t - (this._bkAt || 0) < 600) return; this._bkAt = t; this._goBack(); };
      bk.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') fireBack(); });
      bk.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); fireBack(); }, { passive: false });
      bk.addEventListener('click', fireBack);
      r.querySelectorAll('.hours button').forEach((b) => b.addEventListener('click', () => {
        this._hours = +b.dataset.h;
        this._range = null;
        this._trip = null;
        this._refresh(true);
      }));
      r.querySelectorAll('.modes button').forEach((b) => b.addEventListener('click', () => this._setMode(b.dataset.m)));
      r.querySelector('.recenter').addEventListener('click', () => {
        if (!this._person && !this._trip) this._resetFrame();
        this._draw(true);
      });
      r.querySelector('.more').addEventListener('click', (e) => { e.stopPropagation(); this._toggleMenu(); });
      r.querySelector('.menu').addEventListener('click', (e) => {
        const b = e.target.closest('[data-panel]');
        if (!b) return;
        this._toggleMenu(false);
        this._openPanel(b.dataset.panel);
      });
      r.addEventListener('click', (e) => { if (this._menuOpen && !e.target.closest('.menu')) this._toggleMenu(false); });
      r.querySelector('.side').addEventListener('click', (e) => this._sideClick(e));
      r.querySelector('.side').addEventListener('input', (e) => this._formInput(e));
      r.querySelector('.side').addEventListener('change', (e) => this._formInput(e));
      r.querySelector('.side').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.name === 'q') { e.preventDefault(); this._placeSearch(); } });
      r.querySelector('.tripcard').addEventListener('click', (e) => {
        if (!e.target.closest('.tclose')) return;
        // Closing a trip goes back to following the person; closing the live view goes back to everyone.
        if (this._trip != null || this._followTrail || !this._tapFollows()) this._backToPerson();
        else this._toEveryone();
      });
      const pb = r.querySelector('.playbar');
      pb.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b || !this._play) return;
        if (b.dataset.pa === 'pp') return this._play.playing ? this._playPause() : this._playGo();
        if (b.dataset.pa === 'rate') {
          const i = PLAY_RATES.indexOf(this._play.rate);
          this._play.rate = PLAY_RATES[(i + 1) % PLAY_RATES.length];
          try { localStorage.setItem('fl.play.rate', String(this._play.rate)); } catch (_) {}
          this._playUi();
        }
      });
      pb.addEventListener('input', (e) => {
        if (!this._play || e.target.name !== 'seek') return;
        const P = this._play;
        P.pos = (+e.target.value / 1000) * P.dur;
        this._playFrame();
      });
      this._initMap();
    }

    /* ---------- trip playback (#64) ---------- */
    // Called on every map draw with the trip on the map (or none). Only a new trip resets playback,
    // so redraws while it plays don't restart it.
    _playSync(trip) {
      const pts = trip && !trip.live && trip.pts ? trip.pts.filter((p) => p && p.lat != null && p.t != null) : [];
      const key = pts.length >= 2 ? trip.t0 + ':' + pts.length : null;
      if (this._play && this._play.key === key) return;
      this._playStop(true);
      const pb = this._root && this._root.querySelector('.playbar');
      if (!key) { if (pb) { pb.classList.remove('show'); pb.innerHTML = ''; } return; }
      let rate = 30;
      try { rate = +localStorage.getItem('fl.play.rate') || 30; } catch (_) {}
      if (!PLAY_RATES.includes(rate)) rate = 30;
      pts.sort((a, b) => a.t - b.t);
      this._play = { key, pts, t0: pts[0].t, dur: Math.max(1, pts[pts.length - 1].t - pts[0].t), pos: 0, rate, playing: false, raf: null, last: 0, mark: null };
      pb.innerHTML = `<button class="pp" data-pa="pp" title="${esc(tr('Play the trip'))}"><ha-icon icon="mdi:play"></ha-icon></button>
        <input type="range" name="seek" min="0" max="1000" step="1" value="0" aria-label="${esc(tr('Trip position'))}">
        <span class="pt"></span><button class="rate" data-pa="rate" title="${esc(tr('Playback speed'))}"></button>`;
      pb.classList.add('show');
      this._playUi();
    }

    _playUi() {
      const P = this._play, pb = this._root.querySelector('.playbar');
      if (!P || !pb) return;
      const ic = pb.querySelector('.pp ha-icon');
      if (ic) ic.setAttribute('icon', P.playing ? 'mdi:pause' : 'mdi:play');
      pb.querySelector('.pp').title = P.playing ? tr('Pause') : tr('Play the trip');
      pb.querySelector('.rate').textContent = P.rate + '×';
      const s = pb.querySelector('input[name=seek]');
      if (s && this._root.activeElement !== s) s.value = String(Math.round((P.pos / P.dur) * 1000));
      pb.querySelector('.pt').textContent = fmtTime(P.t0 + P.pos);
      // Sit just above the trip card (or at the bottom of the map in the driving report).
      const tc = this._root.querySelector('.tripcard');
      const bottom = (tc && tc.classList.contains('show') ? tc.offsetHeight + 18 : 10) + 'px';
      if (pb.style.bottom !== bottom) pb.style.bottom = bottom;
    }

    _playGo() {
      const P = this._play;
      if (!P) return;
      if (P.pos >= P.dur) P.pos = 0;
      P.playing = true; P.last = 0;
      const step = (now) => {
        if (this._play !== P || !P.playing) return;
        if (P.last) P.pos = Math.min(P.dur, P.pos + (now - P.last) * P.rate);
        P.last = now;
        this._playFrame();
        if (P.pos >= P.dur) { P.playing = false; P.raf = null; this._playUi(); return; }
        P.raf = requestAnimationFrame(step);
      };
      P.raf = requestAnimationFrame(step);
      this._playUi();
    }

    _playPause() {
      const P = this._play;
      if (!P) return;
      P.playing = false;
      if (P.raf) cancelAnimationFrame(P.raf);
      P.raf = null;
      this._playUi();
    }

    _playStop(clear) {
      const P = this._play;
      if (!P) return;
      P.playing = false;
      if (P.raf) cancelAnimationFrame(P.raf);
      if (P.mark) P.mark.remove();
      if (clear) this._play = null;
    }

    // Where the person was at the current playback time, with the speed they were going.
    _playAt(P) {
      const t = P.t0 + P.pos, pts = P.pts;
      let lo = 0, hi = pts.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m].t <= t) lo = m; else hi = m; }
      const a = pts[lo], b = pts[hi], f = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0;
      let mph = null;
      if (a.spd != null && b.spd != null) mph = (a.spd + (b.spd - a.spd) * f) * 2.23694;
      else if (b.t - a.t >= 3000) mph = mi(a, b) / ((b.t - a.t) / 3600e3);
      return { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f, mph };
    }

    _playFrame() {
      const P = this._play;
      if (!P || !this._mapReady) return;
      const at = this._playAt(P);
      if (!P.mark) {
        const el = document.createElement('div');
        el.className = 'playdot';
        el.style.zIndex = '5';   // above the trip's start and end pins
        el.innerHTML = '<span></span>';
        P.mark = new this._ml.Marker({ element: el }).setLngLat([at.lon, at.lat]).addTo(this._mapObj);
      } else P.mark.setLngLat([at.lon, at.lat]);
      P.mark.getElement().firstChild.textContent = fmtTime(P.t0 + P.pos) + (at.mph != null ? ' · ' + spd(at.mph) + ' ' + spdU() : '');
      this._playUi();
    }

    _langReady() {
      if (!this._root) return;
      this._lang = I18N.lang;
      this._relabel();
      this._sig = '';
      this._update();
      if (this._form) this._showForm();
    }

    // Static labels made once in _init: refresh them when the language arrives.
    _relabel() {
      const r = this._root;
      const lab = { map: 'Map', sat: 'Satellite', '3d': '3D' };
      r.querySelectorAll('.modes button').forEach((b) => { const sp = b.querySelector('span'); if (sp) sp.textContent = tr(lab[b.dataset.m]); });
      const hl = { 24: '24h', 72: '3d', 168: '7d' };
      r.querySelectorAll('.hours button').forEach((b) => { b.textContent = tr(hl[b.dataset.h]); });
      r.querySelector('.back').title = tr('Back');
      r.querySelector('.recenter').title = tr('Re-center');
      r.querySelector('.ttlt').textContent = this._config.title || tr('Family Locator');
    }

    _refresh(fit) {
      this._sig = '';
      this._update();
      this._draw(fit);
    }

    _goBack() {
      if (this._form) { this._form = this._form.back || null; this._showForm(); return; }
      if (this._trip != null || this._followTrail) return this._backToPerson();
      if (this._panel === 'driving' && this._drvSel) { this._drvSel = null; this._sig = ''; this._update(); this._draw(true); return; }
      if (this._panel === 'driving') { this._drvSel = null; this._panel = this._drv && this._drv.back ? 'trips' : 'people'; this._drv = null; return this._refresh(true); }
      if (['settings', 'help', 'news'].includes(this._panel)) return this._toEveryone();
      if (this._panel === 'trips') return this._toEveryone();
      let n = this, sw = null;
      for (let i = 0; i < 25 && n; i++) { n = n.parentNode || n.host; if (n && typeof n.go === 'function' && /SWIPE/.test(n.tagName || '')) { sw = n; break; } }
      if (sw) sw.go(0);
      else if (history.length > 1) history.back();
    }

    _openPerson(pid) {
      if (this._lite()) {
        const a = this._hass.states[pid] && this._hass.states[pid].attributes;
        if (this._mapReady && a && a.latitude != null) this._mapObj.easeTo({ center: [a.longitude, a.latitude], zoom: 16, duration: 800 });
        return;
      }
      this._panel = 'trips';
      this._person = pid;
      this._trip = null;
      this._followTrail = false;
      // Tapping someone jumps to where they are right now and follows them live. Their trips are listed
      // beside the map; nothing is drawn on the map until one is tapped. (on_person_tap: trail = the old view.)
      this._follow = this._tapFollows();
      if (this._follow) this._watch(pid);
      if (this._canHist(pid)) this._ensureHist(pid, true);
      this._refresh(true);
    }

    // Back from a trip to the person: following them live again.
    _backToPerson() {
      this._trip = null;
      this._followTrail = false;
      this._follow = this._tapFollows();
      if (this._follow) this._watch(this._person);
      this._refresh(true);
    }

    _toEveryone() {
      this._panel = 'people';
      this._person = null;
      this._trip = null;
      this._follow = false;
      this._followTrail = false;
      this._refresh(true);
    }

    _sideClick(e) {
      const act = e.target.closest('[data-act]');
      if (act) { this._act(act.dataset.act, act); return; }
      const t = e.target.closest('[data-trip]');
      if (t) {
        const rec = this._hist[this._person];
        const picked = rec && rec.trips ? rec.trips.find((x) => x.t0 === +t.dataset.trip) : null;
        if (picked && picked.live) { this._follow = true; this._followTrail = true; this._trip = null; this._watch(this._person); }
        else { this._follow = false; this._followTrail = false; this._trip = +t.dataset.trip; }
        this._refresh(true);
        if (this._stacked() || (window.innerWidth <= 700 && window.innerHeight > window.innerWidth)) this._root.querySelector('.mapbox').scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      const p = e.target.closest('[data-person]');
      if (p) { this._openPerson(p.dataset.person); return; }
      if (e.target.closest('.allback')) this._toEveryone();
    }

    /* ---------- ⋮ menu: Settings, Troubleshooting, What's new ---------- */
    _toggleMenu(on) {
      this._menuOpen = on === undefined ? !this._menuOpen : on;
      const m = this._root.querySelector('.menu');
      if (this._menuOpen) {
        const u = this._update_info();
        m.innerHTML = `<button data-panel="settings"><ha-icon icon="mdi:cog-outline"></ha-icon>${tr('Settings')}</button>`
          + `<button data-panel="help"><ha-icon icon="mdi:lifebuoy"></ha-icon>${tr('Troubleshooting')}${this._issues().length ? `<span class="ver up">${this._issues().length}</span>` : ''}</button>`
          + `<button data-panel="news"><ha-icon icon="mdi:creation-outline"></ha-icon>${tr("What's new")}${u.latest ? `<span class="ver ${u.update ? 'up' : ''}">${esc(u.update ? tr('Update') : u.installed)}</span>` : ''}</button>`;
      }
      m.classList.toggle('show', this._menuOpen);
      this._root.querySelector('.more').classList.toggle('on', this._menuOpen);
    }

    _openPanel(p) {
      this._form = null;
      this._speedMsg = null; this._speedDraft = null;
      this._panel = p;
      this._person = null;
      this._trip = null;
      this._follow = false;
      this._followTrail = false;
      this._sig = '';
      this._update();
      const side = this._root.querySelector('.side');
      if (side && (this._stacked() || window.innerWidth <= 700)) side.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    _holidayOn() {
      const c = this._config.holiday;
      if (c === false || c === 'off') return false;
      return PREF.holiday !== false && (c === 'always' || HOLIDAY_SEASON());
    }

    // Once per Home Assistant login, after the update that brought the holiday look: what it is and how to turn it off.
    // It opens on top of the whole page (not inside the card), so swiping dashboards or a small card can't hide it,
    // and it's tried again on every refresh until the card is on screen with the settings loaded.
    _holidayIntro() {
      if (!this._prefsOk || PREF.holidayIntro || window.__flHolidayIntro || !this.isConnected || !this._root) return;
      window.__flHolidayIntro = true;
      const host = document.createElement('div');
      host.className = 'fl-holiday-intro';
      const sr = host.attachShadow({ mode: 'open' });
      sr.innerHTML = `<style>
        .bg{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:20px;background:rgba(0,0,0,.6);font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
        .box{max-width:420px;width:100%;max-height:calc(100vh - 40px);overflow:auto;box-sizing:border-box;padding:22px 20px;border-radius:18px;background:#0f1b2b;border:1px solid rgba(79,209,255,.35);box-shadow:0 10px 40px rgba(0,0,0,.6);color:#e8f4ff;font-size:15px;line-height:1.5}
        h2{margin:0 0 10px;font-size:20px}
        ul{margin:8px 0 12px;padding-left:20px}
        button{display:block;width:100%;margin-top:16px;padding:13px;border:0;border-radius:12px;background:#4fd1ff;color:#03121e;font:700 16px system-ui,sans-serif;cursor:pointer}
      </style>
      <div class="bg"><div class="box" role="dialog" aria-modal="true" aria-labelledby="t">
        <h2 id="t">🎄 ${tr('A holiday update')}</h2>
        <div>${tr('Every year from December 1 to December 26, Family Locator dresses up for the holidays:')}</div>
        <ul><li>${tr('Christmas lights twinkle around the map.')}</li>
        <li>${tr('Everyone on the map wears a Santa hat.')}</li>
        <li>${tr("Whoever is driving turns into Santa's sleigh. Their name stays under it, so you always know who it is.")}</li>
        <li>${tr('A Happy Holidays greeting sits above the People list.')}</li></ul>
        <div>${tr('On December 27 everything goes back to normal by itself.')}</div>
        <div style="margin-top:8px">${tr('Rather not have it? Tap Turn off in the holiday greeting, or turn off Holiday decorations in Settings (⋮ → Settings). You can turn it back on there any time.')}</div>
        <button type="button">${tr('OK')}</button></div></div>`;
      sr.querySelector('button').addEventListener('click', () => {
        PREF.holidayIntro = true;
        this._savePrefs();
        host.remove();
      });
      document.body.appendChild(host);
    }

    _savePrefs() {
      const v = {};
      for (const k of Object.keys(PREF_DEFAULT)) if (PREF[k] !== PREF_DEFAULT[k]) v[k] = PREF[k];
      if (this._raw && this._raw.callWS) this._raw.callWS({ type: 'frontend/set_user_data', key: 'family_locator', value: v }).catch(() => {});
    }

    _prefsLoaded() {
      if (this._prefsDone) return;
      this._prefsDone = true;
      this._holidayIntro();
      if (PREF.map !== 'auto' && ['map', 'sat', '3d'].includes(PREF.map) && PREF.map !== this._mode) this._setMode(PREF.map);
      // The address the card opened with: by now a ?member= in it may already have been used and tidied away.
      const w = openWanted(this._config.focus, this._startSearch != null ? this._startSearch : location.search, PREF.open);
      if (w.person) this._focusWanted = w.person;  // ?member= itself is handled by _ciFromUrl
      if (this._raw) this.hass = this._raw;
      this._sig = '';
      this._update();
    }

    _update_info() {
      const h = this._hass, st = Object.values(h.states).find((x) => x.entity_id.startsWith('update.') && /family.?locator/i.test(x.entity_id + ' ' + (x.attributes.title || '') + ' ' + (x.attributes.friendly_name || '')));
      if (!st) return {};
      const a = st.attributes;
      return { installed: a.installed_version, latest: a.latest_version, update: st.state === 'on', url: a.release_url, summary: a.release_summary, entity: st.entity_id };
    }

    // A new Family Locator version is out: say so at the top of the map for the people who can install it
    // (admins), with what's new and an Update button. "Later" hides it until the next version.
    _updateBanner() {
      if (!this._isAdmin()) return '';
      const u = this._update_info();
      if (!u.update || !u.latest) return '';
      let later = null;
      try { later = localStorage.getItem('fl.update.later'); } catch (e) { /* private mode */ }
      if (later === u.latest) return '';
      return `<div class="updbar"><ha-icon icon="mdi:arrow-up-circle"></ha-icon><div class="t"><b>${esc(tr('Family Locator {v} is available', { v: String(u.latest).replace(/^v/, '') }))}</b>`
        + `<span>${esc(tr('You have {v}.', { v: String(u.installed || '').replace(/^v/, '') }))} <button class="lnk" data-act="upd-news">${esc(tr("What's new"))}</button></span></div>`
        + `<button class="btn small" data-act="upd-open">${esc(tr('Update'))}</button><button class="btn small ghost" data-act="upd-later">${esc(tr('Later'))}</button></div>`;
    }

    _settingsHtml() {
      const sel = (k, opts) => `<select data-pref="${k}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(PREF[k]) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
      const row = (label, desc, ctl) => `<div class="pref"><label>${label}${desc ? `<span class="d">${desc}</span>` : ''}</label>${ctl}</div>`;
      const people = this._persons.map((p) => [p, (this._hass.states[p].attributes.friendly_name || p)]);
      const langs = [['auto', tr('Automatic')], ['en', 'English'], ['de', 'Deutsch'], ['es', 'Español'], ['fr', 'Français'], ['it', 'Italiano'], ['nl', 'Nederlands'], ['pt', 'Português'], ['pl', 'Polski'], ['sv', 'Svenska'], ['da', 'Dansk'], ['nb', 'Norsk'], ['fi', 'Suomi'], ['cs', 'Čeština'], ['tr', 'Türkçe']];
      return `<div class="sech"><div class="sec">${tr('Settings')}</div></div>
        <div class="hint">${tr('Just for you: they follow your Home Assistant login to every phone and computer. Nobody else’s view changes.')}</div>
        ${row(tr('Units'), tr('Automatic uses the units your Home Assistant is set to.'), sel('units', [['auto', tr('Automatic')], ['imperial', tr('Miles and mph')], ['metric', tr('Kilometres and km/h')]]))}
        ${row(tr('Holiday decorations'), tr('December 1 to 26: Christmas lights around the map, Santa hats, and a sleigh for whoever is driving.'), `<input type="checkbox" data-pref="holiday" ${PREF.holiday !== false ? 'checked' : ''}>`)}
        ${row(tr('Show all movement'), tr('Draw every saved point as a line, walks included, not just trips. Handy for retracing steps.'), `<input type="checkbox" data-pref="allMove" ${PREF.allMove ? 'checked' : ''}>`)}
        ${row(tr('Driving line colour'), '', `<input type="color" data-pref="cDrive" value="${esc(PREF.cDrive)}">`)}
        ${row(tr('Walking line colour'), '', `<input type="color" data-pref="cWalk" value="${esc(PREF.cWalk)}">`)}
        ${row(tr('Open on'), tr('Who the map shows when you open it.'), sel('open', [['everyone', tr('Everyone')], ...people]))}
        ${row(tr('Map style'), '', sel('map', [['auto', tr('Last one used')], ['map', tr('Map')], ['sat', tr('Satellite')], ['3d', tr('3D')]]))}
        ${row(tr('Clock'), '', sel('clock', [['auto', tr('Automatic')], ['12', tr('12-hour')], ['24', tr('24-hour')]]))}
        ${row(tr('Language'), '', sel('lang', langs))}
        <div class="row" style="margin-top:14px"><button class="btn small ghost" data-act="pref-reset">${tr('Reset to defaults')}</button></div>
        ${this._ciSettingsHtml()}
        ${this._speedingHtml()}
        ${this._isAdmin() ? `<div class="hint" style="margin-top:14px">${tr('Other family-wide settings (how long history is kept, the crash check, when phones switch to live tracking) are in Home Assistant: Settings → Devices & services → Family Locator → Configure.')}</div>` : ''}`;
    }

    // The family's speeding speed, in this login's units.
    _speedingMph() { return (this._settings && this._settings.speeding_mph) || 80; }
    _speedingText() { return spd(this._speedingMph()) + ' ' + spdU(); }

    _speedingHtml() {
      const admin = this._isAdmin(), v = spd(this._speedingMph());
      const lo = spd(30), hi = spd(120);
      const ctl = admin
        ? `<div class="row" style="gap:8px;align-items:center"><input class="in" type="number" name="speedmph" min="${lo}" max="${hi}" step="1" value="${esc(this._speedDraft != null ? this._speedDraft : v)}" style="width:92px"><span>${spdU()}</span><button class="btn small" data-act="speed-save">${tr('Save')}</button></div>`
        : `<b>${esc(this._speedingText())}</b>`;
      return `<div class="sech" style="margin-top:18px"><div class="sec">${tr('Speeding (whole family)')}</div></div>
        <div class="pref"><label>${tr('Speeding starts at')}<span class="d">${admin ? tr('Driving reports and speeding alerts use this speed for everyone in your family. Only Home Assistant admins can change it.') : tr('Set by your Home Assistant admin for the whole family.')}</span></label>${ctl}</div>
        ${this._speedMsg ? `<div class="msg" style="color:#9be7b5">${esc(this._speedMsg)}</div>` : ''}
        <details class="faq" style="margin-top:6px"><summary>${tr('How speeding is checked')}</summary><div class="hint">
          <p>${tr('Each phone measures its own speed with GPS and sends it with every location. Nothing in the car is needed.')}</p>
          <p>${tr('It counts as speeding when someone drives at {speed} or faster for 10 seconds or more. Dropping under it for less than 30 seconds still counts as the same stretch, so one fast stretch is one event.', { speed: esc(this._speedingText()) })}</p>
          <p>${tr('Family Locator doesn’t know the speed limit of each road. It’s one speed for every road, so pick one that suits the roads your family drives: 70 mph (113 km/h) catches going well over a 55 or 65 mph highway, 80 mph (129 km/h) only very fast driving.')}</p>
          <p>${tr('Speeding is only checked while someone is driving, so a GPS glitch at home can’t count against anyone. While they drive, phones report about every 35 seconds or more often; a very short burst between two reports can be missed.')}</p>
          <p>${tr('Each speeding stretch shows in that person’s driving report, with a marker on the map where it happened, and sends a speeding alert to anyone who set one up (Alerts → New alert → Is speeding).')}</p>
          <p>${tr('Changing the speed applies to speeding alerts straight away, and to driving reports the next time they’re opened, older weeks included.')}</p>
        </div></details>`;
    }

    // Problems with this family's own setup that the card can see, each with what to do.
    _issues() {
      const out = [], h = this._hass, admin = this._isAdmin();
      for (const m of this._fl || []) {
        const first = esc(String(m.name || '').split(' ')[0]);
        const goPh = admin ? `<div><button class="btn small" data-act="help-goto" data-to="phones" data-id="${esc(m.id)}">${tr('Open Phones')}</button></div>` : '';
        if (m.status === 'waiting_for_phone') out.push(['bad', tr("{name}'s phone isn't connected yet", { name: first }), tr('Send them a setup link: Phones → {name} → New phone.', { name: first }) + goPh]);
        else if (m.status === 'no_signal') out.push(['bad', tr('No signal from {name}', { name: first }), (m.platform === 'ios' ? tr("On their iPhone: don't swipe OwnTracks closed, keep Background App Refresh on, and Location set to Always with Precise on.") : tr('On their Android: Settings → Apps → OwnTracks → Battery → Unrestricted.')) + goPh]);
        else if (m.status === 'phone_dead') out.push(['info', tr("{name}'s phone is off or the battery died", { name: first }), tr('It clears by itself once the phone is charged and on again.')]);
        else if (m.status === 'location_off') out.push(['bad', tr('{name} turned location off', { name: first }), tr('Ask them to turn Location back on for OwnTracks.')]);
        if (m.connected && m.platform === 'ios' && (m.source_kind || 'owntracks') === 'owntracks' && !(m.cfg_ver >= 2)) out.push(['info', tr("{name}'s iPhone can follow drives more closely", { name: first }), tr('Version 0.7.0 makes iPhones report about every 35 seconds while driving. Send them a new setup link once: Phones → {name} → New phone.', { name: first }) + goPh]);
        if (m.connected && m.encrypted === false && (m.source_kind || 'owntracks') === 'owntracks') out.push(['info', tr("{name}'s locations aren't end-to-end encrypted yet", { name: first }), tr('Send them a new setup link (Phones → {name} → New phone) to turn encryption on.', { name: first }) + goPh]);
        if (m.findmy && m.findmy.state === 'reauth') out.push(['bad', tr('Find My needs {name} to sign in again', { name: first }), tr('Phones → {name} → Reconnect Find My, then send them the link.', { name: first }) + goPh]);
      }
      if (admin && !this._myPhones().length) out.push(['bad', tr("Your phone can't get alerts"), tr('Sign in to the Home Assistant app on your phone with the same login you use here. Then it shows up under Send to when you make an alert.')]);
      const u = this._update_info();
      if (u.update) out.push(['info', tr('Version {v} is available', { v: esc(u.latest) }), tr('Update it in Home Assistant: Settings → Updates.')]);
      return out;
    }

    _helpHtml() {
      const iss = this._issues();
      const chk = (k, t, d) => `<div class="chk2 ${k}"><ha-icon icon="${k === 'ok' ? 'mdi:check-circle' : k === 'bad' ? 'mdi:alert' : 'mdi:information'}"></ha-icon><div><b>${t}</b>${d}</div></div>`;
      const faq = FAQ.map(([q, a]) => `<details class="faq"><summary>${tr(q)}</summary><p>${tr(a)}</p></details>`).join('');
      const fixed = FIXED.map(([v, list]) => `<details class="faq"><summary>${esc(v)}</summary><ul class="newl">${list.map((x) => `<li>${tr(x)}</li>`).join('')}</ul></details>`).join('');
      return `<div class="sech"><div class="sec">${tr('Troubleshooting')}</div></div>
        <div class="sec" style="margin-top:4px">${tr('Your family')}</div>
        ${iss.length ? iss.map((x) => chk(...x)).join('') : chk('ok', tr('Everything looks good'), tr('Every phone is connected and reporting.'))}
        <div class="sec" style="margin-top:14px">${tr('Common problems')}</div>${faq}
        <div class="sec" style="margin-top:14px">${tr('Fixed in earlier versions')}</div>${fixed}
        <div class="row" style="margin-top:14px"><a class="link" href="${GUIDE_URL}" target="_blank" rel="noopener">${tr('Full troubleshooting guide')} ↗</a></div>
        <div class="row"><a class="link" href="${ISSUES_URL}" target="_blank" rel="noopener">${tr('Report a problem')} ↗</a></div>`;
    }

    _newsHtml() {
      const u = this._update_info();
      const verLine = u.installed ? (u.update ? tr('You have {a}. Version {b} is available: update it in Settings → Updates.', { a: esc(u.installed), b: esc(u.latest) }) : tr('You have {a}, the latest version.', { a: esc(u.installed) })) : '';
      return `<div class="sech"><div class="sec">${tr("What's new")}</div></div>
        ${verLine ? `<div class="chk2 ${u.update ? 'bad' : 'ok'}"><ha-icon icon="${u.update ? 'mdi:update' : 'mdi:check-circle'}"></ha-icon><div>${verLine}</div></div>` : ''}
        <div class="sec" style="margin-top:10px">${tr('New in {v}', { v: NEW_VERSION })}</div>
        <ul class="newl">${NEW_IN.map((x) => `<li>${tr(x)}</li>`).join('')}</ul>
        <div class="row" style="margin-top:14px"><a class="link" href="${esc(u.url || RELEASES_URL)}" target="_blank" rel="noopener">${tr('Release notes on GitHub')} ↗</a></div>`;
    }

    _setMode(m) {
      this._mode = m;
      try { localStorage.setItem('familyLocator.mode', m); } catch (e) { /* storage not available */ }
      this._root.querySelectorAll('.modes button').forEach((b) => b.classList.toggle('on', b.dataset.m === m));
      this._applyMode(true);
    }

    /* ---------- map ---------- */
    async _initMap() {
      if (this._mapInit) return;
      this._mapInit = true;
      const el = this._root.querySelector('.map');
      const home = this._hass.states['zone.home'];
      const center = home ? [home.attributes.longitude, home.attributes.latitude] : [-98.58, 39.83];
      try {
        const ml = await loadMapLibre();
        const map = new ml.Map({ container: el, style: buildStyle(), center, zoom: 13, maxZoom: 19.5, maxPitch: 70, attributionControl: false, antialias: false });
        map.on('movestart', (event) => {
          if (event.originalEvent && !this._person && !this._trip) this._autoFrame = false;
        });
        map.addControl(new ml.NavigationControl({ visualizePitch: true }), 'top-left');
        map.addControl(new ml.AttributionControl({ compact: true }), 'bottom-right');
        this._ml = ml;
        this._mapObj = map;
        map.on('error', (e) => console.warn('Family Locator map:', e && e.error ? e.error.message : e));
        map.on('load', () => {
          const lay = { 'line-join': 'round', 'line-cap': 'round' };
          map.addSource('zones', { type: 'geojson', data: EMPTY });
          map.addSource('trails', { type: 'geojson', data: EMPTY });
          map.addSource('trip', { type: 'geojson', data: EMPTY });
          map.addLayer({ id: 'zone-fill', type: 'fill', source: 'zones', paint: { 'fill-color': '#4fd1ff', 'fill-opacity': 0.12 } });
          map.addLayer({ id: 'zone-line', type: 'line', source: 'zones', paint: { 'line-color': '#4fd1ff', 'line-width': 1.6, 'line-opacity': 0.8, 'line-dasharray': [2, 2] } });
          map.addLayer({ id: 'trail-glow', type: 'line', source: 'trails', layout: lay, paint: { 'line-color': ['get', 'color'], 'line-width': 12, 'line-blur': 8, 'line-opacity': 0.35 } });
          map.addLayer({ id: 'trail-edge', type: 'line', source: 'trails', layout: lay, filter: ['==', ['get', 'kind'], 'walk'], paint: { 'line-color': '#07101d', 'line-width': 7, 'line-opacity': 0.85 } });
          map.addLayer({ id: 'trail', type: 'line', source: 'trails', layout: lay, paint: { 'line-color': ['get', 'color'], 'line-width': 4, 'line-opacity': 0.95 } });
          map.addLayer({ id: 'trip-glow', type: 'line', source: 'trip', layout: lay, paint: { 'line-color': ['get', 'color'], 'line-width': 16, 'line-blur': 10, 'line-opacity': 0.4 } });
          map.addLayer({ id: 'trip-casing', type: 'line', source: 'trip', layout: lay, paint: { 'line-color': '#ffffff', 'line-width': 8, 'line-opacity': 0.9 } });
          map.addLayer({ id: 'trip-line', type: 'line', source: 'trip', layout: lay, paint: { 'line-color': ['get', 'color'], 'line-width': 5 } });
          map.addSource('filled', { type: 'geojson', data: EMPTY });
          map.addLayer({ id: 'filled-line', type: 'line', source: 'filled', layout: lay, paint: { 'line-color': '#ffffff', 'line-width': 3, 'line-dasharray': [0.5, 2], 'line-opacity': 0.95 } });
          this._mapReady = true;
          this._applyMode(false);
          this._draw(true);
        });
        new ResizeObserver(() => map.resize()).observe(this._root.querySelector('.mapbox'));
        // Map on top and lists underneath whenever the card itself is narrow (a dashboard column on a big screen,
        // a phone), not only when the whole window is a phone. layout: stacked / side forces one or the other.
        new ResizeObserver(() => this._layout()).observe(this);
      } catch (e) {
        this._fallback(e);
      }
    }

    async _fallback(err) {
      this._mapFailed = true;
      this._root.querySelector('.modes').style.display = 'none';
      this._root.querySelector('.recenter').style.display = 'none';
      const note = this._root.querySelector('.mapnote');
      note.textContent = tr("The 3D map couldn't start on this screen ({err}), so the basic map is shown.", { err: err && err.message ? err.message : err });
      note.classList.add('show');
      try {
        const box = this._root.querySelector('.mapbox');
        const ratio = Math.max(20, Math.round((box.clientHeight / Math.max(1, box.clientWidth)) * 100));
        const ents = Object.keys(this._hass.states).filter((id) => id.startsWith('person.') || id.startsWith('zone.') || [].concat(this._config.trackers || []).includes(id)).map((e) => ({ entity: e }));
        const el = await makeCard({ type: 'map', entities: ents, hours_to_show: this._hours, theme_mode: 'dark', aspect_ratio: ratio + '%', auto_fit: true }, this._hass);
        const host = this._root.querySelector('.map');
        host.innerHTML = '';
        host.appendChild(el);
        this._fbMap = el;
      } catch (e) { /* nothing else to show */ }
    }

    _applyMode(animate) {
      this._root.querySelectorAll('.modes button').forEach((b) => b.classList.toggle('on', b.dataset.m === this._mode));
      if (!this._mapReady) return;
      const map = this._mapObj, m = this._mode;
      const vis = (id, on) => { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none'); };
      vis('dark', m === 'map');
      vis('darkref', m === 'map');
      vis('sat', m !== 'map');
      vis('roads', m !== 'map');
      vis('labels', m !== 'map');
      vis('bld', m === '3d');
      const opts = { pitch: m === '3d' ? 60 : 0, bearing: m === '3d' ? (map.getBearing() || -20) : 0, duration: animate ? 1000 : 0 };
      if (m === '3d' && map.getZoom() < 15.5) {
        opts.zoom = 16.3;
        const focus = this._focusPoint();
        if (focus) opts.center = focus;
      }
      map.easeTo(opts);
    }

    _focusPoint() {
      const h = this._hass;
      const t = this._selTrip();
      if (t) return [t.to.lon, t.to.lat];
      const list = this._person ? [this._person] : this._persons;
      for (const pid of list) {
        const a = h.states[pid] && h.states[pid].attributes;
        if (a && a.latitude != null) return [a.longitude, a.latitude];
      }
      return null;
    }

    _color(pid) {
      const i = Math.max(0, this._persons.indexOf(pid));
      return COLORS[i % COLORS.length];
    }

    _zonesGeo() {
      const h = this._hass, feats = [];
      for (const [id, s] of Object.entries(h.states)) {
        if (!id.startsWith('zone.')) continue;
        const a = s.attributes;
        if (a.passive || a.latitude == null) continue;
        feats.push({ type: 'Feature', properties: { name: a.friendly_name }, geometry: { type: 'Polygon', coordinates: [circle(a.latitude, a.longitude, a.radius || 100)] } });
      }
      const f = this._form;
      if (f && f.kind === 'place' && f.lat != null) feats.push({ type: 'Feature', properties: { name: 'new' }, geometry: { type: 'Polygon', coordinates: [circle(f.lat, f.lon, +f.radius || 100)] } });
      return { type: 'FeatureCollection', features: feats };
    }

    _draw(fit) {
      if (!this._mapReady) return;
      const map = this._mapObj, h = this._hass, ml = this._ml;
      map.getSource('zones').setData(this._zonesGeo());
      const shown = this._person ? [this._person] : this._persons;
      const dsel = this._panel === 'driving' && this._drvSel && this._drvSel.trip ? this._drvSel : null;
      const trip = dsel ? dsel.trip : this._selTrip();
      const trail = [];
      const showTrail = !trip && this._person && (!this._follow || this._followTrail) && this._canHist(this._person);
      if (showTrail && PREF.allMove && !(this._follow && !this._followTrail)) {
        // Show all movement (#32): every saved point, driving and walking in their own colours.
        const rec = this._hist[this._person];
        const pts = (rec && rec.pts ? rec.pts : []).slice();
        const a = h.states[this._person] && h.states[this._person].attributes;
        if (a && a.latitude != null && !(this._range && this._range.pid === this._person)) pts.push({ t: Date.now(), lat: +a.latitude, lon: +a.longitude, spd: null });
        let cur = null;
        const lab = labelMotion(pts);   // stop-and-go traffic stays a drive (same rules as the status)
        const flush = () => { if (cur && cur.coordinates.length > 1) trail.push({ type: 'Feature', properties: { color: cur.kind === 'drive' ? PREF.cDrive : PREF.cWalk, kind: cur.kind }, geometry: { type: 'LineString', coordinates: cur.coordinates } }); };
        for (let i = 1; i < pts.length; i++) {
          const q = pts[i - 1], p = pts[i];
          const dt = (p.t - q.t) / 3600e3, d = mi(q, p);
          if (dt * 60 > 30 && d > 1) { flush(); cur = null; continue; }   // a long gap far apart: don't draw a straight line across town
          const kind = lab[i] === 'drive' || lab[i] === 'drive_stopped' ? 'drive' : 'walk';
          if (!cur || cur.kind !== kind) { flush(); cur = { kind, coordinates: [[q.lon, q.lat]] }; }
          cur.coordinates.push([p.lon, p.lat]);
        }
        flush();
      } else if (showTrail) {
        for (const pid of [this._person]) {
          const rec = this._hist[pid];
          const a = h.states[pid] && h.states[pid].attributes;
          const color = this._color(pid);
          if (rec && rec.trips && rec.trips.length) {
            for (const t of (this._follow ? rec.trips.filter((x) => x.live) : rec.trips)) {
              const line = (t.snap || t.pts.map((p) => [p.lon, p.lat])).slice();
              if (t.live && a && a.latitude != null) line.push([+a.longitude, +a.latitude]);
              if (line.length > 1) trail.push({ type: 'Feature', properties: { color }, geometry: { type: 'LineString', coordinates: line } });
            }
          } else {
            const pts = (rec && rec.pts ? rec.pts : []).slice();
            if (a && a.latitude != null) pts.push({ t: Date.now(), lat: +a.latitude, lon: +a.longitude });
            for (const line of splitLines(pts)) trail.push({ type: 'Feature', properties: { color }, geometry: { type: 'LineString', coordinates: line } });
          }
        }
      }
      map.getSource('trails').setData({ type: 'FeatureCollection', features: trail });
      this._playSync(trip);
      map.getSource('trip').setData(trip ? { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { color: this._color(dsel ? dsel.pid : this._person) }, geometry: { type: 'LineString', coordinates: trip.snap || trip.pts.map((p) => [p.lon, p.lat]) } }] } : EMPTY);
      const fpts = trip ? trip.pts : showTrail && this._hist[this._person] ? this._hist[this._person].pts || [] : [];
      const fsegs = [];
      for (let i = 1; i < fpts.length; i++) if (fpts[i].bf) fsegs.push([[fpts[i - 1].lon, fpts[i - 1].lat], [fpts[i].lon, fpts[i].lat]]);
      if (map.getSource('filled')) map.getSource('filled').setData(fsegs.length ? { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: fsegs } }] } : EMPTY);
      for (const k of ['a', 'b']) if (this._pins[k]) { this._pins[k].remove(); this._pins[k] = null; }
      if (trip) {
        const pin = (cls, p) => {
          const el = document.createElement('div');
          el.className = 'pin ' + cls;
          return new ml.Marker({ element: el }).setLngLat([p.lon, p.lat]).addTo(map);
        };
        this._pins.a = pin('a', trip.from);
        if (!trip.live) this._pins.b = pin('b', trip.to);
      }
      this._drawLive(fit);
      this._drawDriveEvents();
      if (fit) this._fit(trip, shown);
    }

    _drawLive(skipFrame = false) {
      if (!this._mapReady) return;
      const map = this._mapObj, ml = this._ml, h = this._hass;
      // A drive from the driving report is on the map: just that drive, no one's current pin on top of it.
      const drv = this._panel === 'driving' && this._drvSel && this._drvSel.trip;
      const shown = new Set(drv ? [] : this._person ? [this._person] : this._persons);
      if (!skipFrame && shown.size) this._frameOverview();
      for (const pid of Object.keys(this._markers)) {
        if (!this._persons.includes(pid)) { this._markers[pid].remove(); delete this._markers[pid]; }
      }
      const holiday = this._holidayOn();
      const wrapEl = this._root.querySelector('.wrap');
      if (wrapEl) wrapEl.classList.toggle('holiday', holiday);
      for (const pid of this._persons) {
        const a = h.states[pid].attributes;
        const want = shown.has(pid) && a.latitude != null;
        let m = this._markers[pid];
        if (!want) {
          if (m) { m.remove(); delete this._markers[pid]; }
          continue;
        }
        if (!m) {
          const el = document.createElement('div');
          el.className = 'pm';
          el.addEventListener('click', (ev) => { ev.stopPropagation(); this._openPerson(pid); });
          m = this._markers[pid] = new ml.Marker({ element: el }).setLngLat([a.longitude, a.latitude]).addTo(map);
        }
        const el = m.getElement();
        const name = a.friendly_name || pid;
        const pic = a.fl_thing ? `<ha-icon icon="${THING_ICON[a.fl_thing] || THING_ICON.tag}"></ha-icon>` : a.entity_picture ? `<img src="${esc(a.entity_picture)}" alt="">` : esc(initials(name));
        const pst = this._statusOf(pid);
        // Holidays: a Santa hat, or Santa's sleigh while driving. The name tag below stays either way.
        const xmas = holiday && !a.fl_thing, sleigh = xmas && pst.cls === 'drive';
        const html = `<div class="needle"></div><div class="pulse"></div><div class="pst ${pst.cls}">${esc(this._pinStatus(pid))}</div><div class="pav${sleigh ? ' sleighing' : ''}">${sleigh ? SLEIGH_SVG : pic}</div>${xmas && !sleigh ? HAT_SVG : ''}<div class="ptag">${esc(a.fl_thing ? String(name) : String(name).split(' ')[0])}</div>`;
        if (el._h !== html) { el.innerHTML = html; el._h = html; }
        el.style.setProperty('--c', this._color(pid));
        m.setLngLat([a.longitude, a.latitude]);
        if (this._follow && pid === this._person) {
          const k = a.latitude + ',' + a.longitude;
          if (this._fLast !== k) { this._fLast = k; map.easeTo({ center: [a.longitude, a.latitude], duration: 900 }); }
        }
      }
      this._spread();
    }

    // People at the same spot: fan their pins out around it, each with a pointer line back to
    // where they really are (like Life360), instead of stacking them on top of each other.
    _spread() {
      const map = this._mapObj;
      if (!map || !this._mapReady) return;
      if (!this._spreadHooked) {
        this._spreadHooked = true;
        const again = () => { if (!this._spreadRaf) this._spreadRaf = requestAnimationFrame(() => { this._spreadRaf = 0; this._spread(); }); };
        map.on('zoom', again);
        map.on('rotate', again);
        map.on('pitch', again);
      }
      const items = Object.entries(this._markers).map(([pid, m]) => ({ pid, m, p: map.project(m.getLngLat()) }));
      const NEAR = 46; // a pin is 44 px across
      const group = items.map((_, i) => i);
      const root = (i) => (group[i] === i ? i : (group[i] = root(group[i])));
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          if (Math.hypot(items[i].p.x - items[j].p.x, items[i].p.y - items[j].p.y) < NEAR) group[root(j)] = root(i);
        }
      }
      const groups = {};
      items.forEach((it, i) => (groups[root(i)] = groups[root(i)] || []).push(it));
      for (const g of Object.values(groups)) {
        // Same order every time, so pins don't swap places as people update.
        g.sort((x, y) => this._persons.indexOf(x.pid) - this._persons.indexOf(y.pid));
        const n = g.length;
        const cx = g.reduce((s2, it) => s2 + it.p.x, 0) / n, cy = g.reduce((s2, it) => s2 + it.p.y, 0) / n;
        const r = n === 1 ? 0 : Math.max(n === 2 ? 42 : 56, (n * 62) / (2 * Math.PI)); // room for name tags
        g.forEach((it, k) => {
          const el = it.m.getElement();
          if (n === 1) {
            it.m.setOffset([0, 0]);
            el.classList.remove('grp');
            return;
          }
          // Spread evenly, starting above the spot; two people sit side by side.
          const ang = n === 2 ? (k ? 0 : Math.PI) : -Math.PI / 2 + (k * 2 * Math.PI) / n;
          const dx = cx - it.p.x + r * Math.cos(ang), dy = cy - it.p.y + r * Math.sin(ang);
          it.m.setOffset([dx, dy]);
          el.classList.add('grp');
          const nd = el.querySelector('.needle');
          if (nd) {
            nd.style.width = Math.max(0, Math.hypot(dx, dy) - 3) + 'px';
            nd.style.transform = `rotate(${Math.atan2(-dy, -dx)}rad)`;
          }
        });
      }
    }

    _resetFrame() {
      clearTimeout(this._frameTimer);
      this._frameTimer = null;
      this._autoFrame = this._config.auto_zoom !== false;
    }

    _frameOverview(settled = false) {
      if (!this._autoFrame || !this.isConnected || this._vis === false || !this._mapReady
          || this._person || this._trip || this._form || this._panel !== 'people'
          || this._mapObj.isMoving()) return;
      this._fit(null, this._persons, true, settled);
    }

    _easeFrame(camera, settled) {
      const map = this._mapObj;
      if (!camera) return;
      const shift = map.project(camera.center).dist(map.project(map.getCenter()));
      const zoom = camera.zoom - map.getZoom();
      // Require a sustained smaller extent before zooming in. Re-read live positions.
      if (zoom >= 0.3 && !settled && shift < 32) {
        if (!this._frameTimer) this._frameTimer = setTimeout(() => {
          this._frameTimer = null;
          this._frameOverview(true);
        }, 2200);
        return;
      }
      clearTimeout(this._frameTimer);
      this._frameTimer = null;
      if (shift < 32 && Math.abs(zoom) < 0.3) return;
      map.easeTo({ ...camera, bearing: map.getBearing(), pitch: map.getPitch(),
        duration: 1600, easing: (t) => t * t * (3 - 2 * t) });
    }

    _fit(trip, shown, automatic = false, settled = false) {
      const map = this._mapObj, h = this._hass;
      if (this._follow && this._person) {
        const fa = h.states[this._person].attributes;
        if (fa.latitude != null) {
          this._fLast = fa.latitude + ',' + fa.longitude;
          map.easeTo({ center: [fa.longitude, fa.latitude], zoom: this._mode === '3d' ? 17 : 16, duration: 800 });
          return;
        }
      }
      const b = new this._ml.LngLatBounds();
      let n = 0;
      const add = (lon, lat) => { b.extend([lon, lat]); n++; };
      const liveTrip = !trip && this._person && this._hist[this._person] && this._hist[this._person].trips ? this._hist[this._person].trips.find((t) => t.live) : null;
      if (trip) trip.pts.forEach((p) => add(p.lon, p.lat));
      else if (liveTrip) {
        liveTrip.pts.forEach((p) => add(p.lon, p.lat));
        const la = h.states[this._person].attributes;
        if (la.latitude != null) add(la.longitude, la.latitude);
      } else {
        for (const pid of shown) {
          const a = h.states[pid] && h.states[pid].attributes;
          const rgOn = this._range && this._range.pid === pid && this._hist[pid] && this._hist[pid].pts && this._hist[pid].pts.length;
          if (a && a.latitude != null && !rgOn) add(a.longitude, a.latitude);   // a picked time: fit that time's path, not where they are now
          if (this._person) {
            const rec = this._hist[pid];
            (rec && rec.pts ? rec.pts : []).forEach((p) => add(p.lon, p.lat));
          }
        }
      }
      if (!n && automatic) return;
      if (!n) {
        const z = h.states['zone.home'];
        if (z) add(z.attributes.longitude, z.attributes.latitude);
      }
      if (!n) return;
      const ne = b.getNorthEast(), sw = b.getSouthWest();
      const deep = this._mode === '3d';
      if (!automatic && Math.abs(ne.lat - sw.lat) < 0.0005 && Math.abs(ne.lng - sw.lng) < 0.0005) {
        map.easeTo({ center: b.getCenter(), zoom: deep ? 16.5 : 15, duration: 800 });
        return;
      }
      const card = this._root.querySelector('.tripcard');
      // Room for the status label above each pin and the name below it.
      const pbar = this._root.querySelector('.playbar');
      const bottom = (card.classList.contains('show') ? card.offsetHeight + 40 : 70) + (pbar && pbar.classList.contains('show') ? pbar.offsetHeight + 8 : 0);
      const drv = trip && trip.drive;
      const options = { padding: drv ? { top: 60, bottom: 60 + (pbar && pbar.classList.contains('show') ? pbar.offsetHeight + 8 : 0), left: 40, right: 40 } : { top: 110, bottom, left: 90, right: 90 }, maxZoom: deep ? 17 : 15.5 };
      if (automatic) this._easeFrame(map.cameraForBounds(b, { ...options, bearing: map.getBearing() }), settled);
      else map.fitBounds(b, { ...options, duration: 800 });
    }

    /* ---------- history + trips ---------- */
    _trk(pid) {
      if (pid.startsWith('device_tracker.')) return pid;
      const h = this._hass, a = h.states[pid].attributes;
      if (a.source && h.states[a.source]) return a.source;
      const list = a.device_trackers || [];
      return list.find((t) => h.states[t] && h.states[t].attributes.latitude != null) || list[0];
    }

    _flPresent() {
      const h = this._hass;
      return Object.keys(h.states).some((id) => id.startsWith('device_tracker.family_locator_')) || !!(h.config && (h.config.components || []).includes('family_locator'));
    }

    _flPoll() {
      if (this._flBusy || !this._hass) return;
      const h = this._hass;
      if (!this._flPresent()) return;
      if (this._flAt && Date.now() - this._flAt < 30000) return;
      this._flBusy = true;
      // Admins: tell Family Locator which page the card is on, so tapped notifications open it.
      const page = h.user && h.user.is_admin ? (location.pathname || '').split('?')[0] : '';
      h.callWS(page.length > 1 ? { type: 'family_locator/members', page } : { type: 'family_locator/members' }).then((r) => { this._fl = r.members || []; this._flOk = true; this._me = r.me || null; this._hidden = r.hidden || []; this._things = r.things || []; this._settings = r.settings || this._settings || null; this._ownPhones = r.my_phones || []; this._places = r.places || {}; this._ciGot(r); this._flOwners(); })
        .catch(() => { this._flOk = false; })
        .finally(() => { this._flBusy = false; this._meReady = true; this._flAt = Date.now(); this._sig = ''; this._update(); });
    }

    /* ---------- permissions (an admin sets them per login; Family Locator enforces them too) ---------- */
    _uid() { return this._hass.user && this._hass.user.id; }
    _realAdmin() { return !!(this._hass.user && this._hass.user.is_admin); }
    _isOwn(pid) {
      const s = this._hass.states[pid];
      return !!(s && s.attributes.user_id && s.attributes.user_id === this._uid());
    }
    _canSee(pid) {
      if (this._realAdmin() || this._isOwn(pid)) return true;
      if (!this._me) return !(this._flPresent() && !this._meReady); // hide everyone until we know
      if (this._me.see === 'all') return true;
      const ids = new Set(this._me.see || []);
      if (ids.has(pid)) return true;
      const a = this._hass.states[pid] && this._hass.states[pid].attributes;
      return !!(a && (a.device_trackers || []).some((t) => ids.has(t)));
    }
    _canHist(pid) {
      if (this._realAdmin() || !this._me) return true;
      if (this._isOwn(pid)) return this._me.history !== 'none';
      return this._me.history === 'all' && this._canSee(pid);
    }
    _canLive(pid) {
      if (this._realAdmin() || !this._me) return true;
      return !!this._me.live && this._canSee(pid);
    }
    _tapFollows() { return this._config.on_person_tap !== 'trail'; }
    // Hidden by an admin on the map (applies to every login), or by the card's own exclude list.
    _excluded(pid) { return [].concat(this._config.exclude || []).includes(pid); }
    _isHidden(pid) { return this._excluded(pid) || this._hidden.includes(pid); }

    _flMemberOf(pid) {
      const trk = pid && this._trk(pid);
      const st = trk && this._hass.states[trk];
      return st && st.attributes.member_id ? st.attributes.member_id : null;
    }

    _watch(pid) {
      if (!this._canLive(pid)) return;
      const mid = this._flMemberOf(pid);
      if (mid) this._hass.callWS({ type: 'family_locator/watch', member: mid, minutes: 15 }).catch(() => {});
    }

    // The Family Locator tracker of a member. Found by its member_id, since Home Assistant may have
    // given it a different entity id (for example _2 after a person was removed and added again).
    _flTrkOf(mid) {
      const st = (this._raw || this._hass).states;
      if (this._trkMapFor !== st) {  // built once per state update (Home Assistant hands over a new states object)
        const map = Object.create(null);  // member ids like 'constructor' are plain keys here
        for (const id of Object.keys(st)) {
          const m = id.startsWith('device_tracker.') && st[id].attributes.member_id;
          if (m && !(m in map)) map[m] = id;
        }
        this._trkMap = map;
        this._trkMapFor = st;
      }
      return this._trkMap[mid] || 'device_tracker.family_locator_' + mid;
    }

    // Which Home Assistant person each Family Locator phone belongs to, so a person and their phone
    // show up once, not twice (#13). Uses the profile chosen when they were added. For phones added
    // without one, a person with the same first name counts, if exactly one matches.
    _flOwners() {
      const raw = this._raw || this._hass;
      if (!raw) return;
      const st = raw.states, own = {}, taken = new Set();
      const isFl = (t) => t.startsWith('device_tracker.family_locator_') || (st[t] && st[t].attributes.member_id);
      for (const [id, s] of Object.entries(st)) if (id.startsWith('person.') && (s.attributes.device_trackers || []).some(isFl)) taken.add(id);
      const first = (n) => String(n || '').trim().split(/\s+/)[0].toLowerCase();
      const fix = [];
      for (const m of this._fl || []) {
        const trk = this._flTrkOf(m.id);
        if (!st[trk]) continue;
        if (Object.values(st).some((s) => s.entity_id && s.entity_id.startsWith('person.') && (s.attributes.device_trackers || []).includes(trk))) continue;
        let pid = m.person && st[m.person] ? m.person : null;
        if (pid) fix.push([pid, trk]);
        else {
          const hits = Object.keys(st).filter((id) => id.startsWith('person.') && !taken.has(id) && !own[id] && first(st[id].attributes.friendly_name) === first(m.name));
          if (hits.length === 1) pid = hits[0];
        }
        if (pid && !own[pid]) { own[pid] = trk; taken.add(pid); }
      }
      setFlOwners(own);
      this._hass = thingView(flView(raw), this._things);
      // Phones set up for a chosen profile but never attached to it (a failed save, or an older
      // version): attach them now, once per page load. Needs an admin; others just see the merged view.
      if (this._realAdmin()) {
        this._fixed = this._fixed || new Set();
        for (const [pid, trk] of fix) {
          if (this._fixed.has(trk)) continue;
          this._fixed.add(trk);
          this._flLinkPerson(pid, trk, true).catch(() => {});
        }
      }
    }

    async _flLinkPerson(pid, trk, add) {
      const h = this._hass;
      const list = await h.callWS({ type: 'person/list' });
      const p = (list.storage || []).find((x) => 'person.' + x.id === pid);
      if (!p) return;
      const cur = p.device_trackers || [];
      const next = add ? [trk, ...cur.filter((t) => t !== trk)] : cur.filter((t) => t !== trk);
      await h.callWS({ type: 'person/update', person_id: p.id, name: p.name, user_id: p.user_id || null, device_trackers: next, picture: p.picture || null });
    }

    _devEnt(trk, suffix) {
      const h = this._hass;
      const reg = h.entities && trk ? h.entities[trk] : null;
      if (!reg || !reg.device_id) return null;
      for (const [eid, e] of Object.entries(h.entities)) if (e.device_id === reg.device_id && eid.endsWith(suffix)) return eid;
      return null;
    }

    _ensureHist(pid, force) {
      if (this._lite()) return;
      const trk = this._trk(pid);
      if (!trk) return;
      const rg = this._range && this._range.pid === pid ? this._range : null;
      const key = trk + '|' + this._hours + (rg ? '|' + rg.from + '-' + rg.to : '');
      const cur = this._hist[pid];
      const lu = this._hass.states[trk] ? this._hass.states[trk].last_updated : '';
      if (cur && cur.loading && cur.key === key) return;
      if (!force && cur && cur.key === key && cur.fetched && (cur.lu === lu || Date.now() - cur.fetched < 60000)) return;
      const rec = cur && cur.key === key ? cur : { key, pts: [], geo: [], trips: [] };
      rec.loading = true;
      rec.lu = lu;
      this._hist[pid] = rec;
      this._fetchHist(trk, pid).then(({ pts, geo }) => {
        rec.pts = pts;
        rec.geo = geo;
        rec.trips = detectTrips(pts);
        rec.ok = true;
        this._snapTrips(rec);
        rec.err = null;
      }).catch((e) => {
        rec.err = (e && e.message) || String(e);
      }).finally(() => {
        rec.loading = false;
        rec.fetched = Date.now();
        if (this._hist[pid] !== rec) return;
        this._sig = '';
        this._update();
        this._draw(!!(this._range && this._range.pid === pid && this._person === pid));
      });
    }

    /* ---------- check-ins (checkin.py on the server decides who may check in and who is told) ---------- */
    _ciGot(r) {
      const old = (this._ci && this._ci.last) || {};
      this._ci = { members: r.checkin_members || [], sub: r.checkin_sub || null, phones: r.checkin_phones || [], last: r.checkin_last || {} };
      for (const rec of Object.values(this._ciData || {})) {
        // Someone shown has a newer check-in: fetch again. Their history isn't allowed any more: drop it.
        if (rec.mids.some((m) => !(m in this._ci.last))) rec.items = rec.items.filter((c) => c.mid in this._ci.last);
        if (rec.mids.some((m) => this._ci.last[m] !== old[m])) rec.stale = true;
      }
      if (!this._ciUrlChecked) { this._ciUrlChecked = true; this._ciFromUrl(); }
    }

    // ?member= (a tapped check-in) and ?checkin=1 (a dashboard button), on first load and on every later
    // navigation while the card stays open. Each is used once, then taken out of the address.
    _ciFromUrl() {
      const mid = urlMember(location.search);
      if (mid) { this._memberWanted = mid; this._sig = ''; this._update(); }
      const u = new URL(location.href);
      if (u.searchParams.get('checkin') === '1' && this._ci) {
        u.searchParams.delete('checkin');
        history.replaceState(history.state, '', u.pathname + u.search + u.hash);
        if (this._ci.members.length) setTimeout(() => this._openCheckin(null), 0);
      }
    }

    _flMember(mid) { return (this._fl || []).find((x) => x.id === mid); }
    _memberMatches(mid, pid) { return memberMatches(this._flMember(mid), this._flTrkOf(mid), pid, this._hass.states); }
    _pidForMember(mid, persons) { return pidForMember(this._flMember(mid), this._flTrkOf(mid), persons, this._hass.states); }

    _membersForPid(pid) { return (this._fl || []).filter((m) => this._memberMatches(m.id, pid)).map((m) => m.id); }

    // A tapped check-in notification (?member=): open that person once the family and map are loaded.
    _ciResolveMember(persons) {
      if (!this._memberWanted || !this._flOk || !this._mapReady) return;
      const mid = this._memberWanted;
      this._memberWanted = null;
      const u = new URL(location.href);
      if (u.searchParams.has('member')) { u.searchParams.delete('member'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); }
      const pid = this._pidForMember(mid, persons);
      this._form = null;  // a form left open would keep the panel from showing the person
      if (!pid) { this._flash = tr("That person isn't on this map."); this._panel = 'people'; this._person = null; return; }
      this._panel = 'people';
      this._person = null;
      this._trip = null;
      setTimeout(() => this._openPerson(pid), 0);
    }

    _ensureCheckins(pid, force) {
      if (this._lite()) return;
      this._ciData = this._ciData || {};
      const mids = this._membersForPid(pid);
      const rg = this._range && this._range.pid === pid ? this._range : null;
      const key = mids.join(',') + '|' + this._hours + (rg ? '|' + rg.from + '-' + rg.to : '');
      const cur = this._ciData[pid];
      if (!mids.length) { if (!cur || cur.key !== key) this._ciData[pid] = { key, mids, items: [], at: Date.now() }; return; }
      // Fetched again when the time range changes, someone has a newer check-in, and every 5 minutes (old ones are pruned).
      if (!force && cur && cur.key === key && !cur.stale && (cur.loading || Date.now() - cur.at < (cur.err ? 60000 : 300000))) return;
      const rec = { key, mids, items: cur && cur.key === key ? cur.items : [], loading: true, at: Date.now() };
      this._ciData[pid] = rec;
      const now = Date.now(), from = rg ? rg.from : now - this._hours * 3600e3, to = rg ? rg.to : now + 60e3;
      Promise.all(mids.map((m) => this._ciAll(m, Math.floor(from / 1000), Math.ceil(to / 1000))))
        .then((lists) => { if (this._ciData[pid] === rec) { rec.items = [].concat(...lists); rec.err = null; } })
        .catch((e) => { if (this._ciData[pid] === rec) { rec.items = []; rec.err = (e && e.message) || String(e); } })
        .finally(() => { if (this._ciData[pid] !== rec) return; rec.loading = false; rec.at = Date.now(); this._sig = ''; this._update(); });
    }

    async _ciAll(mid, start, end) {
      const out = [];
      let after = null;
      for (let page = 0; page < 100; page++) {
        const r = await this._hass.callWS(Object.assign({ type: 'family_locator/checkins', member: mid, start, end }, after ? { after } : {}));
        for (const c of r.items || []) out.push(Object.assign({ mid }, c));
        if (!r.next) break;
        after = r.next;
      }
      return out;
    }

    // Check-ins to show for a person, inside the time range on screen.
    _ciFor(pid) {
      const rec = this._ciData && this._ciData[pid];
      if (!rec) return [];
      const rg = this._range && this._range.pid === pid ? this._range : null;
      const from = rg ? rg.from : Date.now() - this._hours * 3600e3, to = rg ? rg.to : Infinity;
      return rec.items.filter((c) => c.tst * 1000 >= from && c.tst * 1000 <= to);
    }

    _ciSig() {
      return JSON.stringify(this._ci || null) + JSON.stringify(this._ciSaving || null) + (this._ciMsg || '') + Object.entries(this._ciData || {}).map(([k, r]) => k + r.at + (r.loading ? 'l' : '') + r.items.length + (r.err || '')).join(',');
    }

    _ciRowHtml(c) {
      const where = c.place ? tr('Checked in at {place}', { place: esc(c.place) }) : tr('Checked in');
      return `<div class="trip ci"><div class="tt"><span><ha-icon icon="mdi:map-marker-check-outline"></ha-icon> ${fmtTime(c.tst * 1000)}</span></div><div class="route"><span>${where}</span></div></div>`;
    }

    // Check-ins on their own, under a message about the trips (no phone, loading, couldn't load).
    _ciListHtml(cis) {
      return this._timelineHtml(mergeTimeline([], cis), () => '');
    }

    // The Check in button: above the People list, or on your own trips page.
    _ciButtonHtml(pid) {
      const mine = (this._ci && this._ci.members) || [];
      const mids = pid ? this._membersForPid(pid).filter((m) => mine.includes(m)) : mine;
      if (!mids.length) return '';
      return `<div class="row ci-row"><button class="btn small" data-act="ci-open"${pid ? ` data-mid="${esc(mids[0])}"` : ''}><ha-icon icon="mdi:map-marker-check-outline"></ha-icon>${tr('Check in')}</button></div>`;
    }

    _ciSettingsHtml() {
      const ci = this._ci;
      if (!ci) return '';
      const saving = this._ciSaving;  // the set being saved, while a save is on its way
      const on = new Set(saving || (ci.sub ? ci.sub.phones : []));
      const owned = new Set(ci.phones.map((p) => p.svc));
      const dis = saving ? 'disabled' : '';
      const phones = ci.phones.length
        ? ci.phones.map((p) => `<div class="pref"><label>${esc(p.name)}</label><input type="checkbox" data-act="ci-phone" data-svc="${esc(p.svc)}" ${on.has(p.svc) ? 'checked' : ''} ${dis}></div>`).join('')
        : `<div class="hint">${tr('This login has no Home Assistant app to send check-ins to.')}</div>`;
      // On, but none of the phones it goes to are listed (the app was removed or renamed): nothing to
      // switch off, so Stop is the way out. Otherwise switching your phones off is how you stop.
      const noPhone = ci.sub && !ci.sub.phones.some((s) => owned.has(s));
      return `<div class="sec" style="margin-top:14px">${tr('Get check-ins')}</div>
        <div class="hint">${tr('Get a notification on your phone when someone checks in.')}</div>
        ${noPhone ? `<div class="hint">${tr('On, but none of your phones can get them right now.')}</div>` : ''}${phones}
        ${noPhone ? `<div class="row"><button class="btn small ghost" data-act="ci-stop" ${dis}>${tr('Stop getting check-ins')}</button></div>` : ''}
        ${this._ciMsg ? `<div class="msg">${esc(this._ciMsg)}</div>` : ''}`;
    }

    async _ciAct(act, el) {
      if (act === 'ci-open') return this._openCheckin(el.dataset.mid || null);
      if (act !== 'ci-phone' && act !== 'ci-stop') return;
      // One save at a time: the switches are disabled until it's done, so taps can't race each other.
      if (!this._ci || this._ciSaving) return;
      const owned = new Set(this._ci.phones.map((p) => p.svc));
      const want = new Set((this._ci.sub ? this._ci.sub.phones : []).filter((s) => owned.has(s)));
      if (act === 'ci-stop') want.clear();
      else if (el.checked) want.add(el.dataset.svc);
      else want.delete(el.dataset.svc);
      this._ciSaving = [...want];
      this._ciMsg = '';
      this._sig = '';
      this._update();
      try {
        const sub = await this._hass.callWS({ type: 'family_locator/checkin_subs', phones: [...want], page: (location.pathname || '/').split('?')[0] });
        if (this._ci) this._ci.sub = sub;  // the current state, even if a refresh replaced it meanwhile
        this._ciMsg = sub ? tr("You'll get check-ins on your phone.") : tr("You won't get check-ins any more.");
      } catch (e) {
        this._ciMsg = tr("Couldn't change that: {err}", { err: (e && e.message) || e });
      }
      this._ciSaving = null;
      this._sig = '';
      this._update();
    }

    // The Check in box. A window of its own over the page, so a location update redrawing the card
    // can't wipe what's being typed.
    _openCheckin(mid) {
      const ci = this._ci;
      if (!ci || !ci.members.length) return;
      if (this._ciClose) this._ciClose();
      const mine = ci.members, memberOf = (id) => (this._fl || []).find((m) => m.id === id) || {};
      let cur = mid && mine.includes(mid) ? mid : mine[0];
      const host = this._ciHost = document.createElement('div');
      host.className = 'fl-checkin';
      const sr = host.attachShadow({ mode: 'open' });
      const admin = this._isAdmin(); // not for an admin login marked as a kid, like the rest of the card
      sr.innerHTML = `<style>
        .bg{position:fixed;left:0;right:0;top:var(--vv-top,0px);height:var(--vv-h,100%);box-sizing:border-box;z-index:2147483000;display:grid;place-items:start center;padding:max(12px,4vh) 16px 12px;background:rgba(0,0,0,.6);font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
        .box{max-width:420px;width:100%;max-height:100%;overflow:auto;box-sizing:border-box;padding:20px;border-radius:18px;background:#0f1b2b;border:1px solid rgba(79,209,255,.35);box-shadow:0 10px 40px rgba(0,0,0,.6);color:#e8f4ff;font-size:15px;line-height:1.5}
        h2{margin:0 0 12px;font-size:20px}
        label{display:block;margin:10px 0 4px;font-weight:600}
        input[type=text],select{width:100%;box-sizing:border-box;padding:11px;border-radius:10px;border:1px solid rgba(79,209,255,.35);background:#07101d;color:#e8f4ff;font:16px system-ui,sans-serif}
        .chk{display:flex;gap:8px;align-items:center;font-weight:400}
        .note,.small{color:#9fb4c8;font-size:13px;margin-top:6px}
        .msg{min-height:1.5em;margin-top:10px}
        .btns{display:flex;gap:10px;margin-top:14px}
        button{flex:1;padding:12px;border:0;border-radius:12px;font:700 16px system-ui,sans-serif;cursor:pointer}
        .go{background:#4fd1ff;color:#03121e}.go:disabled{opacity:.5;cursor:default}
        .cancel{background:transparent;color:#e8f4ff;border:1px solid rgba(232,244,255,.3)}
      </style>
      <div class="bg"><form class="box" role="dialog" aria-modal="true" aria-labelledby="t">
        <h2 id="t">${tr('Check in')}</h2>
        ${mine.length > 1 ? `<label>${tr('Who')}<select name="who">${mine.map((id) => `<option value="${esc(id)}" ${id === cur ? 'selected' : ''}>${esc(memberOf(id).name || id)}</option>`).join('')}</select></label>` : ''}
        <label for="place">${tr('Where are you?')}</label>
        <input type="text" id="place" name="place" maxlength="80" autocomplete="off" placeholder="${esc(tr("Like Grandma's"))}">
        <div class="note"></div>
        ${admin ? `<label class="chk"><input type="checkbox" name="save">${tr('Save as a place')}</label><div class="small save-why"></div>` : ''}
        <div class="msg" role="status"></div>
        <div class="btns"><button type="button" class="cancel">${tr('Cancel')}</button><button type="submit" class="go">${tr('Check in')}</button></div>
      </form></div>`;
      const q = (s) => sr.querySelector(s);
      const input = q('[name=place]'), note = q('.note'), msg = q('.msg'), go = q('.go'), save = q('[name=save]');
      let snap = null, auto = '', edited = false, staleNow = false, hereName = '';
      const why = q('.save-why');
      const zoneNames = () => Object.keys(this._hass.states).filter((z) => z.startsWith('zone.')).map((z) => this._zoneName(z));
      // Save as a place: greyed out with the reason underneath, so it's clear why it can't be ticked.
      const updateSave = () => {
        if (!save) return;
        const block = saveAsPlaceBlock(input.value, hereName, zoneNames(), staleNow);
        save.disabled = !!block;
        if (block) save.checked = false;
        const name = input.value.trim();
        why.textContent = block === 'stale' ? tr('Your location is too old to save as a place.')
          : block === 'empty' ? tr('Type a name to save this as a place.')
            : block === 'here' ? tr("You're at {place}, which is already a saved place.", { place: hereName })
              : block === 'taken' ? tr("There's already a place called {place}.", { place: name })
                : tr("A saved place is shared with the whole family and sent to everyone's phones.");
      };
      // Fit the box to the part of the screen that's visible: on a phone the keyboard covers the bottom
      // half, and the page underneath doesn't move. Near the top, so Check in sits just under the text box.
      const vv = window.visualViewport;
      const fit = () => {
        if (!vv) return;
        const bgEl = sr.querySelector('.bg');
        bgEl.style.setProperty('--vv-top', vv.offsetTop + 'px');
        bgEl.style.setProperty('--vv-h', vv.height + 'px');
      };
      if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
      const close = () => {
        if (vv) { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); }
        host.remove();
        if (this._ciHost === host) { this._ciHost = null; this._ciClose = null; }
      };
      this._ciClose = close;
      const suggest = () => {
        const last = memberOf(cur).last || null;
        snap = last && last.lat != null && last.lon != null ? { tst: last.tst, lat: +last.lat, lon: +last.lon } : null;
        const z = snap ? this._zoneIdAt(snap.lat, snap.lon) : null;
        const geo = snap ? geoCached(snap.lat, snap.lon) : null;
        hereName = z ? this._zoneName(z) : '';
        const s = checkinSuggest(snap, hereName, geo || null, Date.now());
        edited = false;
        auto = s.text;
        input.value = s.text;
        const ahead = snap && snap.tst * 1000 > Date.now() + CHECKIN_FUTURE_MS;
        note.textContent = !snap ? tr("There's no location for you yet.")
          : ahead ? tr("Your phone's clock looks wrong, so its location can't be used. Type where you are.")
            : s.stale ? tr('Your last location is from {ago}. Type where you are.', { ago: ago(snap.tst * 1000) }) : '';
        staleNow = s.stale;
        if (save) save.checked = false;
        updateSave();
        if (!s.stale && !s.text && snap && geo === undefined) {
          const asked = snap;
          reverseGeo(asked.lat, asked.lon).then((g) => {
            if (snap !== asked || edited || !g) return; // moved on, or they've started typing: keep theirs
            const t = checkinSuggest(asked, '', g, Date.now()).text;
            if (t) { auto = t; input.value = t; updateSave(); }
          });
        }
      };
      input.addEventListener('input', () => { edited = true; updateSave(); });  // anything typed counts as typed, even the same words
      const who = q('[name=who]');
      if (who) who.addEventListener('change', () => { cur = who.value; msg.textContent = ''; suggest(); });
      q('.cancel').addEventListener('click', close);
      q('.bg').addEventListener('click', (e) => { if (e.target === q('.bg')) close(); });
      host.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
      q('form').addEventListener('submit', async (e) => {
        e.preventDefault();
        if (go.disabled) return;
        const lock = (on) => { for (const c of [go, input, save, who]) if (c) c.disabled = on; };
        const wantSave = !!(save && save.checked);  // as it was when Check in was tapped
        lock(true);
        msg.textContent = tr('Checking in…');
        const text = input.value.trim();
        const req = { type: 'family_locator/checkin', member: cur, place: text || null, place_auto: !!text && !edited && text === auto };
        if (snap) req.shown = snap;
        try {
          const r = await this._hass.callWS(req);
          let done = r.place ? tr('Checked in at {place}.', { place: r.place }) : tr('Checked in.');
          if (wantSave && r.lat == null) done = tr('Checked in. Your location was too old to save as a place.');
          else if (wantSave) {
            try {
              if (!r.place) throw new Error(tr('Type a name for the place.'));
              await this._hass.callWS({ type: 'zone/create', name: r.place, latitude: r.lat, longitude: r.lon, radius: 100, icon: 'mdi:map-marker', passive: false });
              done += ' ' + tr('Saved as a place.');
            } catch (ze) {
              done = tr("Checked in, but couldn't save the place: {err}", { err: (ze && ze.message) || ze });
            }
          }
          msg.textContent = done;
          this._flash = done;
          for (const rec of Object.values(this._ciData || {})) rec.stale = true;
          this._flAt = 0;
          this._sig = '';
          this._update();
          setTimeout(close, 1800);
        } catch (err) {
          msg.textContent = (err && err.message) || String(err);
          if (err && err.code === 'moved') {
            // Get the new location and suggest again, still locked so nothing typed meanwhile is lost.
            // What they typed before stays only if they typed it.
            const typed = edited ? input.value : null;
            try { const m = await this._hass.callWS({ type: 'family_locator/members' }); this._fl = m.members || this._fl; } catch (e2) { /* keep the old one */ }
            suggest();
            if (typed != null) { input.value = typed; edited = true; }
          }
          lock(false);
          updateSave();  // still greyed out for an old location or an existing place's name
        }
      });
      document.body.appendChild(host);
      fit();
      suggest();
      input.focus();
      // When the keyboard opens, keep the Check in button in view.
      input.addEventListener('focus', () => setTimeout(() => go.scrollIntoView({ block: 'nearest' }), 300));
    }

    _ensureDrive(pid) {
      if (this._lite()) return;
      const h = this._hass, s = h.states[pid], a = s.attributes, home = h.states['zone.home'];
      if (!home || home.attributes.latitude == null || a.latitude == null || s.state === 'home') return;
      const ft = h.states[this._trk(pid)];
      if (ft && ft.attributes.member_id) return; // Family Locator works this out on the server
      this._drive = this._drive || {};
      const key = (+a.latitude).toFixed(3) + ',' + (+a.longitude).toFixed(3);
      const cur = this._drive[pid];
      if (cur && (cur.loading || (cur.key === key && cur.ok) || Date.now() - cur.at < 120000)) return;
      const rec = { key, loading: true, at: Date.now(), mi: cur ? cur.mi : null, min: cur ? cur.min : null };
      this._drive[pid] = rec;
      driveHome(+a.latitude, +a.longitude, +home.attributes.latitude, +home.attributes.longitude)
        .then((r) => { rec.mi = r.mi; rec.min = r.min; rec.ok = true; })
        .catch(() => {})
        .finally(() => { rec.loading = false; rec.at = Date.now(); this._sig = ''; this._update(); });
    }

    _snapTrips(rec) {
      for (const t of rec.trips) {
        snapTrip(t).then((s) => {
          if (!s || !s.coords) return;
          t.snap = s.coords;
          if (s.miles > 0.05) {
            t.dist = s.miles;
            t.avgMph = t.dist / (Math.max(60e3, t.t1 - t.t0) / 3600e3);
          }
          clearTimeout(this._rdT);
          this._rdT = setTimeout(() => { this._sig = ''; this._update(); this._draw(false); }, 300);
        }).catch(() => {});
      }
    }

    // A member's points from start to end (now when null), every page of them, oldest first (#68).
    async _trackAll(member, start, end) {
      const msg = { type: 'family_locator/track', member, start };
      if (end) msg.end = end;
      let r = await this._hass.callWS(msg);
      const out = { fields: r.fields, points: r.points.slice() };
      for (let pages = 1; r.more && r.next_start != null && pages < 15; pages++) {
        r = await this._hass.callWS({ ...msg, start: r.next_start });
        for (const row of r.points) out.points.push(row);
      }
      return out;
    }

    // Family Locator phones: points stored by the time the phone recorded them (offline stretches backfill).
    async _fetchHist(trk, pid) {
      const h = this._hass, st = h.states[trk];
      if (!st || !st.attributes.member_id) return this._fetchRec(trk);
      const rg = this._range && this._range.pid === pid ? this._range : null;
      const start = Math.floor(rg ? rg.from / 1000 : Date.now() / 1000 - this._hours * 3600);
      const r = await this._trackAll(st.attributes.member_id, start, rg ? Math.ceil(rg.to / 1000) : null);
      if (rg) r.points = r.points.filter((row) => row[r.fields.indexOf('tst')] * 1000 <= rg.to);
      const F = r.fields, ix = (k) => F.indexOf(k);
      const iT = ix('tst'), iLa = ix('lat'), iLo = ix('lon'), iA = ix('acc'), iV = ix('vel'), iB = ix('backfilled');
      const fl = [];
      for (const row of r.points) {
        if (row[iA] != null && row[iA] > 250) continue;
        const p = { t: row[iT] * 1000, lat: row[iLa], lon: row[iLo], spd: row[iV] != null && row[iV] >= 0 ? row[iV] / 3.6 : null, bf: !!row[iB] };
        const q = fl[fl.length - 1];
        if (q) {
          const d = mi(q, p), hrs = Math.max((p.t - q.t) / 3600e3, 1 / 3600);
          if (d > 0.5 && d / hrs > 150) continue;
        }
        fl.push(p);
      }
      // Before this phone joined Family Locator, use the person's older tracker for the rest of the window.
      let old = { pts: [], geo: [] };
      const a = pid && h.states[pid] ? h.states[pid].attributes : {};
      const prev = (a.device_trackers || []).find((t) => t !== trk && h.states[t] && h.states[t].attributes.source_type === 'gps');
      const firstT = fl.length ? fl[0].t : Date.now();
      if (prev && firstT > Date.now() - this._hours * 3600e3 + 60e3) {
        try { old = await this._fetchRec(prev); } catch (e) { /* older history is optional */ }
      }
      return { pts: old.pts.filter((p) => p.t < firstT - 1000).concat(fl), geo: old.geo };
    }

    async _fetchRec(trk) {
      const geoE = this._devEnt(trk, '_geocoded_location');
      const end = new Date(), start = new Date(end.getTime() - this._hours * 3600e3);
      const ids = [trk];
      if (geoE) ids.push(geoE);
      const r = await this._hass.callWS({
        type: 'history/history_during_period',
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        entity_ids: ids,
        include_start_time_state: true,
        significant_changes_only: false,
        minimal_response: false,
        no_attributes: false,
      });
      let lastA = {};
      const raw = [];
      const ent = this._hass.entities && this._hass.entities[trk];
      const msOk = !!(ent && ent.platform === 'mobile_app'); // only the Home Assistant app's speed is known to be m/s
      for (const e of r[trk] || []) {
        const a = e.a || lastA;
        lastA = a;
        const t = (e.lu != null ? e.lu : e.lc || 0) * 1000;
        if (a.latitude == null || a.longitude == null) continue;
        if (a.gps_accuracy != null && +a.gps_accuracy > 250) continue;
        const spd = msOk && a.speed != null && !isNaN(+a.speed) && +a.speed >= 0 ? +a.speed : null;
        raw.push({ t, lat: +a.latitude, lon: +a.longitude, spd });
      }
      raw.sort((x, y) => x.t - y.t);
      const pts = [];
      for (const p of raw) {
        const q = pts[pts.length - 1];
        if (q) {
          const d = mi(q, p), hrs = Math.max((p.t - q.t) / 3600e3, 1 / 3600);
          if (d > 0.5 && d / hrs > 150) continue;
          if (d < 0.003 && p.t - q.t < 60000) continue;
        }
        pts.push(p);
      }
      const geo = ((geoE && r[geoE]) || []).map((e) => ({ t: (e.lu != null ? e.lu : e.lc || 0) * 1000, s: e.s }));
      return { pts, geo };
    }

    _selTrip() {
      if (this._trip == null || !this._person) return null;
      const rec = this._hist[this._person];
      return (rec && rec.trips ? rec.trips : []).find((t) => t.t0 === this._trip) || null;
    }

    _zoneAt(lat, lon) {
      let best = null, br = Infinity;
      for (const [id, s] of Object.entries(this._hass.states)) {
        if (!id.startsWith('zone.')) continue;
        const a = s.attributes;
        if (a.passive || a.latitude == null) continue;
        const r = a.radius || 100;
        if (miles(lat, lon, a.latitude, a.longitude) * 1609.34 <= r + 60 && r < br) { br = r; best = id === 'zone.home' ? tr('Home') : a.friendly_name || id; }
      }
      return best;
    }

    _place(p, t, geo) {
      const z = this._zoneAt(p.lat, p.lon);
      if (z) return z;
      let best = null, bd = Infinity;
      for (const g of geo || []) {
        const d = Math.abs(g.t - t);
        if (d < bd) { bd = d; best = g; }
      }
      if (best && bd < 20 * 60e3 && best.s && !['unknown', 'unavailable'].includes(best.s)) return String(best.s).split(/[,\n]/)[0];
      const g = geoCached(p.lat, p.lon);
      if (g) return g.short;
      if (g === undefined) {
        reverseGeo(p.lat, p.lon).then((v) => { if (v) { clearTimeout(this._gT); this._gT = setTimeout(() => { this._sig = ''; this._update(); }, 400); } });
        return tr('Looking up address…');
      }
      return p.lat.toFixed(4) + ', ' + p.lon.toFixed(4);
    }

    /* ---------- side panel ---------- */
    _update() {
      const h = this._hass;
      if (!h || !this._root) return;
      if (this._prefsOk && !PREF.holidayIntro) this._holidayIntro();
      // Only people with a phone (at least one tracker) belong on the map. Logins for wall displays,
      // MQTT or other apps get a person in Home Assistant too, but there's nothing to track.
      const all = Object.keys(h.states).filter((id) => id.startsWith('person.') && (h.states[id].attributes.device_trackers || []).length).sort();
      const linked = new Set(all.flatMap((p) => h.states[p].attributes.device_trackers || []));
      for (const id of Object.keys(h.states).sort()) if (id.startsWith('device_tracker.family_locator_') && !linked.has(id)) all.push(id);
      // Extra trackers from the card's trackers: option (Traccar, a car tracker, ...), shown like a person. (#8)
      for (const id of [].concat(this._config.trackers || [], (this._things || []).map((t) => t.entity_id))) {
        if (typeof id === 'string' && id.startsWith('device_tracker.') && h.states[id] && !linked.has(id) && !all.includes(id)) all.push(id);
      }
      const everyone = all.filter((p) => !this._isHidden(p));
      // Open on one person: the card's focus option, a ?person= link, or ⋮ → Settings → Open on (#30)
      if (this._focusWanted && this._mapReady && h.states[this._focusWanted] && this._panel === 'people') {
        const w = this._focusWanted;
        this._focusWanted = null;
        setTimeout(() => this._openPerson(w), 0);
      }
      this._everyone = everyone;
      this._hiddenNow = all.filter((p) => this._isHidden(p));
      this._flPoll();
      const persons = everyone.filter((p) => this._canSee(p));
      this._persons = persons;
      if (this._person && !persons.includes(this._person)) { this._person = null; this._panel = 'people'; this._trip = null; }
      this._ciResolveMember(persons);
      if (this._panel === 'trips' && this._person && this._canHist(this._person)) this._ensureCheckins(this._person, false);
      this._root.querySelectorAll('.hours button').forEach((b) => b.classList.toggle('on', +b.dataset.h === this._hours));
      this._root.querySelectorAll('.modes button').forEach((b) => b.classList.toggle('on', b.dataset.m === this._mode));
      for (const p of persons) if (this._canHist(p)) this._ensureHist(p, false);
      for (const p of persons) this._ensureDrive(p);
      if (!this._mapFailed) {
        const located = persons.filter((p) => h.states[p].attributes.latitude != null);
        const note = this._root.querySelector('.mapnote');
        note.textContent = located.length ? '' : tr('Waiting for phones to share their location…');
        note.classList.toggle('show', !located.length);
      }
      this._drawLive();
      const sig = persons.map((id) => { const s = h.states[id]; return id + s.state + s.last_updated + (this._isKidPerson(id) ? 'k' : ''); }).join('|') + (this._flash || '')
        + '#' + JSON.stringify(PREF) + this._panel + this._person + this._trip + this._hours + this._follow + this._followTrail + JSON.stringify(this._me) + this._hidden.join(',') + I18N.lang
        + (this._follow && this._person ? '#' + ((h.states[this._trk(this._person)] || {}).last_updated || '') : '')
        + '#' + Object.values(this._hist).map((r) => r.fetched + (r.loading ? 'l' : '')).join(',') + '#' + this._ciSig()
        + '#' + (this._isAdmin() ? this._ruleSigNow() + Object.keys(h.states).filter((z) => z.startsWith('zone.')).join(',') + this._confirm : '');
      if (this._isAdmin() && !this._rulesLoading && this._ruleSigNow() !== this._rulesSig) this._loadRules();
      if (sig === this._sig) return;
      this._sig = sig;
      if (!this._form) this._renderSide();
      this._renderTripCard();
    }

    _thingsHtml() {
      const list = this._things || [];
      if (!list.length) return '';
      return `<div class="sec" style="margin-top:12px">${tr('Tags and trackers')}</div>` + list.map((t) => {
        const st = this._raw.states[t.entity_id];
        const seen = st ? ago(st.last_updated) : tr('not found');
        return `<div class="ph" style="margin:6px 0"><div class="phr" style="cursor:default"><ha-icon icon="${THING_ICON[t.kind] || THING_ICON.tag}" style="color:#4fd1ff"></ha-icon><span class="pn">${esc(t.name)}</span><span class="pw">${esc(tr('Updated {ago}', { ago: seen }))}</span>`
          + `<button class="btn small ghost danger" data-act="thing-del" data-id="${esc(t.entity_id)}">${this._confirm === 'th:' + t.entity_id ? tr('Tap again') : tr('Remove')}</button></div></div>`;
      }).join('');
    }

    _thingFormHtml() {
      const f = this._form, h = this._raw;
      const used = new Set([...(this._things || []).map((t) => t.entity_id), ...Object.values(h.states).filter((s) => s.entity_id.startsWith('person.')).flatMap((s) => s.attributes.device_trackers || [])]);
      const cands = Object.keys(h.states).filter((id) => id.startsWith('device_tracker.') && !id.startsWith('device_tracker.family_locator_') && !used.has(id)).sort();
      const kinds = [['tag', tr('Tag')], ['keys', tr('Keys')], ['bag', tr('Bag')], ['car', tr('Car')], ['bike', tr('Bike')], ['pet', tr('Pet')]];
      return `<div class="form">
        <div class="fh"><ha-icon icon="mdi:tag-outline"></ha-icon> ${tr('Add a tag or tracker')}</div>
        <div class="sub">${tr('Anything Home Assistant already tracks can go on the family map: a Tile, an AirTag or SmartTag shared into Home Assistant, a car, a GPS tracker.')}</div>
        <label class="f">${tr('Tracker')}</label>
        ${cands.length ? `<select class="in" name="th_ent">${cands.map((id) => `<option value="${esc(id)}" ${f.ent === id ? 'selected' : ''}>${esc((h.states[id].attributes.friendly_name || id) + ' · ' + id)}</option>`).join('')}</select>` : `<div class="msg">${tr('No trackers to add. Add the tag\u2019s own integration (for example Tile) to Home Assistant first.')}</div>`}
        <label class="f">${tr('Name on the map')}</label>
        <input class="in" name="th_name" value="${esc(f.name || '')}" placeholder="${esc(tr('Car keys'))}">
        <label class="f">${tr('Icon')}</label>
        <select class="in" name="th_kind">${kinds.map(([v, l]) => `<option value="${v}" ${f.kind === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <div class="warn" style="margin-top:12px"><div class="wi"><ha-icon icon="mdi:information-outline" style="color:#ffb020"></ha-icon><span><b>${tr('Less up to date than a phone.')}</b> ${tr('Tags only update when a phone with their app passes nearby, so they can be minutes or hours behind. Great for “where did I leave it”, not for following live.')}</span></div></div>
        ${f.err ? `<div class="msg">${esc(f.err)}</div>` : ''}
        <div class="row"><button class="btn ghost" data-act="cancel">${tr('Cancel')}</button><button class="btn" data-act="thing-save">${tr('Add to map')}</button></div>
      </div>`;
    }

    _avatar(pid, sm) {
      const a = this._hass.states[pid].attributes;
      const pic = a.fl_thing ? `<ha-icon icon="${THING_ICON[a.fl_thing] || THING_ICON.tag}"></ha-icon>` : a.entity_picture ? `<img src="${esc(a.entity_picture)}" alt="">` : esc(initials(a.friendly_name || pid));
      return `<div class="av${sm ? ' sm' : ''}" style="--c:${this._color(pid)}">${pic}<i></i></div>`;
    }

    // Lite (location-only) mode is for the Shelly wall screen itself: a touch screen that isn't a phone.
    // Phones and computers opening the same dashboard get the full page with trip history and alerts.
    _stacked() {
      const l = String(this._config.layout || 'auto').toLowerCase();
      if (l === 'stacked') return true;
      if (l === 'side') return false;
      if (this._config.mobile) return true;
      const w = this.getBoundingClientRect().width;
      return w > 0 && w < STACK_BELOW;
    }

    _layout() {
      const wrap = this._root && this._root.querySelector('.wrap');
      if (!wrap) return;
      const on = this._stacked();
      if (wrap.classList.contains('mobile') !== on) {
        wrap.classList.toggle('mobile', on);
        if (this._mapObj) requestAnimationFrame(() => this._mapObj.resize());
      }
    }

    _lite() {
      if (!this._config.lite) return false;
      if (this._config.lite === 'always') return true;
      const touch = (navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window;
      const minSide = Math.min(screen.width || 0, screen.height || 0);
      return touch && minSide >= 600;
    }

    _isAdmin() { return !this._lite() && !!(this._hass.user && this._hass.user.is_admin) && !this._meIsKid(); }

    _first(pid) { return String((this._hass.states[pid] && this._hass.states[pid].attributes.friendly_name) || pid).split(' ')[0]; }

    _zoneName(z) { return z === 'zone.home' ? tr('Home') : (this._hass.states[z] && this._hass.states[z].attributes.friendly_name) || z; }

    // The saved place someone is in (the smallest one that contains them): its entity id, or null.
    _zoneIdAt(lat, lon) {
      let best = null, bestR = Infinity;
      for (const [id, st] of Object.entries(this._hass.states)) {
        if (!id.startsWith('zone.')) continue;
        const a = st.attributes;
        if (a.latitude == null || a.passive) continue;
        const r = +a.radius || 100;
        if (miles(lat, lon, +a.latitude, +a.longitude) * 1609.344 <= r && r < bestR) { best = id; bestR = r; }
      }
      return best;
    }

    _placeAddress(zone) {
      const p = zone && this._places && this._places[zone];
      return p && p.address ? p.address : null;
    }

    _zones() {
      return Object.keys(this._hass.states).filter((id) => id.startsWith('zone.'))
        .sort((a, b) => (a === 'zone.home' ? -1 : b === 'zone.home' ? 1 : this._zoneName(a).localeCompare(this._zoneName(b))))
        .map((id) => ({ id, name: this._zoneName(id) }));
    }

    _myPhones() {
      const h = this._hass, uid = h.user && h.user.id, out = [];
      const notify = (h.services && h.services.notify) || {};
      for (const pid of this._persons) {
        const a = h.states[pid].attributes;
        if (!uid || a.user_id !== uid) continue;
        for (const t of a.device_trackers || []) {
          const svc = 'mobile_app_' + t.split('.')[1];
          if (notify[svc]) out.push({ svc, name: (h.states[t] && h.states[t].attributes.friendly_name) || svc, main: t === a.source });
        }
      }
      // The Home Assistant apps signed in with this login, even when their tracker isn't on the person (#44).
      for (const p of this._ownPhones || []) {
        if (notify[p.svc] && !out.some((x) => x.svc === p.svc)) out.push({ svc: p.svc, name: p.name || p.svc, main: !out.length });
      }
      return out;
    }

    _whoText(m) {
      const names = peopleOf(m).map((p) => this._first(p));
      return names.length > 2 ? names.slice(0, -1).join(', ') + ' & ' + names[names.length - 1] : names.join(' & ');
    }

    _ruleText(m) {
      const who = this._whoText(m), place = this._zoneName(m.zone);
      if (m.type === 'speeding') return tr(peopleOf(m).length > 1 ? '{who} are speeding' : '{who} is speeding', { who });
      if (peopleOf(m).length > 1) {
        if (m.type === 'arrive') return tr('{who} arrive at {place}', { who, place });
        if (m.type === 'leave') return tr('{who} leave {place}', { who, place });
        if (m.type === 'arrive_leave') return tr('{who} arrive at or leave {place}', { who, place });
        if (m.type === 'not_left') return tr("{who} haven't left {place} by {time}", { who, place, time: fmtClock(m.time) });
        return tr("{who} haven't arrived at {place} by {time}", { who, place, time: fmtClock(m.time) });
      }
      if (m.type === 'arrive') return tr('{who} arrives at {place}', { who, place });
      if (m.type === 'arrive_leave') return tr('{who} arrives at or leaves {place}', { who, place });
      if (m.type === 'leave') return tr('{who} leaves {place}', { who, place });
      if (m.type === 'not_left') return tr("{who} hasn't left {place} by {time}", { who, place, time: fmtClock(m.time) });
      return tr("{who} hasn't arrived at {place} by {time}", { who, place, time: fmtClock(m.time) });
    }

    _ruleSigNow() {
      return Object.entries(this._hass.states)
        .filter(([e, s]) => e.startsWith('automation.') && String(s.attributes.id || '').startsWith('fl_'))
        .map(([e, s]) => e + s.state).join(',');
    }

    async _loadRules() {
      if (!this._isAdmin() || this._rulesLoading) return;
      this._rulesLoading = true;
      const sigAtStart = this._ruleSigNow();
      try {
        const h = this._hass, out = {};
        for (const [eid, s] of Object.entries(h.states)) {
          const id = String(s.attributes.id || '');
          if (!eid.startsWith('automation.') || !id.startsWith('fl_')) continue;
          const prev = this._rules && this._rules[eid];
          let cfg = prev && prev.id === id ? prev.cfg : null;
          if (!cfg) { try { cfg = await h.callApi('GET', 'config/automation/config/' + id); } catch (e) { cfg = null; } }
          if (cfg) out[eid] = { id, entity: eid, cfg };
        }
        this._rules = out;
        this._upgradeRules(out);
      } finally {
        this._rulesLoading = false;
        this._rulesSig = sigAtStart;
        if (!this._form) { this._sig = ''; this._update(); }
      }
    }

    _rulesHtml(which) {
      const uid = this._hass.user && this._hass.user.id;
      const list = Object.values(this._rules || {}).filter((r) => r.cfg.variables && r.cfg.variables.fl_rule).map((r) => {
        const m = r.cfg.variables.fl_rule;
        return { r, m, subs: subsOf(m) };
      });
      const rows = list.filter(({ m, subs }) => (which === 'others' ? m.owner !== uid && !subs[uid] : m.owner === uid || !!subs[uid]));
      if (!rows.length) {
        return which === 'others' ? '' : `<div class="hint">${tr("No alerts yet. Example: get a notification if your child hasn't left a house by 7:30 AM on school days. Only the parents who sign up for an alert get it.")}</div>`;
      }
      return rows.map(({ r, m, subs }) => {
        const on = this._hass.states[r.entity] && this._hass.states[r.entity].state === 'on';
        const mineOwner = m.owner === uid;
        const others = Object.keys(subs).filter((u) => u !== uid).map((u) => this._userName(u));
        const meta = [daysLabel(m.days)];
        if (!mineOwner) meta.push(tr('set up by {name}', { name: this._userName(m.owner) }));
        if (which !== 'others' && others.length) meta.push(tr('also {names}', { names: others.join(', ') }));
        if (!on) meta.push(tr('paused'));
        let btns;
        if (which === 'others') btns = `<button class="btn small" data-act="rule-join" data-id="${esc(r.entity)}">${tr('Get these too')}</button>`;
        else if (mineOwner) btns = `<button class="btn small ghost" data-act="rule-edit" data-id="${esc(r.entity)}">${tr('Edit')}</button><button class="btn small ghost" data-act="rule-toggle" data-id="${esc(r.entity)}">${on ? tr('Pause') : tr('Resume')}</button>
          <button class="btn small ghost danger" data-act="rule-del" data-id="${esc(r.entity)}">${this._confirm === r.entity ? tr('Tap again') : tr('Delete')}</button>`;
        else btns = `<button class="btn small ghost" data-act="rule-leave" data-id="${esc(r.entity)}">${tr('Stop getting')}</button>`;
        return `<div class="rule ${on ? '' : 'off'}"><ha-icon icon="${RULE_ICON[m.type] || 'mdi:bell'}"></ha-icon><div class="rt">${esc(this._ruleText(m))}<div class="sub">${esc(meta.join(' · '))}</div></div>${btns}</div>`;
      }).join('');
    }

    _userName(uid) {
      for (const pid of this._persons) if (this._hass.states[pid].attributes.user_id === uid) return this._first(pid);
      return tr('another parent');
    }

    _isKidPerson(pid) {
      const e = this._hass.entities && this._hass.entities[pid];
      const labels = (e && e.labels) || [];
      return labels.includes('kid') || (!!this._kidId && labels.includes(this._kidId));
    }

    _meIsKid() {
      const uid = this._hass.user && this._hass.user.id;
      return this._persons.some((p) => this._hass.states[p].attributes.user_id === uid && this._isKidPerson(p));
    }

    // Alerts saved by older versions read the trigger's state or event directly, which breaks a manual
    // test run (#46). Rebuild the ones this login set up (so the message stays in their own language and
    // units), once per page load. The rule itself, who gets it and whether it's paused don't change.
    async _upgradeRules(rules) {
      if (this._rulesUpgraded) return;
      this._rulesUpgraded = true;
      const uid = this._hass.user && this._hass.user.id;
      const OLD = /trigger\.to_state|\{% if trigger\.event ==|trigger\.event\.data\./;
      for (const [entity, r] of Object.entries(rules)) {
        const m = r.cfg && r.cfg.variables && r.cfg.variables.fl_rule;
        if (!m || m.owner !== uid || !OLD.test(JSON.stringify(r.cfg))) continue;
        const rule = { ...m };
        delete rule.notify;
        try { await this._saveRule(entity, rule); } catch (e) { /* leave it; it still works for real arrivals */ }
      }
    }

    async _saveRule(entity, rule) {
      const r = this._rules && this._rules[entity];
      if (!r) return;
      const cfg = this._ruleAutomation(r.id, rule);
      await this._hass.callApi('POST', 'config/automation/config/' + r.id, cfg);
      r.cfg = cfg;
    }

    _ruleAutomation(id, r) {
      const people = peopleOf(r), one = people.length === 1;
      const place = this._zoneName(r.zone), clock = r.time ? fmtClock(r.time) : '';
      // With several people the message names whoever it was, worked out by Home Assistant when it fires.
      // A manual test run has no entity_id/to_state in the trigger dict, so look them up with .get()
      // and fall back to naming everyone instead of failing to render (#46).
      const fallbackWho = people.map((p) => this._first(p)).join(' or ');
      const trigWho = "{{ ((state_attr(trigger.get('entity_id'), 'friendly_name') if trigger.get('entity_id') else '') or (trigger.get('to_state').name if trigger.get('to_state') else '') or '').split(' ')[0] or " + JSON.stringify(fallbackWho) + " }}";
      const itemWho = "{{ (state_attr(repeat.item, 'friendly_name') or repeat.item).split(' ')[0] }}";
      const who = one ? this._first(people[0]) : trigWho;
      let triggers, msg, perPerson = null;
      const conditions = [];
      let mode = 'single';
      if (r.type === 'speeding') {
        // Fired by Family Locator once per speeding stretch (see "How speeding is checked" in ⋮ → Settings).
        triggers = [{ trigger: 'event', event_type: 'family_locator_driving_event', event_data: { kind: 'speeding' } }];
        // Read the event's data defensively: a manual test run (Run actions) has no event (#46).
        const EVD = "(trigger.get('event').data if trigger.get('event') else {})";
        conditions.push({ condition: 'template', value_template: '{{ ' + EVD + ".get('person') in " + JSON.stringify(people) + ' }}' });
        const sp = (k) => U.metric ? `{{ ((${EVD}.get('${k}') or 0) * 1.609344) | round(0) | int }} km/h` : `{{ ${EVD}.get('${k}') or '?' }} mph`;
        const evWho = one ? who : "{{ ((" + EVD + ".get('name') or '').split(' ')[0]) or " + JSON.stringify(fallbackWho) + ' }}';
        msg = tr('{who} is speeding: {speed} (speeding is {limit} or faster)', { who: evWho, speed: sp('peak_mph'), limit: sp('threshold_mph') });
        mode = 'queued';
      } else if (r.type === 'arrive') {
        triggers = [{ trigger: 'zone', entity_id: one ? people[0] : people, zone: r.zone, event: 'enter' }];
        msg = tr('{who} arrived at {place}', { who, place });
      } else if (r.type === 'leave') {
        triggers = [{ trigger: 'zone', entity_id: one ? people[0] : people, zone: r.zone, event: 'leave' }];
        msg = tr('{who} left {place}', { who, place });
      } else if (r.type === 'arrive_leave') {
        triggers = ['enter', 'leave'].map((event) => ({ trigger: 'zone', entity_id: one ? people[0] : people, zone: r.zone, event }));
        msg = "{% if trigger.get('event') == 'enter' %}" + tr('{who} arrived at {place}', { who, place }) + '{% else %}' + tr('{who} left {place}', { who, place }) + '{% endif %}';
      } else {
        triggers = [{ trigger: 'time', at: r.time.length === 5 ? r.time + ':00' : r.time }];
        const notLeft = r.type === 'not_left';
        if (one) {
          const inZone = { condition: 'zone', entity_id: people[0], zone: r.zone };
          conditions.push(notLeft ? inZone : { condition: 'not', conditions: [inZone] });
          msg = notLeft ? tr("{who} hasn't left {place} yet (it's {time})", { who, place, time: clock }) : tr("{who} hasn't arrived at {place} yet (it's {time})", { who, place, time: clock });
        } else {
          // Checked for each person at that time; only those it applies to are named.
          const there = `{{ repeat.item in (state_attr('${r.zone}', 'persons') or []) }}`;
          perPerson = { there: notLeft ? there : there.replace('{{ ', '{{ not (').replace(' }}', ') }}'),
            msg: notLeft ? tr("{who} hasn't left {place} yet (it's {time})", { who: itemWho, place, time: clock }) : tr("{who} hasn't arrived at {place} yet (it's {time})", { who: itemWho, place, time: clock }) };
        }
      }
      if (r.days.length < 7) conditions.push({ condition: 'time', weekday: r.days });
      const phones = [...new Set(Object.values(subsOf(r)).flat())];
      // Tapping the notification opens the dashboard the alert was made on.
      const open = r.open || (location.pathname || '/').split('?')[0] || '/';
      const send = (message) => phones.map((svc) => ({
        action: 'notify.' + svc,
        data: { title: 'Family Locator', message, data: { tag: id, clickAction: open, url: open, priority: 'high', ttl: 0, channel: 'Family Locator alerts' } },
      }));
      const actions = perPerson
        ? [{ repeat: { for_each: people, sequence: [{ condition: 'template', value_template: perPerson.there }, ...send(perPerson.msg)] } }]
        : send(msg);
      return {
        id,
        alias: 'Family Alert: ' + this._ruleText(r),
        description: 'Made on the Family Locator page. Only notifies the phones picked by the person who set it up.',
        mode,
        variables: { fl_rule: r },
        triggers,
        conditions,
        actions,
      };
    }

    _newAlert(person) {
      const phones = this._myPhones();
      const main = phones.find((p) => p.main) || phones[0];
      const zones = this._zones();
      const other = zones.find((z) => z.id !== 'zone.home') || zones[0];
      this._form = {
        kind: 'alert',
        people: [person || this._persons.find((p) => p.startsWith('person.') && this._hass.states[p].attributes.user_id !== (this._hass.user && this._hass.user.id)) || this._persons[0]].filter(Boolean),
        type: 'not_left',
        zone: other ? other.id : 'zone.home',
        time: '07:30',
        days: ['mon', 'tue', 'wed', 'thu', 'fri'],
        notify: main ? [main.svc] : [],
      };
      this._showForm();
    }

    _alertFormHtml() {
      const f = this._form, h = this._hass, phones = this._myPhones();
      const types = [['not_left', tr("Hasn't left a place by a certain time")], ['not_arrived', tr("Hasn't arrived at a place by a certain time")], ['arrive', tr('Arrives at a place')], ['leave', tr('Leaves a place')], ['arrive_leave', tr('Arrives at or leaves a place')], ['speeding', tr('Is speeding')]];
      const zones = this._zones();
      const spdg = f.type === 'speeding';
      if (f.zone && !zones.find((z) => z.id === f.zone)) zones.push({ id: f.zone, name: f.zoneLabel || tr('New place') });
      const timed = f.type === 'not_left' || f.type === 'not_arrived';
      return `<div class="form">
        <div class="fh">${f.editId ? tr('Edit alert') : tr('New alert')}</div>
        <label class="f">${tr('Who')}</label>
        <div class="days who">${this._persons.filter((p) => !(this._things || []).some((t) => t.entity_id === p)).map((p) => `<button class="day ${f.people.includes(p) ? 'on' : ''}" data-act="who" data-p="${esc(p)}">${esc(this._first(p))}</button>`).join('')}</div>
        <div class="hint">${tr('Pick one person or several. Everyone you pick shares this one alert.')}</div>
        <label class="f">${tr('Alert me when they…')}</label>
        <select class="in" name="type">${types.map(([v, l]) => `<option value="${v}" ${f.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        ${spdg ? `<div class="hint">${tr('You get this when they drive at {speed} or faster for 10 seconds or more, once per stretch of speeding. That speed is set for the whole family in ⋮ → Settings.', { speed: this._speedingText() })}</div>` : ''}
        <label class="f" ${spdg ? 'style="display:none"' : ''}>${tr('Place')}</label>
        <div class="row" ${spdg ? 'style="display:none"' : ''}><select class="in" name="zone">${zones.map((z) => `<option value="${esc(z.id)}" ${f.zone === z.id ? 'selected' : ''}>${esc(z.name)}</option>`).join('')}</select><button class="btn small ghost" data-act="new-place">${tr('+ New place')}</button></div>
        ${timed ? `<label class="f">${tr('By this time')}</label><input class="in" type="time" name="time" value="${esc(f.time)}">` : ''}
        <label class="f">${tr('On these days')}</label>
        <div class="days">${DAYS.map((d) => `<button class="day ${f.days.includes(d) ? 'on' : ''}" data-act="day" data-day="${d}">${DAY_NAME[d]}</button>`).join('')}</div>
        ${timed ? `<div class="hint">${tr("It only alerts if they're actually at that place at that time, so weeks they're somewhere else are skipped on their own.")}</div>` : ''}
        <label class="f">${tr('Send to')}</label>
        ${phones.length ? phones.map((p) => `<label class="chk"><input type="checkbox" name="notify" value="${esc(p.svc)}" ${f.notify.includes(p.svc) ? 'checked' : ''}>${esc(p.name)}</label>`).join('') : `<div class="msg">${tr("Your account has no phone with the Home Assistant app signed in, so there's nowhere to send this alert.")}</div>`}
        <div class="hint">${tr('Only the phones you pick here get this alert. Nobody else is notified.')}</div>
        ${f.err ? `<div class="msg">${esc(f.err)}</div>` : ''}
        <div class="row"><button class="btn ghost" data-act="cancel">${tr('Cancel')}</button><button class="btn" data-act="save-alert">${f.saving ? tr('Saving…') : f.editId ? tr('Save changes') : tr('Save alert')}</button></div>
      </div>`;
    }

    _placeFormHtml() {
      const f = this._form;
      const sizes = U.metric
        ? [[50, tr('Small (about 50 m) – a house')], [100, tr('Medium (about 100 m) – a house and garden')], [200, tr('Large (about 200 m) – a school or shop')], [400, tr('Extra large (about 400 m) – a campus')]]
        : [[50, tr('Small (about 150 ft) – a house')], [100, tr('Medium (about 330 ft) – a house and yard')], [200, tr('Large (about 650 ft) – a school or store')], [400, tr('Extra large (about ¼ mile) – a campus')]];
      const home = f.edit === 'zone.home';
      if (f.radius && !sizes.some(([v]) => +v === +f.radius)) sizes.push([+f.radius, U.metric ? tr('Current ({n} m)', { n: Math.round(f.radius) }) : tr('Current ({n} ft)', { n: Math.round(f.radius * 3.28084) })]);
      if (home) {
        return `<div class="form">
        <div class="fh">${tr('Edit Home')}</div>
        <div class="hint">${tr("Home's spot and size are set in Home Assistant under Settings → System → General. Here you can set the address shown while someone is home.")}</div>
        <label class="f">${tr('Address to show')}</label>
        <input class="in" name="addr" placeholder="${esc(tr('e.g. 123 Main St, Springfield'))}" value="${esc(f.addr || '')}">
        <div class="hint">${tr('Leave it empty to use the address looked up from the map.')}</div>
        ${f.err ? `<div class="msg">${esc(f.err)}</div>` : ''}
        <div class="row"><button class="btn ghost" data-act="cancel">${tr('Cancel')}</button><button class="btn" data-act="save-place">${f.saving ? tr('Saving…') : tr('Save changes')}</button></div>
      </div>`;
      }
      return `<div class="form">
        <div class="fh">${f.edit ? tr('Edit place') : tr('New place')}</div>
        <label class="f">${tr('Name')}</label>
        <input class="in" name="name" placeholder="${esc(tr("e.g. Dad's house, Lincoln Elementary"))}" value="${esc(f.name)}">
        <label class="f">${f.edit ? tr('Move it (optional)') : tr('Find the address')}</label>
        <div class="row"><input class="in" name="q" placeholder="${esc(tr('Street address or place name'))}" value="${esc(f.q)}"><button class="btn small" data-act="search">${tr('Search')}</button></div>
        ${f.searching ? `<div class="sub">${tr('Searching…')}</div>` : ''}
        ${(f.results || []).map((r, i) => `<button class="geo" data-act="geo-pick" data-i="${i}">${esc(r.display_name)}</button>`).join('')}
        <button class="btn ghost" data-act="use-center"><ha-icon icon="mdi:crosshairs"></ha-icon>${tr('Or use the spot in the middle of the map')}</button>
        ${f.lat != null ? `<div class="sub">${tr("Spot set. It's shown with the red pin and circle on the map.")}</div>` : ''}
        <label class="f">${tr('Size')}</label>
        <select class="in" name="radius">${sizes.map(([v, l]) => `<option value="${v}" ${+f.radius === +v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <label class="f">${tr('Address to show (optional)')}</label>
        <input class="in" name="addr" placeholder="${esc(tr('e.g. 123 Main St, Springfield'))}" value="${esc(f.addr || '')}">
        <div class="hint">${tr('Shown instead of the looked-up address while someone is here. Handy when the map gets the house number wrong.')}</div>
        ${f.err ? `<div class="msg">${esc(f.err)}</div>` : ''}
        <div class="row"><button class="btn ghost" data-act="cancel">${tr('Cancel')}</button><button class="btn" data-act="save-place">${f.saving ? tr('Saving…') : f.edit ? tr('Save changes') : tr('Save place')}</button></div>
      </div>`;
    }

    _showForm() {
      const side = this._root.querySelector('.side');
      if (!this._form) { this._drawPreview(); this._sig = ''; this._update(); return; }
      const k = this._form.kind;
      side.innerHTML = k === 'thing' ? this._thingFormHtml() : k === 'alert' ? this._alertFormHtml() : k === 'fladd' ? this._flAddFormHtml() : k === 'fllink' ? this._flLinkHtml()
        : k === 'access' ? this._accessFormHtml() : k === 'acclist' ? this._accListHtml() : k === 'source' ? this._sourceFormHtml() : k === 'srcwarn' ? this._srcWarnHtml() : k === 'fmlink' ? this._fmLinkHtml() : this._placeFormHtml();
      this._placeHours();
      this._drawPreview();
    }

    _drawPreview() {
      const ch = this._root.querySelector('.crosshair');
      const f = this._form;
      if (ch) ch.classList.toggle('show', !!(f && f.kind === 'place'));
      if (!this._mapReady) return;
      this._mapObj.getSource('zones').setData(this._zonesGeo());
      if (this._pins.p) { this._pins.p.remove(); this._pins.p = null; }
      if (f && f.kind === 'place' && f.lat != null) {
        const el = document.createElement('div');
        el.className = 'pin b';
        this._pins.p = new this._ml.Marker({ element: el }).setLngLat([f.lon, f.lat]).addTo(this._mapObj);
      }
    }

    _formInput(e) {
      const t = e.target, f = this._form;
      if (t.dataset && t.dataset.pref) {
        if (e.type === 'input' && t.type !== 'color') return;
        const k = t.dataset.pref;
        PREF[k] = t.type === 'checkbox' ? t.checked : t.value;
        this._savePrefs();
        if (k === 'lang') { const h = this._raw; loadLang(PREF.lang !== 'auto' ? PREF.lang : this._config.language && this._config.language !== 'auto' ? this._config.language : (h.locale && h.locale.language) || h.language, () => this._langReady()); }
        if (k === 'map' && PREF.map !== 'auto') this._setMode(PREF.map);
        if (k === 'units' || k === 'clock') { this.hass = this._raw; }
        Object.values(this._hist).forEach((r) => { r.drawn = null; });
        this._sig = '';
        this._update();
        this._draw(false);
        return;
      }
      if (t.name === 'speedmph') { this._speedDraft = t.value; return; }
      if (!f || !t.name) return;
      if (t.name === 'notify') {
        f.notify = t.checked ? [...new Set([...f.notify, t.value])] : f.notify.filter((x) => x !== t.value);
        return;
      }
      if (t.name === 'seeid') {
        f.see = t.checked ? [...new Set([...f.see, t.value])] : f.see.filter((x) => x !== t.value);
        return;
      }
      if (t.type === 'checkbox') { f[t.name] = t.checked; return; }
      f[t.name] = t.value;
      if (e.type === 'change' && (t.name === 'type' || t.name === 'zone' || t.name === 'person' || t.name === 'seemode' || t.name === 'src')) this._showForm();
      if (t.name === 'radius') this._drawPreview();
    }

    async _placeSearch() {
      const f = this._form;
      if (!f || !f.q || !f.q.trim()) return;
      f.searching = true;
      f.results = [];
      f.err = null;
      this._showForm();
      try {
        const r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5' + (/^[a-z]{2}$/i.test(this._hass.config.country || '') ? '&countrycodes=' + this._hass.config.country.toLowerCase() : '') + '&q=' + encodeURIComponent(f.q.trim()));
        f.results = r.ok ? await r.json() : [];
        if (!f.results.length) f.err = tr('No matches. Try adding the city, or move the map to the spot and use the middle of the map.');
      } catch (e) {
        f.err = tr("Address search isn't available right now. Move the map to the spot and use the middle of the map instead.");
      }
      f.searching = false;
      if (this._form === f) this._showForm();
    }

    async _act(act, el) {
      const h = this._hass, f = this._form;
      if (act.startsWith('ci-')) return this._ciAct(act, el);
      if (act === 'range-show' || act === 'range-clear') {
        if (act === 'range-clear') this._range = null;
        else {
          const side = this._root.querySelector('.side');
          const fv = side.querySelector('[name=rgfrom]').value, tv = side.querySelector('[name=rgto]').value;
          const from = new Date(fv).getTime(), to = new Date(tv).getTime();
          if (!(from < to)) { this._flash = tr('Pick a start time before the end time.'); this._sig = ''; return this._update(); }
          this._range = { pid: this._person, from, to: Math.min(to, Date.now()) };
        }
        this._trip = null; this._follow = false; this._followTrail = false;
        this._refresh(true);
        return;
      }
      if (act === 'upd-open' || act === 'upd-news') {
        const u = this._update_info();
        if (act === 'upd-news' && u.url) { window.open(u.url, '_blank', 'noopener'); return; }
        if (u.entity) this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: u.entity }, bubbles: true, composed: true }));
        return;
      }
      if (act === 'upd-later') {
        try { localStorage.setItem('fl.update.later', this._update_info().latest || ''); } catch (e) { /* private mode */ }
        this._sig = ''; return this._update();
      }
      if (act === 'speed-save') {
        const inp = this._root.querySelector('.side [name=speedmph]');
        const raw = inp ? +inp.value : NaN;
        const mph = Math.round(U.metric ? raw / KM : raw);
        if (!(mph >= 30 && mph <= 120)) { this._speedMsg = tr('Pick a speed between {lo} and {hi}.', { lo: spd(30) + ' ' + spdU(), hi: spd(120) + ' ' + spdU() }); this._sig = ''; return this._update(); }
        try {
          const r = await h.callWS({ type: 'family_locator/settings/set', speeding_mph: mph });
          this._settings = { ...(this._settings || {}), speeding_mph: r.speeding_mph };
          this._speedDraft = null;
          this._speedMsg = tr('Saved. Speeding now starts at {speed} for the whole family.', { speed: this._speedingText() });
        } catch (e) { this._speedMsg = tr("Couldn't save: {err}", { err: ((e && e.message) || e) }); }
        this._sig = ''; return this._update();
      }
      if (act === 'holiday-off') { PREF.holiday = false; this._savePrefs(); this._sig = ''; this._update(); this._drawLive(true); return; }
      if (act === 'pref-reset') { const seen = PREF.holidayIntro; Object.assign(PREF, PREF_DEFAULT); PREF.holidayIntro = seen; this._savePrefs(); this.hass = this._raw; this._sig = ''; this._update(); this._draw(false); return; }
      if (act === 'help-goto') {
        const to = el.dataset.to;
        this._panel = 'people'; this._person = null;
        if (to === 'phones') this._phonesOpen = true;
        if (el.dataset.id) this._phoneOpen = el.dataset.id;
        this._sig = ''; this._update();
        setTimeout(() => { const t = this._root.querySelector(to === 'phones' ? '[data-act="fl-toggle"]' : '.sech'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 80);
        return;
      }
      if (act === 'new-alert') return this._newAlert(el.dataset.for);
      if (act === 'rule-edit') {
        const r = this._rules && this._rules[el.dataset.id];
        const m = r && r.cfg.variables && r.cfg.variables.fl_rule;
        if (!m) return;
        const subs = subsOf(m);
        this._form = { kind: 'alert', editId: r.id, owner: m.owner, open: m.open, subs, people: peopleOf(m).slice(), type: m.type, zone: m.zone || 'zone.home',
          time: m.time || '07:30', days: (m.days || []).slice(), notify: (subs[h.user.id] || []).slice() };
        return this._showForm();
      }
      if (act === 'acc-open') return this._openAccess(el.dataset.uid, el.dataset.pid, f && f.kind === 'acclist' ? f : null);
      if (act === 'acc-others') return this._openAccList();
      if (act === 'hide-person' || act === 'unhide-person') {
        const pid = el.dataset.id, hide = act === 'hide-person';
        if (hide && this._confirm !== 'hide:' + pid) {
          this._confirm = 'hide:' + pid;
          clearTimeout(this._confirmT);
          this._confirmT = setTimeout(() => { this._confirm = null; this._sig = ''; this._update(); }, 4000);
          this._sig = '';
          return this._update();
        }
        this._confirm = null;
        try {
          const r = await h.callWS({ type: 'family_locator/hidden/set', entity_id: pid, hidden: hide });
          this._hidden = r.hidden || [];
          this._flash = hide ? tr('{name} is hidden from the map for everyone. Admins can show them again at the bottom of the People list.', { name: this._first(pid) }) : tr('{name} is back on the map.', { name: this._first(pid) });
        } catch (e) { this._flash = tr("Couldn't change that: {err}", { err: ((e && e.message) || e) }); }
        if (hide) { this._panel = 'people'; this._person = null; this._trip = null; this._follow = false; this._followTrail = false; }
        this._refresh(true);
        return;
      }
      if (act === 'acc-save' && f && !f.saving) {
        f.saving = true;
        f.err = null;
        this._showForm();
        try {
          await h.callWS({ type: 'family_locator/access/set', user_id: f.uid, see: f.seemode === 'all' ? 'all' : f.see, history: f.history, live: !!f.live });
          if (f.back) return this._openAccList();
          this._form = null;
          this._flash = tr("Saved. {name}'s login now: {summary}.", { name: f.pid ? this._first(f.pid) : f.name, summary: this._permSummary({ see: f.seemode === 'all' ? 'all' : f.see, history: f.history, live: !!f.live }).toLocaleLowerCase(LOC()) });
          this._panel = 'people';
          this._person = null;
          this._follow = false;
          this._followTrail = false;
          this._trip = null;
          return this._showForm();
        } catch (e) {
          f.saving = false;
          f.err = tr("Couldn't save: {err}", { err: ((e && e.message) || e) });
          return this._showForm();
        }
      }
      if (act === 'noop') return;
      if (act === 'fm-link') {
        const m = (this._fl || []).find((x) => x.id === el.dataset.id);
        if (!m) return;
        try {
          const r = await h.callWS({ type: 'family_locator/findmy_link', member: m.id, mode: el.dataset.mode || 'backup' });
          this._flAt = 0;
          this._form = { kind: 'fmlink', name: m.name, url: r.url, expires: r.expires };
        } catch (e) { this._flash = tr("Couldn't create the link: {err}", { err: ((e && e.message) || e) }); }
        return this._showForm();
      }
      if (act === 'fm-stop') {
        const m = (this._fl || []).find((x) => x.id === el.dataset.id);
        if (!m) return;
        const key = 'fms:' + m.id;
        if (this._confirm !== key) {
          this._confirm = key;
          clearTimeout(this._confirmT);
          this._confirmT = setTimeout(() => { this._confirm = null; this._sig = ''; this._update(); }, 4000);
          this._sig = '';
          return this._update();
        }
        this._confirm = null;
        try {
          await h.callWS({ type: 'family_locator/findmy_stop', member: m.id });
          this._flash = tr('Find My stopped for {name}. Their Apple sign-in was deleted.', { name: m.name.split(' ')[0] });
        } catch (e) { this._flash = tr("That didn't work: {err}", { err: ((e && e.message) || e) }); }
        this._flAt = 0;
        this._sig = '';
        return this._update();
      }
      if (act === 'src-open') {
        const m = (this._fl || []).find((x) => x.id === el.dataset.id);
        if (!m) return;
        this._form = { kind: 'source', mid: m.id, name: m.name, list: null };
        this._showForm();
        try {
          const r = await h.callWS({ type: 'family_locator/sources', member: m.id });
          if (this._form && this._form.kind === 'source') { this._form.list = r.sources; this._form.current = r.current; }
        } catch (e) { if (this._form) this._form.err = tr("Couldn't list the trackers: {err}", { err: ((e && e.message) || e) }); }
        return this._showForm();
      }
      if (act === 'src-pick' && f && f.kind === 'source') {
        const c = (f.list || []).find((x) => x.id === el.dataset.id);
        if (!c) return;
        if (c.kind !== 'owntracks') {
          this._form = { kind: 'srcwarn', mode: 'set', mid: f.mid, name: f.name, src: c.id, kind2: c.kind, ready: !!c.ready, back: f };
          return this._showForm();
        }
        try {
          await h.callWS({ type: 'family_locator/set_source', member: f.mid, source: 'owntracks' });
          this._flash = c.ready ? tr('{name} is back on OwnTracks.', { name: f.name.split(' ')[0] }) : tr('{name} is set to OwnTracks. Tap their phone and choose Send link so they can connect it.', { name: f.name.split(' ')[0] });
          this._form = null;
        } catch (e) { f.err = tr("Couldn't switch: {err}", { err: ((e && e.message) || e) }); }
        this._flAt = 0;
        return this._showForm();
      }
      if (act === 'src-confirm' && f && f.kind === 'srcwarn' && !f.saving) {
        f.saving = true;
        f.err = null;
        this._showForm();
        try {
          if (f.mode === 'add' && f.src === 'findmy') {
            const r = await h.callWS({ type: 'family_locator/add', name: f.name, kid: f.kid2, person: f.person, source: 'findmy' });
            if (f.person) await this._flLinkPerson(f.person, this._flTrkOf(r.member.id), true);
            this._flAt = 0;
            this._form = { kind: 'fmlink', name: r.member.name, url: r.invite.url, expires: r.invite.expires };
            return this._showForm();
          } else if (f.mode === 'set' && f.src === 'findmy' && !f.ready) {
            // Find My isn't set up for them yet: they sign in on a link, and it switches once they're done.
            const r = await h.callWS({ type: 'family_locator/findmy_link', member: f.mid, mode: 'only' });
            this._flAt = 0;
            this._form = { kind: 'fmlink', name: f.name, url: r.url, expires: r.expires };
            return this._showForm();
          } else if (f.mode === 'add') {
            const r = await h.callWS({ type: 'family_locator/add', name: f.name, kid: f.kid2, person: f.person, source: f.src });
            await this._flLinkPerson(f.person, this._flTrkOf(r.member.id), true);
            this._flash = tr('{name} is on the map, located by {source}.', { name: f.name.split(' ')[0], source: SRC[f.kind2] || SRC.other });
          } else {
            await h.callWS({ type: 'family_locator/set_source', member: f.mid, source: f.src });
            this._flash = tr('{name} is now located by {source}.', { name: f.name.split(' ')[0], source: SRC[f.kind2] || SRC.other });
          }
          this._form = null;
        } catch (e) { f.saving = false; f.err = tr("That didn't work: {err}", { err: ((e && e.message) || e) }); }
        this._flAt = 0;
        return this._showForm();
      }
      if (act === 'fl-toggle') { this._phonesOpen = !this._phonesOpen; this._sig = ''; return this._update(); }
      if (act === 'fl-row') { this._phoneOpen = this._phoneOpen === el.dataset.id ? null : el.dataset.id; this._sig = ''; return this._update(); }
      if (act === 'drv-open') return this._openDriving(el.dataset.id, el.dataset.back || null);
      if (act === 'drv-back') { this._goBack(); return; }
      if (act === 'drv-trip' && this._drv) return this._showDrive(+el.dataset.t0);
      if (act === 'drv-week' && this._drv) {
        const n = (this._drv.r ? this._drv.r.weeks.length : 4);
        this._drv.w = Math.max(0, Math.min(n - 1, this._drv.w + +el.dataset.d));
        if (this._drvSel) { this._drvSel = null; this._draw(true); }
        this._sig = ''; return this._update();
      }
      if (act === 'drv-metric' && this._drv) { this._drv.k = el.dataset.k; this._sig = ''; return this._update(); }
      if (act === 'fl-add') { this._form = { kind: 'fladd', name: '', person: '', kid: false }; return this._showForm(); }
      if (act === 'fl-save' && f && !f.saving) {
        if (!String(f.name || '').trim()) { f.err = tr('Type their name.'); return this._showForm(); }
        if (f.src && f.src !== 'owntracks' && (f.person || f.src === 'findmy')) {
          this._form = { kind: 'srcwarn', mode: 'add', name: f.name.trim(), kid2: !!f.kid, person: f.person || null, src: f.src,
            kind2: f.src === 'findmy' ? 'findmy' : this._trackerKind(f.src), back: f };
          return this._showForm();
        }
        f.saving = true;
        f.err = null;
        this._showForm();
        try {
          const r = await h.callWS({ type: 'family_locator/add', name: f.name.trim(), kid: !!f.kid, person: f.person || null, findmy_backup: !!f.fmbackup });
          if (f.person) await this._flLinkPerson(f.person, this._flTrkOf(r.member.id), true);
          this._flAt = 0;
          this._form = { kind: 'fllink', name: r.member.name, url: r.invite.url, expires: r.invite.expires };
        } catch (e) { f.saving = false; f.err = tr("Couldn't create the link: {err}", { err: ((e && e.message) || e) }); }
        return this._showForm();
      }
      if (act === 'fl-link' || act === 'fl-del') {
        const m = (this._fl || []).find((x) => x.id === el.dataset.id);
        if (!m) return;
        const key = (act === 'fl-del' ? 'fl:' : 'fll:') + m.id;
        if ((act === 'fl-del' || m.connected) && this._confirm !== key) {
          this._confirm = key;
          clearTimeout(this._confirmT);
          this._confirmT = setTimeout(() => { this._confirm = null; this._sig = ''; this._update(); }, 4000);
          this._sig = '';
          return this._update();
        }
        this._confirm = null;
        try {
          if (act === 'fl-del') {
            if (m.person) await this._flLinkPerson(m.person, this._flTrkOf(m.id), false);
            await h.callWS({ type: 'family_locator/remove', member: m.id });
          } else {
            const r = await h.callWS({ type: 'family_locator/invite', member: m.id });
            this._form = { kind: 'fllink', name: m.name, url: r.url, expires: r.expires };
            this._flAt = 0;
            return this._showForm();
          }
        } catch (e) { this._flash = tr("That didn't work: {err}", { err: ((e && e.message) || e) }); }
        this._flAt = 0;
        this._sig = '';
        return this._update();
      }
      if (act === 'fl-copy' && f) {
        f.copied = await copyText(f.url);
        f.copyFailed = !f.copied;
        return this._showForm();
      }
      if (act === 'fl-share' && f) {
        try { await navigator.share({ title: tr('Join Family Locator'), text: tr('Hi {name}! Tap this link on your phone to join our Family Locator:', { name: f.name.split(' ')[0] }), url: f.url }); } catch (e) { /* cancelled */ }
        return;
      }
      if (act === 'place-edit') {
        const z = el.dataset.id, a = (h.states[z] || {}).attributes || {};
        this._form = { kind: 'place', edit: z, name: z === 'zone.home' ? tr('Home') : (a.friendly_name || ''), q: '', results: [], lat: a.latitude, lon: a.longitude,
          radius: +a.radius || 100, addr: this._placeAddress(z) || '', orig: { name: a.friendly_name, lat: a.latitude, lon: a.longitude, radius: +a.radius || 100 } };
        return this._showForm();
      }
      if (act === 'new-place') {
        const back = f && f.kind === 'alert' ? f : null;
        this._form = { kind: 'place', name: '', q: '', results: [], lat: null, lon: null, radius: 100, back };
        return this._showForm();
      }
      if (act === 'cancel') { this._form = f && f.back ? f.back : null; return this._showForm(); }
      if (act === 'thing-add') { this._form = { kind: 'thing', kindIcon: 'tag' }; return this._showForm(); }
      if (act === 'thing-save' && f) {
        const side = this._root.querySelector('.side');
        const ent = (side.querySelector('[name=th_ent]') || {}).value, name = String((side.querySelector('[name=th_name]') || {}).value || '').trim();
        const kind = (side.querySelector('[name=th_kind]') || {}).value || 'tag';
        f.ent = ent; f.name = name; f.kind = kind;
        f.err = !ent ? tr('Pick a tracker.') : !name ? tr('Give it a name.') : null;
        if (f.err) return this._showForm();
        try {
          const r = await h.callWS({ type: 'family_locator/things/set', things: [...(this._things || []), { entity_id: ent, name, kind }] });
          this._things = r.things;
          this._form = null;
          this._flash = tr('{name} is on the map.', { name });
          this.hass = this._raw;
          this._showForm();
        } catch (e) { f.err = tr("Couldn't save: {err}", { err: (e && e.message) || e }); this._showForm(); }
        return;
      }
      if (act === 'thing-del') {
        const id = el.dataset.id, key = 'th:' + id;
        if (this._confirm !== key) { this._confirm = key; this._sig = ''; this._update(); setTimeout(() => { if (this._confirm === key) { this._confirm = null; this._sig = ''; this._update(); } }, 4000); return; }
        this._confirm = null;
        try {
          const r = await h.callWS({ type: 'family_locator/things/set', things: (this._things || []).filter((t) => t.entity_id !== id) });
          this._things = r.things;
          this.hass = this._raw;
        } catch (e) { this._flash = tr("That didn't work: {err}", { err: (e && e.message) || e }); }
        this._sig = ''; this._update();
        return;
      }
      if (act === 'who' && f) {
        const p = el.dataset.p;
        f.people = f.people.includes(p) ? f.people.filter((x) => x !== p) : [...f.people, p];
        return this._showForm();
      }
      if (act === 'day' && f) {
        const d = el.dataset.day;
        f.days = f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d];
        return this._showForm();
      }
      if (act === 'search') return this._placeSearch();
      if (act === 'geo-pick' && f) {
        const r = (f.results || [])[+el.dataset.i];
        if (!r) return;
        f.lat = +r.lat;
        f.lon = +r.lon;
        if (!f.name && r.name) f.name = r.name;
        f.results = [];
        f.err = null;
        if (this._mapReady) this._mapObj.flyTo({ center: [f.lon, f.lat], zoom: 17 });
        return this._showForm();
      }
      if (act === 'use-center' && f && this._mapReady) {
        const c = this._mapObj.getCenter();
        f.lat = c.lat;
        f.lon = c.lng;
        f.err = null;
        return this._showForm();
      }
      if (act === 'save-alert' && f && !f.saving) {
        const timed = f.type === 'not_left' || f.type === 'not_arrived';
        f.err = !f.people.length ? tr('Pick at least one person.') : !f.notify.length ? tr('Pick at least one phone to send the alert to.') : !f.days.length ? tr('Pick at least one day.') : timed && !f.time ? tr('Pick a time.') : null;
        if (f.err) return this._showForm();
        f.saving = true;
        this._showForm();
        // Editing keeps the alert's id (so pausing and other parents' "Get these too" carry on), its owner,
        // and everyone else who gets it (#71).
        const id = f.editId || 'fl_' + Date.now();
        const ppl = this._persons.filter((p) => f.people.includes(p)).concat(f.people.filter((p) => !this._persons.includes(p)));
        const subs = f.editId ? { ...(f.subs || {}), [h.user.id]: f.notify } : { [h.user.id]: f.notify };
        const rule = { owner: f.editId ? f.owner : h.user.id, person: ppl[0], people: ppl, open: f.editId && f.open ? f.open : (location.pathname || '/').split('?')[0], type: f.type, zone: f.type === 'speeding' ? null : f.zone, time: timed ? f.time : null, days: DAYS.filter((d) => f.days.includes(d)), subs };
        try {
          await h.callApi('POST', 'config/automation/config/' + id, this._ruleAutomation(id, rule));
          this._form = null;
          this._rulesSig = '';
          this._showForm();
        } catch (e) {
          f.saving = false;
          f.err = tr("Couldn't save the alert: {err}", { err: ((e && e.body && e.body.message) || (e && e.message) || e) });
          this._showForm();
        }
        return;
      }
      if (act === 'save-place' && f && !f.saving) {
        f.err = f.edit === 'zone.home' ? null : !String(f.name || '').trim() ? tr('Give the place a name.') : f.lat == null ? tr('Search for the address, or move the map and use the middle of the map.') : null;
        if (f.err) return this._showForm();
        f.saving = true;
        this._showForm();
        try {
          const addr = String(f.addr || '').trim();
          if (f.edit) {
            const o = f.orig, moved = f.edit !== 'zone.home' && (f.name.trim() !== o.name || f.lat !== o.lat || f.lon !== o.lon || +f.radius !== +o.radius);
            if (moved) {
              const list = await h.callWS({ type: 'zone/list' });
              const item = list.find((z) => 'zone.' + z.id === f.edit) || list.find((z) => z.name === o.name);
              if (!item) throw new Error(tr("this place was set up in Home Assistant's files, so only its address can be changed here"));
              await h.callWS({ type: 'zone/update', zone_id: item.id, name: f.name.trim(), latitude: f.lat, longitude: f.lon, radius: +f.radius, icon: item.icon || 'mdi:map-marker', passive: !!item.passive });
            }
            if (addr !== (this._placeAddress(f.edit) || '')) this._places = (await h.callWS({ type: 'family_locator/places/set', zone: f.edit, address: addr })).places;
            this._form = null;
            this._flash = tr('{name} is saved.', { name: f.edit === 'zone.home' ? tr('Home') : f.name.trim() });
            this._showForm();
            return;
          }
          const z = await h.callWS({ type: 'zone/create', name: f.name.trim(), latitude: f.lat, longitude: f.lon, radius: +f.radius, icon: 'mdi:map-marker', passive: false });
          if (addr) this._places = (await h.callWS({ type: 'family_locator/places/set', zone: 'zone.' + z.id, address: addr })).places;
          const back = f.back;
          if (back) { back.zone = 'zone.' + z.id; back.zoneLabel = f.name.trim(); }
          this._form = back || null;
          this._showForm();
        } catch (e) {
          f.saving = false;
          f.err = tr("Couldn't save the place: {err}", { err: ((e && e.message) || e) });
          this._showForm();
        }
        return;
      }
      if (act === 'rule-join' || act === 'rule-leave') {
        const r = this._rules && this._rules[el.dataset.id];
        if (!r) return;
        const m = r.cfg.variables.fl_rule;
        const subs = { ...subsOf(m) };
        if (act === 'rule-join') {
          const phones = this._myPhones();
          const main = phones.filter((p) => p.main);
          const pick = (main.length ? main : phones).map((p) => p.svc);
          if (!pick.length) { this._flash = tr("Your account has no phone with the Home Assistant app signed in, so there's nowhere to send alerts."); this._sig = ''; return this._update(); }
          subs[h.user.id] = pick;
        } else {
          delete subs[h.user.id];
        }
        const rule = { ...m, subs };
        delete rule.notify;
        try { await this._saveRule(el.dataset.id, rule); } catch (e) { this._flash = tr("Couldn't update that alert: {err}", { err: ((e && e.message) || e) }); }
        this._sig = '';
        return this._update();
      }
      if (act === 'kid-toggle') {
        const pid = el.dataset.id;
        const makeKid = !this._isKidPerson(pid);
        try {
          let kidId = this._kidId || 'kid';
          const labels = await h.callWS({ type: 'config/label_registry/list' });
          const found = labels.find((l) => l.label_id === 'kid' || String(l.name).toLowerCase() === 'kid');
          if (found) kidId = found.label_id;
          else if (makeKid) kidId = (await h.callWS({ type: 'config/label_registry/create', name: 'Kid', icon: 'mdi:human-child', color: 'amber' })).label_id;
          this._kidId = kidId;
          const ent = h.entities && h.entities[pid];
          const cur = (ent && ent.labels) || [];
          const next = makeKid ? [...new Set([...cur, kidId])] : cur.filter((x) => x !== kidId && x !== 'kid');
          await h.callWS({ type: 'config/entity_registry/update', entity_id: pid, labels: next });
          const uidK = h.states[pid].attributes.user_id;
          if (makeKid && uidK && uidK !== h.user.id) {
            const users = await h.callWS({ type: 'config/auth/list' });
            const u = users.find((x) => x.id === uidK);
            if (u && (u.group_ids || []).includes('system-admin')) await h.callWS({ type: 'config/auth/update', user_id: uidK, group_ids: ['system-users'] });
          }
          this._flash = makeKid ? tr("{name} is now marked as a kid. Their login can't change settings or alerts.", { name: this._first(pid) }) : tr('{name} is no longer marked as a kid. To let them manage alerts too, turn on Administrator for their login in Settings → People.', { name: this._first(pid) });
        } catch (e) {
          this._flash = tr("Couldn't change that: {err}", { err: ((e && e.message) || e) });
        }
        this._sig = '';
        return this._update();
      }
      if (act === 'rule-toggle') {
        const on = h.states[el.dataset.id] && h.states[el.dataset.id].state === 'on';
        return h.callService('automation', on ? 'turn_off' : 'turn_on', { entity_id: el.dataset.id });
      }
      if (act === 'rule-del' || act === 'place-del') {
        const id = el.dataset.id;
        if (this._confirm !== id) {
          this._confirm = id;
          clearTimeout(this._confirmT);
          this._confirmT = setTimeout(() => { this._confirm = null; this._sig = ''; this._update(); }, 4000);
          this._sig = '';
          return this._update();
        }
        this._confirm = null;
        try {
          if (act === 'rule-del') {
            const r = this._rules && this._rules[id];
            if (r) await h.callApi('DELETE', 'config/automation/config/' + r.id);
            if (this._rules) delete this._rules[id];
          } else {
            const list = await h.callWS({ type: 'zone/list' });
            const name = this._zoneName(id);
            const item = list.find((z) => 'zone.' + z.id === id) || list.find((z) => z.name === name);
            if (item) await h.callWS({ type: 'zone/delete', zone_id: item.id });
          }
        } catch (e) { /* leave it; the list refreshes from Home Assistant */ }
        this._sig = '';
        return this._update();
      }
    }

    _placeHours() {
      const r = this._root;
      if (!r) return;
      const hours = this._hoursEl ??= r.querySelector('.hours');
      const heading = this._config.hide_header === true && r.querySelector('.people-heading');
      if (heading) heading.append(hours);
      else if (hours.parentElement !== r.querySelector('header')) r.querySelector('.more').before(hours);
    }

    _renderSide() {
      const side = this._root.querySelector('.side');
      // Keep open sections open when the panel refreshes (it does on every location update).
      const openD = new Set([...side.querySelectorAll('details[open] > summary')].map((x) => x.textContent));
      this._renderSideInner(side);
      this._placeHours();
      if (openD.size) side.querySelectorAll('details > summary').forEach((x) => { if (openD.has(x.textContent)) x.parentElement.open = true; });
    }

    _renderSideInner(side) {
      if (this._panel === 'settings') side.innerHTML = this._settingsHtml();
      else if (this._panel === 'help') side.innerHTML = this._helpHtml();
      else if (this._panel === 'news') side.innerHTML = this._newsHtml();
      else if (this._panel === 'driving' && this._drv) side.innerHTML = this._drivingHtml();
      else if (this._panel === 'trips' && this._person) side.innerHTML = this._tripsHtml();
      else {
        const admin = this._isAdmin();
        if (this._flash && !this._flashT) this._flashT = setTimeout(() => { this._flash = null; this._flashT = null; this._sig = ''; this._update(); }, 10000);
        const greet = this._holidayOn() ? `<div class="xmasline">🎄 <span>${tr('Happy Holidays from Family Locator!')}</span><button class="lnk" data-act="holiday-off">${tr('Turn off')}</button></div>` : '';
        side.innerHTML = this._updateBanner() + greet + this._ciButtonHtml() + `<div class="sec people-heading">${tr('People')}</div>${this._peopleHtml()}${admin ? this._hiddenHtml() : ''}`
          + (this._flash ? `<div class="msg">${esc(this._flash)}</div>` : '')
          + (admin ? `<div class="sech"><div class="sec">${tr('My alerts')}</div><button class="btn small ghost" data-act="new-alert">${tr('+ New alert')}</button></div>${this._rulesHtml('mine')}` : '')
          + (admin && this._rulesHtml('others') ? `<div class="sec">${tr("Other parents' alerts")}</div>${this._rulesHtml('others')}<div class="hint">${tr('Tap “Get these too” to also get an alert on your phone. You can stop any time.')}</div>` : '')
          + `<div class="sech"><div class="sec">${tr('Saved places')}</div>${admin ? `<button class="btn small ghost" data-act="new-place">${tr('+ Add place')}</button>` : ''}</div>${this._placesHtml()}`
          + (admin && this._flOk ? this._phonesHtml() : '');
      }
    }

    _peopleHtml() {
      const h = this._hass, home = h.states['zone.home'];
      if (!this._persons.length) return `<div class="empty">${tr('No people yet. Add them in Settings → People.')}</div>`;
      return this._persons.map((id) => {
        const s = h.states[id], a = s.attributes;
        const name = a.friendly_name || id;
        const { status, cls, fls, has, trk, tState } = this._statusOf(id);
        const ts = tState || s;
        const ageMin = (Date.now() - new Date(seenAt(ts)).getTime()) / 60000;
        const chips = [];
        const ms = tState ? speedMs(h, trk) : null;
        if (has && ms != null && ageMin < 15) {
          const mph = +ms * 2.23694;
          chips.push(`<span class="chip ${mph >= 5 ? 'moving' : ''}"><ha-icon icon="${mph >= 5 ? 'mdi:speedometer' : 'mdi:map-marker'}"></ha-icon>${mph >= 1 ? spd(mph) + ' ' + spdU() : tr('Stopped')}</span>`);
        }
        if (has && home && s.state !== 'home' && home.attributes.latitude != null) {
          // Distance home by road: from Family Locator when it has it, else worked out here. Never a straight line.
          const fa = tState && tState.attributes;
          const dr = fa && fa.drive_home_miles != null ? { mi: +fa.drive_home_miles, min: +fa.drive_home_minutes } : this._drive && this._drive[id];
          if (dr && dr.mi != null) chips.push(`<span class="chip"><ha-icon icon="mdi:car"></ha-icon>${tr('{dist} · {time} from home', { dist: dist(dr.mi), time: fmtDur(dr.min * 60000) })}</span>`);
          else chips.push(`<span class="chip dim"><ha-icon icon="mdi:car"></ha-icon>${tr('Working out the drive home…')}</span>`);
        }
        const batE = this._devEnt(trk, '_battery_level');
        const bat = batE ? h.states[batE] : null;
        const bRaw = bat ? parseFloat(bat.state) : tState && tState.attributes.battery_level != null ? +tState.attributes.battery_level : NaN;
        if (!isNaN(bRaw)) {
          const b = Math.round(bRaw);
          const ic = b >= 95 ? 'mdi:battery' : 'mdi:battery-' + Math.max(10, Math.round(b / 10) * 10);
          chips.push(`<span class="chip ${b <= 20 ? 'low' : ''}"><ha-icon icon="${ic}"></ha-icon>${b}%</span>`);
        }
        if (has) chips.push(`<span class="chip dim"><ha-icon icon="mdi:update"></ha-icon>${fls ? tr('last seen {ago}', { ago: ago(seenAt(ts)) }) : ago(seenAt(ts))}</span>`);
        const rec = this._hist[id];
        if (rec && rec.ok) chips.push(`<span class="chip go"><ha-icon icon="mdi:routes"></ha-icon>${tn(rec.trips.length, '{n} trip', '{n} trips')} ›</span>`);
        // The Home Assistant app's own address, from whichever of the person's trackers has one (#20)
        let geo = null;
        for (const t of [trk, ...(a.device_trackers || [])]) {
          const ge = t && this._devEnt(t, '_geocoded_location');
          const gs = ge && h.states[ge];
          if (gs && !['unknown', 'unavailable', ''].includes(gs.state)) { geo = gs; break; }
        }
        const ownAddr = has ? this._placeAddress(this._zoneIdAt(+a.latitude, +a.longitude)) : null;   // #65
        let addrTxt = ownAddr || (geo ? String(geo.state).split(/\s*\n+\s*/).filter(Boolean).join(', ') : null);
        if (!addrTxt && has) {
          const g = geoCached(+a.latitude, +a.longitude);
          if (g) addrTxt = g.name ? g.name + ', ' + g.addr : g.addr || g.short;
          else if (g === undefined) reverseGeo(+a.latitude, +a.longitude).then((v) => { if (v) { this._sig = ''; this._update(); } });
        }
        const addr = addrTxt ? `<div class="addr"><ha-icon icon="mdi:map-marker-outline"></ha-icon><span>${esc(addrTxt)}</span></div>` : '';
        const flm = tState && tState.attributes.member_id;
        const help = flm ? (tState.attributes.status === 'waiting_for_phone' ? `<div class="help">${tr('Waiting for their phone to connect. Send them a setup link from the Phones section below.')}</div>` : '')
          : has ? '' : '<div class="help">' + tr("Location isn't on for this phone yet. Send them a Family Locator setup link from the Phones section below.")
            + (this._isAdmin() && this._flOk ? ' ' + tr('Not someone you track? Tap them and choose Hide from map.') : '') + '</div>';
        return `<button class="person ${cls}" data-person="${esc(id)}">${this._avatar(id)}<div class="info"><div class="row1"><span class="nm">${esc(name)}</span><span class="st">${esc(status)}</span></div>${addr}<div class="chips">${chips.join('')}</div>${help}</div></button>`;
      }).join('');
    }

    // One person's status, shared by the People list and the label above their pin.
    _statusOf(id) {
      const h = this._hass, s = h.states[id], a = s.attributes;
      const trk = this._trk(id);
      const tState = trk ? h.states[trk] : null;
      const has = a.latitude != null && a.longitude != null;
      let status = !has && (s.state === 'unknown' || s.state === 'unavailable') ? tr('Location off') : placeName(s.state);
      const fls = tState && FL_STATUS[tState.attributes.status];
      if (fls) status = fls;
      // On the move and not at a saved place: say how they're moving instead of just "Away".
      let moving = false, mph = null;
      if (!fls && has && s.state === 'not_home') {
        const rec = this._hist[id], liveTrip = rec && rec.trips ? rec.trips.find((x) => x.live) : null;
        const mv = tState || s, sp = speedMs(h, tState ? trk : id);
        const fresh = Date.now() - new Date(seenAt(mv)).getTime() < 3 * 60e3;
        if (fresh && sp != null) mph = sp * 2.23694;
        const now = this._moveNow(id, liveTrip);
        if (now === 'drive' || now === 'walk') { status = tr(now === 'drive' ? 'Driving' : 'Walking'); moving = true; }
        else if (now === 'stop') status = this._placeHere(id) || tr('Stopped');
        else if (liveTrip) { status = this._moveLabel(id, liveTrip, true); moving = true; }
        else status = this._placeHere(id) || status;
      }
      let cls = !has && s.state !== 'home' && s.state !== 'not_home' ? 'off' : s.state === 'home' ? 'home' : s.state === 'not_home' ? 'away' : 'zone';
      if (fls) cls = 'off';
      else if (moving) cls = 'drive';
      return { status, cls, fls, has, moving, mph, trk, tState };
    }

    _placeHere(id) {
      const a = this._hass.states[id].attributes;
      if (a.latitude == null) return null;
      const g = geoCached(+a.latitude, +a.longitude);
      return g && g.name ? g.name : null;
    }

    // The short line above someone's pin: "Driving · 45 mph", "Home · 2 hr", "No signal".
    _pinStatus(id) {
      const s = this._hass.states[id];
      const st = this._statusOf(id);
      if (st.cls === 'off') return st.status;
      if (st.moving) return st.status + (st.mph != null && st.mph >= 1 ? ` · ${spd(st.mph)} ${spdU()}` : '');
      const since = s.last_changed || s.last_updated;
      return st.status + (since ? ' · ' + short(Date.now() - new Date(since).getTime()) : '');
    }

    _phonesHtml() {
      const lbl = { live: tr('Live'), online: tr('Online'), stationary: tr('Online'), no_signal: tr('No signal'), phone_dead: tr('Phone off'), location_off: tr('Location off'), waiting_for_phone: tr('Not connected yet') };
      const ok = (m) => ['live', 'online', 'stationary'].includes(m.status);
      const list = this._fl || [];
      const open = !!this._phonesOpen;
      // Collapsed: one line with a summary. Tap to open the list.
      const good = list.filter(ok).length, bad = list.length - good;
      const sum = list.length ? tn(list.length, '{n} phone', '{n} phones') + ' · ' + (bad ? tn(bad, '{n} needs attention', '{n} need attention') : tr('all connected')) : tr('None yet');
      let html = `<button class="dd ${open ? 'open' : ''} ${bad ? 'warn' : ''}" data-act="fl-toggle"><span class="ddt">${tr('Phones')}</span><span class="dds">${esc(sum)}</span><ha-icon icon="mdi:chevron-down"></ha-icon></button>`;
      if (!open) return html;
      const rows = list.map((m) => {
        const plat = m.platform === 'ios' ? 'iPhone' : m.platform === 'android' ? 'Android' : '';
        const seen = m.last ? ago(m.last.tst * 1000) : '';
        const kind = m.source_kind || 'owntracks', ot = kind === 'owntracks';
        const fmi = m.findmy || null;
        const st = (m.status === 'waiting_for_phone' && !ot ? tr(kind === 'findmy' ? 'Waiting for Find My' : 'Waiting for tracker') : (lbl[m.status] || m.status))
          + (ot && m.invite_pending && !m.connected ? ' · ' + tr('link sent') : '')
          + (fmi && fmi.backup_active ? ' · ' + tr('via Find My') : '')
          + (fmi && fmi.state === 'reauth' ? ' · ' + tr('Find My sign-in expired') : '');
        const again = this._confirm === 'fll:' + m.id;
        const del = this._confirm === 'fl:' + m.id;
        // A row opens by itself while one of its buttons is waiting for "Tap again".
        const ro = this._phoneOpen === m.id || again || del;
        return `<div class="ph ${ro ? 'open' : ''}">
          <button class="phr" data-act="fl-row" data-id="${esc(m.id)}"><span class="dot ${ok(m) ? 'ok' : 'bad'}"></span><span class="pn">${esc(m.name)}</span><span class="pw">${esc([st, seen].filter(Boolean).join(' · '))}</span><ha-icon icon="mdi:chevron-down"></ha-icon></button>
          ${ro ? `<div class="phx">${this._fmLine(m)}<div class="pw"><ha-icon icon="${SRC_ICON[kind] || SRC_ICON.other}" style="--mdc-icon-size:15px;vertical-align:-2px"></ha-icon> ${esc([SRC[kind] || SRC.other, ot ? plat : '', ot ? (m.encrypted ? '🔒 ' + tr('encrypted') : tr('not encrypted yet')) : tr('not encrypted')].filter(Boolean).join(' · '))}</div><div class="row">
            ${ot ? `<button class="btn small ghost" data-act="fl-link" data-id="${esc(m.id)}">${again ? tr('Tap again') : m.connected ? tr('New phone') : tr('Send link')}</button>` : ''}
            ${m.connected ? `<button class="btn small ghost" data-act="drv-open" data-id="${esc(m.id)}"><ha-icon icon="mdi:steering"></ha-icon>${tr('Driving')}</button>` : ''}
            <button class="btn small ghost" data-act="src-open" data-id="${esc(m.id)}">${tr('Change source')}</button>
            ${this._fmButtons(m)}
            <button class="btn small ghost danger" data-act="fl-del" data-id="${esc(m.id)}">${del ? tr('Tap again') : tr('Remove')}</button></div></div>` : ''}
        </div>`;
      }).join('');
      html += `<div class="ddb">${rows || `<div class="empty">${tr('No phones yet. Tap “Add person” to send someone a setup link.')}</div>`}
        ${this._thingsHtml()}
        <div class="row"><button class="btn small ghost" data-act="fl-add">${tr('+ Add person')}</button><button class="btn small ghost" data-act="thing-add"><ha-icon icon="mdi:tag-outline"></ha-icon>${tr('+ Add a tag or tracker')}</button><button class="btn small ghost" data-act="acc-others"><ha-icon icon="mdi:account-lock-outline"></ha-icon>${tr('Permissions')}</button></div>
        <div class="hint">${tr('Tap a phone for New phone, Change source or Remove. Each person gets a one-time setup link for the free OwnTracks app (iPhone or Android). Links expire after 24 hours. “New phone” makes a fresh link and disconnects their old phone. Permissions covers wall displays and other logins.')}</div></div>`;
      return html;
    }

    _hiddenHtml() {
      const list = this._hiddenNow || [];
      if (!list.length) return '';
      const h = this._hass;
      return `<div class="sec">${tr('Hidden from the map')}</div>` + list.map((p) => {
        const name = (h.states[p] && h.states[p].attributes.friendly_name) || p;
        const btn = this._excluded(p) ? `<div class="pw">${tr("Hidden by this card's exclude setting")}</div>` : `<div class="pw">${tr('Hidden for everyone')}</div><button class="btn small ghost" data-act="unhide-person" data-id="${esc(p)}">${tr('Show')}</button>`;
        return `<div class="place"><ha-icon icon="mdi:eye-off-outline"></ha-icon><div class="pn">${esc(name)}</div>${btn}</div>`;
      }).join('');
    }

    /* ---------- permissions forms (admins only) ---------- */
    _permSummary(p) {
      const see = p.see === 'all' ? tr('Sees everyone') : tn(p.see.length, 'Sees {n} person + themselves', 'Sees {n} people + themselves');
      const hist = { all: tr('all trips'), own: tr('own trips only'), none: tr('no trips') }[p.history] || p.history;
      return `${see} · ${hist} · ${p.live ? tr('can follow live') : tr('no live')}`;
    }

    async _loadLogins() {
      const r = await this._hass.callWS({ type: 'family_locator/access/list' });
      this._logins = r.logins || [];
      return this._logins;
    }

    async _openAccess(uid, pid, back) {
      const f = { kind: 'access', uid, pid: pid || null, loading: true, back: back || null };
      this._form = f;
      this._showForm();
      try {
        const u = (await this._loadLogins()).find((x) => x.id === uid);
        if (!u) f.err = tr("That login doesn't exist any more.");
        else Object.assign(f, { name: u.name, admin: u.admin, seemode: u.perms.see === 'all' ? 'all' : 'some', see: u.perms.see === 'all' ? [] : u.perms.see.slice(), history: u.perms.history, live: !!u.perms.live });
      } catch (e) { f.err = tr("Couldn't load the permissions: {err}", { err: ((e && e.message) || e) }); }
      f.loading = false;
      if (this._form === f) this._showForm();
    }

    async _openAccList() {
      const f = { kind: 'acclist', loading: true, logins: [] };
      this._form = f;
      this._showForm();
      try { f.logins = await this._loadLogins(); } catch (e) { f.err = tr("Couldn't load the logins: {err}", { err: ((e && e.message) || e) }); }
      f.loading = false;
      if (this._form === f) this._showForm();
    }

    _accListHtml() {
      const f = this._form;
      const done = `<div class="row"><button class="btn ghost" data-act="cancel">${tr('Done')}</button></div>`;
      if (f.loading) return `<div class="form"><div class="fh">${tr('Other logins')}</div><div class="sub">${tr('Loading…')}</div></div>`;
      const rows = (f.logins || []).filter((u) => !u.phone && !u.admin).map((u) => `<div class="place"><ha-icon icon="mdi:tablet-dashboard"></ha-icon><div class="pn">${esc(u.name || tr('Unnamed login'))}</div><div class="pw">${esc(this._permSummary(u.perms))}</div>
          <button class="btn small ghost" data-act="acc-open" data-uid="${esc(u.id)}">${tr('Change')}</button></div>`).join('');
      return `<div class="form"><div class="fh">${tr('Other logins')}</div>
        <div class="sub">${tr("Logins without a phone, like a wall display, a kitchen tablet or a login for MQTT. They aren't on the map, and they see everything by default so a family screen just works. Tap Change to limit one. People with a phone are changed from their page: tap them, then Permissions.")}</div>
        ${f.err ? `<div class="msg">${esc(f.err)}</div>` : rows || `<div class="empty">${tr("No logins without a phone. Administrators always see everything, so they aren't listed.")}</div>`}
        ${done}</div>`;
    }

    _accessFormHtml() {
      const f = this._form, h = this._hass;
      const title = f.pid ? this._first(f.pid) : f.name || tr('this login');
      const cancel = `<button class="btn ghost" data-act="cancel">${f.admin || f.name == null ? tr('Done') : tr('Cancel')}</button>`;
      if (f.loading) return `<div class="form"><div class="fh">${tr('Permissions')}</div><div class="sub">${tr('Loading…')}</div></div>`;
      if (f.name == null) return `<div class="form"><div class="fh">${tr('Permissions')}</div><div class="msg">${esc(f.err || tr('Something went wrong.'))}</div><div class="row">${cancel}</div></div>`;
      if (f.admin) {
        return `<div class="form"><div class="fh">${tr('Permissions for {name}', { name: esc(title) })}</div>
          <div class="sub">${tr("{name}'s login is an administrator, so it can see and do everything. To limit it, turn off Administrator for that login in Settings → People first (or mark {name} as a kid).", { name: esc(title) })}</div>
          <div class="row">${cancel}</div></div>`;
      }
      const people = (this._everyone || []).filter((p) => !(h.states[p] && h.states[p].attributes.user_id === f.uid));
      const nm = (p) => (h.states[p] && h.states[p].attributes.friendly_name) || p;
      const hist = [['all', tr('Trips of everyone they can see')], ['own', tr('Only their own trips')], ['none', tr('No trip history')]];
      return `<div class="form">
        <div class="fh">${tr('Permissions for {name}', { name: esc(title) })}</div>
        <div class="sub">${tr('Home Assistant login: {name}. They can always see themselves. Only admins can change this.', { name: esc(f.name) })}</div>
        <label class="f">${tr('Who they can see on the map')}</label>
        <label class="chk"><input type="radio" name="seemode" value="all" ${f.seemode === 'all' ? 'checked' : ''}>${tr('Everyone')}</label>
        <label class="chk"><input type="radio" name="seemode" value="some" ${f.seemode === 'some' ? 'checked' : ''}>${tr('Only the people I pick')}</label>
        ${f.seemode === 'some' ? `<div class="picks">${people.map((p) => `<label class="chk"><input type="checkbox" name="seeid" value="${esc(p)}" ${f.see.includes(p) ? 'checked' : ''}>${esc(nm(p))}</label>`).join('') || `<div class="empty">${tr('Nobody else to pick yet.')}</div>`}</div>` : ''}
        <label class="f">${tr('Trip history')}</label>
        <select class="in" name="history">${hist.map(([v, l]) => `<option value="${v}" ${f.history === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <label class="chk"><input type="checkbox" name="live" ${f.live ? 'checked' : ''}>${tr('Can follow people live')}</label>
        <div class="hint">${tr('Following someone live switches their phone to high-accuracy tracking for 15 minutes. Without this, {name} still sees where people are, just not the faster updates.', { name: esc(title) })}</div>
        <div class="hint">${tr("Family Locator blocks any trip history or live tracking that isn't allowed here. Home Assistant itself still lets every login see where people are right now (for example on its own Map and History pages), so this is right for a friend's kid or a guest, but it isn't a locked door.")}</div>
        ${f.err ? `<div class="msg">${esc(f.err)}</div>` : ''}
        <div class="row">${cancel}<button class="btn" data-act="acc-save">${f.saving ? tr('Saving…') : tr('Save')}</button></div>
      </div>`;
    }

    _flAddFormHtml() {
      const f = this._form, h = this._hass;
      const linked = new Set((this._fl || []).map((m) => m.person).filter(Boolean));
      const opts = Object.keys(h.states).filter((p) => p.startsWith('person.') && !linked.has(p)).sort();
      return `<div class="form">
        <div class="fh">${tr('Add a person')}</div>
        <label class="f">${tr('Name')}</label>
        <input class="in" name="name" placeholder="${esc(tr('e.g. Alex, Grandma'))}" value="${esc(f.name)}">
        <label class="f">${tr('Their Home Assistant profile (optional)')}</label>
        <select class="in" name="person"><option value="">${tr('None, just show their phone on the map')}</option>${opts.map((p) => `<option value="${esc(p)}" ${f.person === p ? 'selected' : ''}>${esc(h.states[p].attributes.friendly_name || p)}</option>`).join('')}</select>
        <div class="hint">${tr("Pick their profile if they already have one here. They don't need a Home Assistant account to be on the map.")}</div>
        ${this._srcPickerHtml(f)}
        <label class="chk"><input type="checkbox" name="kid" ${f.kid ? 'checked' : ''}>${tr('This is a kid')}</label>
        ${f.err ? `<div class="msg">${esc(f.err)}</div>` : ''}
        <div class="row"><button class="btn ghost" data-act="cancel">${tr('Cancel')}</button><button class="btn" data-act="fl-save">${f.saving ? tr('Adding…') : (f.src && f.src !== 'owntracks') ? tr('Add {name}', { name: esc(String(f.name || '').trim().split(' ')[0] || tr('person')) }) : tr('Create setup link')}</button></div>
      </div>`;
    }

    // The GPS trackers on a Home Assistant person that could locate them instead of OwnTracks.
    _personTrackers(pid) {
      const h = this._hass, st = h.states[pid];
      if (!st) return [];
      return (st.attributes.device_trackers || []).filter((t) => !t.startsWith('device_tracker.family_locator_') && h.states[t]
        && h.states[t].attributes.latitude != null && (h.states[t].attributes.source_type || 'gps') === 'gps')
        .map((t) => ({ id: t, kind: this._trackerKind(t), name: h.states[t].attributes.friendly_name || t }));
    }

    _trackerKind(t) {
      const e = this._hass.entities && this._hass.entities[t];
      const plat = (e && e.platform) || '';
      if (plat === 'google_maps' || t.startsWith('device_tracker.google_maps_')) return 'google';
      if (plat === 'mobile_app') return 'app';
      return 'other';
    }

    _srcPickerHtml(f) {
      const trk = f.person ? this._personTrackers(f.person) : [];
      const first = esc(String(f.name || '').trim().split(' ')[0] || tr('them'));
      const src = f.src || 'owntracks';
      const opts = [['owntracks', tr('OwnTracks app with a setup link (most private and accurate)')],
        ['findmy', tr('iPhone Find My: they sign in to Apple on their link (nothing to install)')],
        ...trk.map((t) => [t.id, `${SRC[t.kind]}: ${t.name}`])];
      return `<label class="f">${tr('How to find {name}', { name: first })}</label>
        <select class="in" name="src">${opts.map(([v, l]) => `<option value="${esc(v)}" ${src === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
        ${src === 'owntracks' ? `<label class="chk"><input type="checkbox" name="fmbackup" ${f.fmbackup ? 'checked' : ''}>${tr('Also use Find My as a backup (iPhone)')}</label>
        <div class="hint">${tr("If OwnTracks gets closed, Find My keeps them on the map and they're reminded to open OwnTracks. They sign in to Apple themselves on their setup link; you never see their password.")}</div>` : ''}
        ${f.person && src !== 'findmy' && !trk.some((t) => t.kind === 'google') ? `<div class="hint">${tr('No Google Maps tracker on this profile yet.')} <a href="${GMAPS_GUIDE}" target="_blank" rel="noopener">${tr('How to add one')}</a>.</div>` : ''}`;
    }

    // Find My state on a person's phone row.
    _fmLine(m) {
      const f = m.findmy;
      if (!f) return '';
      if (!f.set) return `<div class="pw"><ha-icon icon="mdi:apple" style="--mdc-icon-size:15px;vertical-align:-2px"></ha-icon> ${tr('Find My: link sent, waiting for them to sign in')}</div>`;
      const role = f.only ? tr('Find My') : tr('Find My backup');
      const state = f.state === 'reauth' ? tr('Apple sign-in expired') : f.backup_active
        ? tr('in use since {time}', { time: f.ot_quiet_since ? new Date(f.ot_quiet_since * 1000).toLocaleTimeString(LOC(), { hour: 'numeric', minute: '2-digit' }) : '' })
        : f.only ? tr('ready') : tr('ready, OwnTracks is working');
      const stays = f.state !== 'reauth' ? (f.kept ? ' · ' + tr('stays signed in') : ' · ' + tr('Apple signs it out daily: reconnect with Keep me signed in')) : '';
      return `<div class="pw ${f.state === 'reauth' ? 'warnx' : ''}"><ha-icon icon="mdi:apple" style="--mdc-icon-size:15px;vertical-align:-2px"></ha-icon> ${esc(role)}: ${esc(f.device || 'iPhone')} · ${esc(state)}${esc(stays)}</div>`;
    }

    _fmButtons(m) {
      const f = m.findmy;
      const stop = this._confirm === 'fms:' + m.id;
      if (!f || !f.set) {
        if ((m.source_kind || 'owntracks') !== 'owntracks') return '';
        // A link that was never used can be cancelled (it used to wait out its 24 hours).
        const cancel = f && f.link_pending ? `<button class="btn small ghost danger" data-act="fm-stop" data-id="${esc(m.id)}">${stop ? tr('Tap again') : tr('Cancel Find My link')}</button>` : '';
        // Find My only locates iPhones: no backup offer for a phone that told us it's Android.
        if (m.platform === 'android') return cancel;
        return `<button class="btn small ghost" data-act="fm-link" data-mode="backup" data-id="${esc(m.id)}">${f && f.link_pending ? tr('New Find My link') : tr('Add Find My backup')}</button>${cancel}`;
      }
      return `${f.state === 'reauth' || !f.kept ? `<button class="btn small" data-act="fm-link" data-mode="${f.only ? 'only' : 'backup'}" data-id="${esc(m.id)}">${tr('Reconnect Find My')}</button>` : ''}
        <button class="btn small ghost danger" data-act="fm-stop" data-id="${esc(m.id)}">${stop ? tr('Tap again') : tr('Stop Find My')}</button>`;
    }

    _fmLinkHtml() {
      const f = this._form, first = f.name.split(' ')[0];
      const exp = new Date(f.expires * 1000).toLocaleString(LOC(), { weekday: 'short', hour: 'numeric', minute: '2-digit' });
      return `<div class="form">
        <div class="fh"><ha-icon icon="mdi:apple"></ha-icon> ${tr('Find My link for {name}', { name: esc(f.name) })}</div>
        <div class="sub">${tr("Send this to {name}'s iPhone. They open it and sign in to their own Apple Account; you never see their password. It works once and expires {when}.", { name: esc(first), when: esc(exp) })}</div>
        <input class="in" readonly value="${esc(f.url)}">
        ${f.copied ? `<div class="sub">${tr('Copied.')}</div>` : f.copyFailed ? `<div class="msg">${tr("Couldn't copy it here. Press and hold the link above to copy it, or use Share.")}</div>` : ''}
        <div class="row">${navigator.share ? `<button class="btn" data-act="fl-share">${tr('Share…')}</button>` : ''}<button class="btn ghost" data-act="fl-copy">${tr('Copy link')}</button></div>
        <div class="row"><button class="btn ghost" data-act="cancel">${tr('Done')}</button></div>
      </div>`;
    }

    _sourceFormHtml() {
      const f = this._form, first = esc(String(f.name).split(' ')[0]);
      let rows = `<div class="empty">${tr('Looking for trackers…')}</div>`;
      if (f.err) rows = `<div class="msg">${esc(f.err)}</div>`;
      else if (f.list) {
        rows = f.list.map((c) => {
          const cur = c.id === f.current;
          const note = cur ? tr('In use now') : c.in_use_by ? tr('Already locates someone else') : !c.ready ? (c.kind === 'owntracks' || c.kind === 'findmy' ? tr('Needs a setup link') : tr('No location yet')) : c.last ? tr('Last report {ago}', { ago: ago(c.last * 1000) }) : '';
          const off = !cur && (c.in_use_by || (!c.ready && c.kind !== 'owntracks' && c.kind !== 'findmy'));
          return `<button class="phr srcopt ${cur ? 'cur' : ''} ${off ? 'off' : ''}" data-act="${off || cur ? 'noop' : 'src-pick'}" data-id="${esc(c.id)}">
            <ha-icon icon="${SRC_ICON[c.kind] || SRC_ICON.other}"></ha-icon><span class="pn">${esc(c.kind === 'owntracks' ? 'OwnTracks' : SRC[c.kind] || SRC.other)}<br><span class="dim" style="font-weight:400;font-size:12px">${esc(c.kind === 'owntracks' ? (c.encrypted ? tr('Encrypted · crash check') : '') : c.name)}</span></span>
            <span class="pw">${esc(note)}</span>${cur ? '<ha-icon icon="mdi:check"></ha-icon>' : ''}</button>`;
        }).join('');
        if (!f.list.some((c) => c.kind === 'google')) rows += `<div class="hint">${tr('No Google Maps tracker for {name} yet.', { name: first })} <a href="${GMAPS_GUIDE}" target="_blank" rel="noopener">${tr('How to set one up')}</a>.</div>`;
      }
      return `<div class="form">
        <div class="fh">${tr('Change source for {name}', { name: first })}</div>
        <div class="sub">${tr("Where {name}'s location comes from. Trips so far are kept whichever you pick.", { name: first })}</div>
        <div class="ddb">${rows}</div>
        <div class="row"><button class="btn ghost" data-act="cancel">${tr('Cancel')}</button></div>
      </div>`;
    }

    // Shown before anyone is moved off OwnTracks: what they lose, in plain words.
    _srcWarnHtml() {
      const f = this._form, first = esc(String(f.name).split(' ')[0]), kind = f.kind2;
      const item = (icon, color, b, x) => `<div class="wi"><ha-icon icon="${icon}" style="color:${color}"></ha-icon><span><b>${tr(b)}</b> ${tr(x, { name: first })}</span></div>`;
      const red = '#ff6b6b', amber = '#ffb020';
      const items = kind === 'findmy' ? [
        item('mdi:lock-open-variant-outline', amber, 'Not end-to-end encrypted.', "{name}'s location comes from Apple's Find My. They sign in to their own Apple Account on their link, and your Home Assistant keeps Apple's session, plus their password, encrypted, if they ticked Keep me signed in."),
        item('mdi:map-marker-off-outline', amber, 'Less exact.', 'Find My is checked about once a minute while they move and every few minutes otherwise, so trips are rougher and following live is slower.'),
        item('mdi:car-emergency', amber, 'No crash check.', 'Find My doesn\'t report often enough for it to work.'),
        item('mdi:connection', amber, 'Apple can end the session.', '{name} then signs in again from a new link; you get a reminder.'),
      ] : kind === 'google' ? [
        item('mdi:lock-open-variant-outline', red, 'Not encrypted.', "Google sees {name}'s location before your Home Assistant does."),
        item('mdi:map-marker-off-outline', amber, 'Less accurate.', 'No speed, rougher trips, and arrive/leave alerts can go off by mistake.'),
        item('mdi:car-emergency', amber, 'No crash check.', 'Google doesn\'t report often enough for it to work.'),
        item('mdi:connection', amber, 'Can stop without warning.', 'Google can sign Home Assistant out, and {name} shows "No signal" until it\'s set up again.'),
      ] : kind === 'app' ? [
        item('mdi:lock-open-variant-outline', amber, 'Not end-to-end encrypted.', 'The Home Assistant app sends locations straight to your Home Assistant over a secure connection, but they aren\'t locked on the phone the way OwnTracks does it.'),
        item('mdi:map-marker-off-outline', amber, 'Less often.', 'The app reports when it decides to, so trips are rougher and following live is slower.'),
        item('mdi:car-emergency', amber, 'No crash check.', 'It needs OwnTracks\' frequent reports.'),
      ] : [
        item('mdi:lock-open-variant-outline', red, 'Not encrypted by Family Locator.', 'How private it is depends on that tracker.'),
        item('mdi:map-marker-off-outline', amber, 'Accuracy varies.', 'How often it reports and how exact it is depend on that tracker.'),
        item('mdi:car-emergency', amber, 'No crash check.', 'It needs OwnTracks\' frequent reports.'),
      ];
      return `<div class="form warn">
        <div class="fh"><ha-icon icon="mdi:alert-outline" style="color:${amber}"></ha-icon> ${tr(f.mode === 'add' ? 'Add {name} with {source}?' : 'Switch {name} to {source}?', { name: first, source: esc(SRC[kind] || SRC.other) })}</div>
        <div class="sub">${tr("{name}'s location will come from {source} instead of OwnTracks. Here's what changes:", { name: first, source: esc(SRC[kind] || SRC.other) })}</div>
        ${items.join('')}
        <div class="sub">${f.mode === 'add' ? '' : tr('Trips so far are kept.') + ' '}${tr('You can switch to OwnTracks anytime.')}</div>
        ${f.err ? `<div class="msg">${esc(f.err)}</div>` : ''}
        <div class="row"><button class="btn" data-act="cancel">${f.mode === 'add' ? tr('Use OwnTracks') : tr('Keep OwnTracks')}</button><button class="btn ghost" data-act="src-confirm">${f.saving ? tr('Saving…') : tr(f.mode === 'add' ? 'Add with {source}' : 'Switch to {source}', { source: esc(SRC[kind] || SRC.other) })}</button></div>
      </div>`;
    }

    _flLinkHtml() {
      const f = this._form, first = f.name.split(' ')[0];
      const exp = new Date(f.expires * 1000).toLocaleString(LOC(), { weekday: 'short', hour: 'numeric', minute: '2-digit' });
      return `<div class="form">
        <div class="fh">${tr('Setup link for {name}', { name: esc(f.name) })}</div>
        <div class="sub">${tr("Send this to {name}'s phone. They open it, install OwnTracks, and tap Connect. It works once and expires {when}.", { name: esc(first), when: esc(exp) })}</div>
        <input class="in" readonly value="${esc(f.url)}">
        ${f.copied ? `<div class="sub">${tr('Copied.')}</div>` : f.copyFailed ? `<div class="msg">${tr("Couldn't copy it here. Press and hold the link above to copy it, or use Share.")}</div>` : ''}
        <div class="row">${navigator.share ? `<button class="btn" data-act="fl-share">${tr('Share…')}</button>` : ''}<button class="btn ghost" data-act="fl-copy">${tr('Copy link')}</button></div>
        <div class="row"><button class="btn ghost" data-act="cancel">${tr('Done')}</button></div>
      </div>`;
    }

    _placesHtml() {
      const h = this._hass;
      const zones = Object.keys(h.states).filter((id) => id.startsWith('zone.')).sort((a, b) => (a === 'zone.home' ? -1 : b === 'zone.home' ? 1 : a.localeCompare(b)));
      return zones.map((z) => {
        const a = h.states[z].attributes;
        const who = (a.persons || []).filter((p) => this._persons.includes(p)).map((p) => String((h.states[p] && h.states[p].attributes.friendly_name) || p).split(' ')[0]);
        const admin = this._isAdmin();
        const edit = admin ? `<button class="btn small ghost" data-act="place-edit" data-id="${esc(z)}">${tr('Edit')}</button>` : '';
        const del = admin && z !== 'zone.home' ? `<button class="btn small ghost danger" data-act="place-del" data-id="${esc(z)}">${this._confirm === z ? tr('Tap again') : tr('Remove')}</button>` : '';
        const addr = this._placeAddress(z);
        return `<div class="place"><ha-icon icon="${esc(a.icon || 'mdi:map-marker')}"></ha-icon><div class="pn">${esc(z === 'zone.home' ? tr('Home') : a.friendly_name || z)}${addr ? `<div class="sub">${esc(addr)}</div>` : ''}</div><div class="pw">${who.length ? esc(who.join(', ')) : `<span class="dim">${tr('Nobody')}</span>`}</div>${edit}${del}</div>`;
      }).join('') + `<div class="hint">${tr('Tap a person (or their pin on the map) to jump to where they are and follow them live. Tap one of their trips to see it on the map.')}</div>`;
    }

    _tripsHtml() {
      const h = this._hass, pid = this._person, a = h.states[pid].attributes;
      const rec = this._hist[pid];
      const trips = rec && rec.trips ? rec.trips : [];
      const total = trips.reduce((x, t) => x + t.dist, 0);
      const range = this._range && this._range.pid === pid ? tr('selected time') : tr({ 24: 'last 24 hours', 72: 'last 3 days', 168: 'last 7 days' }[this._hours] || 'selected time');
      const first = String(a.friendly_name || pid).split(' ')[0];
      let html = `<button class="allback"><ha-icon icon="mdi:chevron-left"></ha-icon>${tr('Everyone')}</button>
        <div class="tphead">${this._avatar(pid, true)}<div><div class="nm">${tr("{name}'s trips", { name: esc(first) })}</div><div class="sub">${tn(trips.length, '{n} trip', '{n} trips')} · ${dist(total)} · ${range}</div></div></div>`
        + this._ciButtonHtml(pid)
        + (this._flMemberOf(pid) && this._canHist(pid) ? `<div class="row"><button class="btn small" data-act="drv-open" data-id="${esc(this._flMemberOf(pid))}" data-back="${esc(pid)}"><ha-icon icon="mdi:steering"></ha-icon>${tr('Driving report')}</button></div>` : '')
        + (this._isAdmin() ? `<div class="row acts"><button class="btn small ghost" data-act="new-alert" data-for="${esc(pid)}">${tr('+ New alert for {name}', { name: esc(first) })}</button>${a.user_id && a.user_id !== this._hass.user.id ? `<button class="btn small ghost" data-act="kid-toggle" data-id="${esc(pid)}">${this._isKidPerson(pid) ? tr('Kid ✓ (tap to undo)') : tr('Mark as kid')}</button><button class="btn small ghost" data-act="acc-open" data-uid="${esc(a.user_id)}" data-pid="${esc(pid)}"><ha-icon icon="mdi:account-lock-outline"></ha-icon>${tr('Permissions')}</button>` : ''}${!this._isOwn(pid) && this._flOk ? `<button class="btn small ghost" data-act="hide-person" data-id="${esc(pid)}"><ha-icon icon="mdi:eye-off-outline"></ha-icon>${this._confirm === 'hide:' + pid ? tr('Tap again to hide') : tr('Hide from map')}</button>` : ''}</div>` : '');
      if (a.fl_thing) html += `<div class="hint">${tr('Tags only update when a phone with their app passes nearby, so they can be minutes or hours behind. Great for “where did I leave it”, not for following live.')}</div>`;
      if (!this._canHist(pid)) return html + `<div class="empty">${tr('Trip history for {name} is turned off for your login. An admin can change this under Permissions.', { name: esc(first) })}</div>`;
      if (PREF.allMove && this._trk(pid)) {
        const loc = (ms) => { const d = new Date(ms); const z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`; };
        const rg = this._range && this._range.pid === pid ? this._range : null;
        const f = rg ? rg.from : Date.now() - 3 * 3600e3, t = rg ? rg.to : Date.now();
        html += `<div class="rangebox"><div class="sec">${tr('All movement')}</div>
          <div class="hint">${tr('Every saved point is drawn on the map: driving and walking in their own colours. Pick a time to look back at.')}</div>
          <div class="rg"><label>${tr('From')}<input type="datetime-local" name="rgfrom" value="${loc(f)}"></label><label>${tr('To')}<input type="datetime-local" name="rgto" value="${loc(t)}"></label></div>
          <div class="row"><button class="btn small" data-act="range-show">${tr('Show this time')}</button>${rg ? `<button class="btn small ghost" data-act="range-clear">${tr('Back to {range}', { range: tr({ 24: 'last 24 hours', 72: 'last 3 days', 168: 'last 7 days' }[this._hours] || 'last 24 hours') })}</button>` : ''}</div>
          <div class="legend"><span><i style="background:${esc(PREF.cDrive)}"></i>${tr('Driving')}</span><span><i style="background:${esc(PREF.cWalk)};box-shadow:0 0 0 2px #07101d inset"></i>${tr('Walking')}</span></div></div>`;
      }
      // Check-ins have their own loading, so they show even when the trips can't (no phone, still loading, failed).
      const cis = this._ciFor(pid);
      const ciRec = this._ciData && this._ciData[pid];
      if (ciRec && ciRec.err) html += `<div class="hint">${tr("Couldn't load check-ins: {err}", { err: esc(ciRec.err) })}</div>`;
      if (!this._trk(pid)) return html + `<div class="empty">${tr("No phone is sharing {name}'s location, so there are no trips yet.", { name: esc(first) })}${this._isAdmin() ? ' ' + tr("Send them a setup link from the Phones section, or if this isn't someone you track, tap Hide from map.") : ''}</div>` + this._ciListHtml(cis);
      if (!rec || (!rec.ok && !rec.err)) return html + `<div class="empty">${tr('Loading trips…')}</div>` + this._ciListHtml(cis);
      if (!rec.ok && rec.err) return html + `<div class="empty">${tr("Couldn't load the location history: {err}", { err: esc(rec.err) })}</div>` + this._ciListHtml(cis);
      if (!trips.length && !cis.length) return html + `<div class="empty">${tr('No trips in the {range}. Trips show up here once the phone has shared its location while driving or walking somewhere.', { range })}</div>`;
      return html + this._timelineHtml(mergeTimeline(trips, cis), (t) => {
        const from = t.partial ? tr('Earlier') : this._place(t.from, t.t0, rec.geo);
        const to = t.live ? this._moveLabel(pid, t) : this._place(t.to, t.t1, rec.geo);
        return `<button class="trip ${t.live ? 'live' : ''} ${this._trip === t.t0 || (this._followTrail && t.live) ? 'sel' : ''}" data-trip="${t.t0}">
          <div class="tt"><span>${fmtTime(t.t0)} – ${t.live ? tr('now') : fmtTime(t.t1)}</span>${t.live ? `<span class="lv">● ${tr('Live')}</span>` : ''}</div>
          <div class="route"><span>${esc(from)}</span><ha-icon icon="mdi:arrow-right"></ha-icon><span>${esc(to)}</span></div>
          <div class="chips">${t.live ? `<span class="chip follow-go"><ha-icon icon="mdi:crosshairs-gps"></ha-icon>${tr('Tap to see the route so far')}</span>` : ''}<span class="chip"><ha-icon icon="mdi:map-marker-distance"></ha-icon>${dist(t.dist)}</span><span class="chip"><ha-icon icon="mdi:timer-outline"></ha-icon>${fmtDur(t.t1 - t.t0)}</span>${t.avgMph >= 2 ? `<span class="chip"><ha-icon icon="mdi:speedometer"></ha-icon>${tr('avg {speed}', { speed: spd(t.avgMph) + ' ' + spdU() })}</span>` : ''}${t.maxMph >= 5 && spd(t.maxMph) > spd(t.avgMph) ? `<span class="chip"><ha-icon icon="mdi:speedometer-medium"></ha-icon>${tr('top {unit}', { unit: spd(t.maxMph) + ' ' + spdU() })}</span>` : ''}${t.pts.some((p) => p.bf) ? `<span class="chip dim"><ha-icon icon="mdi:signal-off"></ha-icon>${tr('Filled in after no signal')}</span>` : ''}</div>
        </button>`;
      });
    }

    // Trips and check-ins under day headings, newest first. tripRow draws one trip.
    _timelineHtml(items, tripRow) {
      let html = '', day = '';
      for (const item of items) {
        const dl = dayLabel(item.t);
        if (dl !== day) { day = dl; html += `<div class="sec">${esc(dl)}</div>`; }
        html += item.kind === 'checkin' ? this._ciRowHtml(item.ci) : tripRow(item.trip);
      }
      return html;
    }

    /* ---------- driving report (family_locator/driving_report, scored by driving.py) ---------- */
    _openDriving(mid, backPid) {
      this._panel = 'driving';
      this._drv = { mid, back: backPid, w: 3, k: 'drives', r: null, err: null };
      this._drvSel = null;
      this._trip = null;
      this._follow = false;
      this._hass.callWS({ type: 'family_locator/driving_report', member: mid, weeks: 4 })
        .then((r) => { if (this._drv && this._drv.mid === mid) { this._drv.r = r; this._drv.w = r.weeks.length - 1; } })
        .catch((e) => { if (this._drv) this._drv.err = (e && e.message) || 'error'; })
        .finally(() => { this._sig = ''; this._update(); });
      this._refresh(false);
    }

    // A drive from the driving report on the map: its path, start and end, and a marker for every
    // hard brake, rapid acceleration and speeding stretch (tap one to see what it was).
    async _showDrive(t0) {
      const d = this._drv, wk = d && d.r ? d.r.weeks[d.w] : null;
      const dr = wk ? wk.drives.find((x) => x.t0 === t0) : null;
      if (!dr) return;
      const events = (wk.events || []).filter((e) => (e.end || e.tst) >= dr.t0 - 30 && e.tst <= dr.t1 + 5 && e.lat != null);
      const pid = (this._persons || []).find((x) => this._flMemberOf(x) === d.mid) || d.back || this._person;
      const sel = this._drvSel = { t0, t1: dr.t1, dr, events, pts: null, loading: true, open: null, pid };
      this._sig = ''; this._update();
      const mb = this._root.querySelector('.mapbox');
      if (mb) mb.scrollIntoView({ behavior: 'smooth', block: 'start' });
      try {
        const r = await this._trackAll(d.mid, Math.floor(dr.t0 - 60), Math.ceil(dr.t1 + 60));
        const F = r.fields, iT = F.indexOf('tst'), iLa = F.indexOf('lat'), iLo = F.indexOf('lon'), iA = F.indexOf('acc'), iV = F.indexOf('vel');
        const pts = [];
        for (const row of r.points) {
          const t = row[iT];
          if (t < dr.t0 - 60 || t > dr.t1 + 60) continue;
          if (row[iA] != null && row[iA] > 250) continue;
          pts.push({ t: t * 1000, lat: row[iLa], lon: row[iLo], spd: row[iV] != null && row[iV] >= 0 ? row[iV] / 3.6 : null });
        }
        if (pts.length < 2 && dr.from && dr.to) pts.splice(0, pts.length, { t: dr.t0 * 1000, lat: dr.from.lat, lon: dr.from.lon }, { t: dr.t1 * 1000, lat: dr.to.lat, lon: dr.to.lon });
        sel.pts = pts;
        sel.trip = { t0: dr.t0 * 1000, t1: dr.t1 * 1000, pts, from: pts[0], to: pts[pts.length - 1], drive: true };
        snapTrip(sel.trip).then((sn) => { if (sn && sn.coords && this._drvSel === sel) { sel.trip.snap = sn.coords; this._draw(false); } }).catch(() => {});
      } catch (e) {
        sel.err = (e && e.message) || 'error';
      }
      sel.loading = false;
      if (this._drvSel !== sel) return;
      this._sig = ''; this._update();
      this._draw(true);
    }

    _drawDriveEvents() {
      for (const m of this._evMarks || []) m.remove();
      this._evMarks = [];
      if (this._evPop) { this._evPop.remove(); this._evPop = null; }
      const sel = this._panel === 'driving' ? this._drvSel : null;
      if (!sel || !sel.trip || !this._mapReady) return;
      const ml = this._ml, map = this._mapObj;
      if (!this._evHooked) {
        this._evHooked = true;
        map.on('click', () => { const d = this._drvSel; if (d && d.open != null) { d.open = null; this._drawDriveEvents(); } });
      }
      const ICON = { hard_brake: 'mdi:car-brake-alert', rapid_accel: 'mdi:rocket-launch', speeding: 'mdi:speedometer' };
      const NAME = { hard_brake: tr('Hard braking'), rapid_accel: tr('Rapid acceleration'), speeding: tr('Speeding') };
      const unit = (v) => spd(v || 0) + ' ' + spdU();
      sel.events.forEach((e, i) => {
        const el = document.createElement('div');
        el.className = 'evm ' + e.kind + (sel.open === i ? ' on' : '');
        el.innerHTML = `<ha-icon icon="${ICON[e.kind] || 'mdi:alert'}"></ha-icon>`;
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          sel.open = sel.open === i ? null : i;
          this._drawDriveEvents();
        });
        this._evMarks.push(new ml.Marker({ element: el }).setLngLat([e.lon, e.lat]).addTo(map));
        if (sel.open === i) {
          let what;
          if (e.kind === 'speeding') what = `${unit(e.peak_mph)} ${tr('top')} · ${fmtDur((e.seconds || 0) * 1000)}`;
          else what = `${unit(e.mph)} → ${unit(e.to_mph)} ${tr('in')} ${e.seconds || 1} s`;
          const pop = document.createElement('div');
          pop.className = 'evpop';
          pop.innerHTML = `<b class="${e.kind === 'speeding' ? 'o' : 'r'}">${esc(NAME[e.kind] || e.kind)}</b>${esc(what)}<br><span style="opacity:.7">${esc(fmtTime(e.tst * 1000))}</span>`;
          this._evPop = new ml.Marker({ element: pop, anchor: 'center' }).setLngLat([e.lon, e.lat]).addTo(map);
        }
      });
    }

    _drivingHtml() {
      const d = this._drv, m = (this._fl || []).find((x) => x.id === d.mid);
      const name = m ? String(m.name).split(' ')[0] : d.mid;
      let html = `<button class="allback" data-act="drv-back"><ha-icon icon="mdi:chevron-left"></ha-icon>Back</button>`;
      if (d.err) return html + `<div class="empty">Couldn't load the driving report: ${esc(d.err)}</div>`;
      if (!d.r) return html + `<div class="empty">Working out ${esc(name)}'s driving…</div>`;
      const weeks = d.r.weeks, wk = weeks[d.w], prev = weeks[d.w - 1], T = wk.totals;
      const wkLabel = (w, i) => {
        if (i === weeks.length - 1) return 'This week';
        if (i === weeks.length - 2) return 'Last week';
        const f = (s) => new Date(s * 1000).toLocaleDateString([], { month: 'numeric', day: 'numeric' });
        return f(w.start) + '–' + f(w.end - 86400);
      };
      const since = new Date(wk.start * 1000).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
      html += `<div class="tphead"><div class="av sm">${esc(name.slice(0, 1))}</div><div><div class="nm">${esc(name)}'s driving</div>
        <div class="sub">${dist(T.miles)} · ${esc(tr('Top speed'))} ${spd(T.top_mph)} ${spdU()}</div></div></div>
        <div class="dweek"><button class="btn small ghost" data-act="drv-week" data-d="-1" ${d.w === 0 ? 'disabled' : ''}><ha-icon icon="mdi:chevron-left"></ha-icon></button>
          <div><b>${esc(wkLabel(wk, d.w))}</b><div class="sub">${d.w === weeks.length - 1 ? 'Since ' + esc(since) : esc(since) + ' week'}</div></div>
          <button class="btn small ghost" data-act="drv-week" data-d="1" ${d.w === weeks.length - 1 ? 'disabled' : ''}><ha-icon icon="mdi:chevron-right"></ha-icon></button></div>`;
      const tiles = [['drives', 'All drives', 'mdi:steering'], ['speeding', 'Speeding', 'mdi:speedometer'], ['hard_brake', 'Hard braking', 'mdi:car-brake-alert'], ['rapid_accel', 'Rapid accel', 'mdi:rocket-launch']];
      html += '<div class="dtiles">' + tiles.map(([k, lbl, ic]) => {
        const v = T[k], pv = prev ? prev.totals[k] : null;
        const tr = pv == null || pv === v ? '' : `<i class="${v > pv ? 'up' : 'down'}">${v > pv ? '▲' : '▼'}</i>`;
        return `<button class="dtile ${d.k === k ? 'on' : ''}" data-act="drv-metric" data-k="${k}"><ha-icon icon="${ic}"></ha-icon><b>${v}${tr}</b><span>${lbl}</span></button>`;
      }).join('') + '</div>';
      const kname = { drives: '# of drives', speeding: 'Speeding events', hard_brake: 'Hard braking events', rapid_accel: 'Rapid acceleration events' }[d.k];
      const max = Math.max(1, ...weeks.map((w) => w.totals[d.k]));
      html += `<div class="sec">${kname}</div><div class="dchart">` + weeks.map((w, i) =>
        `<button class="dbar ${i === d.w ? 'on' : ''}" data-act="drv-week" data-d="${i - d.w}"><b>${w.totals[d.k]}</b><div style="height:${Math.round((w.totals[d.k] / max) * 70) + 3}px"></div><span>${esc(wkLabel(w, i))}</span></button>`
      ).join('') + '</div>';
      html += `<div class="hint">Speeding = ${spd(d.r.speeding_mph)} ${spdU()} or faster for 10+ seconds (set in ⋮ → Settings). Braking and acceleration come from the phone's GPS speed, so they're most complete on drives tracked live. Life360's “distracted driving” needs phone-use data OwnTracks doesn't have.</div>`;
      if (!wk.drives.length) return html + '<div class="empty">No drives this week.</div>';
      let day = '', lookups = 0;
      const place = (named, pt) => {
        if (named) return named;
        const g = geoCached(pt.lat, pt.lon);
        if (g) return g.name || g.road || g.short || g.addr;
        if (g === undefined && lookups++ < 3) reverseGeo(pt.lat, pt.lon).then((v) => { if (v) { this._sig = ''; this._update(); } });
        return 'Somewhere';
      };
      const badge = { speeding: ['mdi:speedometer', 'speeding'], hard_brake: ['mdi:car-brake-alert', 'hard brake'], rapid_accel: ['mdi:rocket-launch', 'rapid accel'] };
      // A tile other than "All drives" also filters the list: only drives with that kind of event.
      const want = d.k !== 'drives' ? d.k : null;
      const list = [...wk.drives].reverse().filter((dr) => !want || ((dr.events || {})[want] || 0) > 0);
      if (want) {
        const what = { speeding: tr('speeding'), hard_brake: tr('hard braking'), rapid_accel: tr('rapid acceleration') }[want];
        html += `<div class="dfilter"><span>${list.length
          ? esc(tr(list.length === 1 ? 'Showing the 1 drive with {what}' : 'Showing the {n} drives with {what}', { n: list.length, what }))
          : esc(tr('No drives with {what} this week.', { what }))}</span><button class="btn small ghost" data-act="drv-metric" data-k="drives">${tr('Show all drives')}</button></div>`;
      }
      for (const dr of list) {
        const dl = dayLabel(dr.t0 * 1000);
        if (dl !== day) { day = dl; html += `<div class="sec">${esc(dl)}</div>`; }
        const ev = Object.entries(dr.events || {}).filter(([, n]) => n).map(([k, n]) => `<span class="chip bad ${k === want ? 'hl' : ''}"><ha-icon icon="${badge[k][0]}"></ha-icon>${n} ${badge[k][1]}</span>`).join('');
        const peak = wk.events.filter((e) => e.kind === 'speeding' && e.tst >= dr.t0 - 30 && e.tst <= dr.t1 + 5).map((e) => e.peak_mph);
        const on = this._drvSel && this._drvSel.t0 === dr.t0;
        html += `<button class="trip drv ${on ? 'sel' : ''}" data-act="drv-trip" data-t0="${dr.t0}"><div class="tt"><span>${fmtTime(dr.t0 * 1000)} – ${fmtTime(dr.t1 * 1000)}</span><span class="go"><ha-icon icon="mdi:map-search-outline"></ha-icon>${on ? (this._drvSel.loading ? tr('Loading…') : tr('On the map')) : tr('See on map')}</span></div>
          <div class="route"><span>${esc(place(dr.from_place, dr.from))}</span><ha-icon icon="mdi:arrow-right"></ha-icon><span>${esc(place(dr.to_place, dr.to))}</span></div>
          <div class="chips"><span class="chip"><ha-icon icon="mdi:map-marker-distance"></ha-icon>${dist(dr.miles)}</span><span class="chip"><ha-icon icon="mdi:timer-outline"></ha-icon>${fmtDur(dr.minutes * 60e3)}</span><span class="chip ${peak.length ? 'bad' : ''}"><ha-icon icon="mdi:speedometer"></ha-icon>${esc(tr('top {speed}', { speed: spd(dr.top_mph) + ' ' + spdU() }))}</span>${ev}</div>${on && !this._drvSel.loading && this._drvSel.events.length ? `<div class="sub" style="margin-top:8px">${tr('Tap a marker on the map to see what happened there.')}</div>` : ''}${on && !this._drvSel.loading && this._drvSel.err ? `<div class="sub" style="margin-top:8px">${esc(tr("Couldn't load this drive: {err}", { err: this._drvSel.err }))}</div>` : ''}</button>`;
      }
      return html;
    }

    _renderFollow(tc) {
      const h = this._hass, pid = this._person, s = h.states[pid], a = s.attributes;
      const close = `<button class="tclose" title="${esc(tr('Stop following'))}"><ha-icon icon="mdi:close"></ha-icon></button>`;
      if (a.latitude == null) { tc.innerHTML = close + `<div class="sub">${tr('Waiting for this phone to share its location…')}</div>`; tc.classList.add('show'); return; }
      const trk = this._trk(pid);
      const st = (trk && h.states[trk]) || s;
      let mph = null;
      const sms = this._speedNowMs(pid);
      if (sms != null) mph = sms * 2.23694;
      const fresh = Date.now() - new Date(seenAt(st)).getTime() < 5 * 60e3;
      const rec = this._hist[pid];
      const live = rec && rec.trips ? rec.trips.find((t) => t.live) : null;
      const mo = this._motion(pid);   // holds through stop-and-go traffic, also while the phone is quiet in a queue
      const now = mo === 'drive_stopped' ? 'drive' : fresh ? this._moveNow(pid, live) : null;
      const moving = now === 'drive' || now === 'walk';
      const modeK = mo === 'drive_stopped' ? 'drive_stopped' : moving ? now : 'stop';
      if (mo === 'drive_stopped') mph = 0;
      const mode = tr({ drive: 'Driving', walk: 'Walking', stop: 'Stopped', drive_stopped: 'Driving (stopped)' }[modeK]);
      const icon = modeK.startsWith('drive') ? 'mdi:car' : modeK === 'walk' ? 'mdi:walk' : 'mdi:map-marker';
      const lat = +a.latitude, lon = +a.longitude;
      const zone = s.state !== 'not_home' && s.state !== 'unknown' ? placeName(s.state) : null;
      const g = geoCached(lat, lon);
      const last = this._fgLast;
      const farFromLast = !last || miles(lat, lon, last.lat, last.lon) > 0.2;
      if (g === undefined && (!moving || (farFromLast && (!last || Date.now() - last.at > 30000)))) {
        this._fgLast = { lat, lon, at: Date.now(), label: last ? last.label : null };
        reverseGeo(lat, lon).then((v) => {
          if (!v) return;
          if (this._fgLast) this._fgLast.label = v;
          this._sig = '';
          this._update();
        });
      } else if (g) {
        this._fgLast = { lat, lon, at: Date.now(), label: g };
      }
      const lbl = g || (this._fgLast && this._fgLast.label);
      let where;
      if (zone) where = `<b>${esc(zone)}</b>${lbl && lbl.addr ? `<div class="sub">${esc(lbl.addr)}</div>` : ''}`;
      else if (lbl && moving) where = tr('Near {place}', { place: esc(lbl.road || lbl.addr || lbl.short) });
      else if (lbl && lbl.name) where = `<b>${esc(lbl.name)}</b><div class="sub">${esc(lbl.addr)}</div>`;
      else if (lbl) where = `<b>${esc(lbl.addr || lbl.short)}</b>`;
      else where = tr('Looking up address…');
      tc.innerHTML = `${close}<div class="follow">
          <div class="spd"><b>${moving ? spd(mph) : 0}</b><span>${spdU()}</span></div>
          <div class="fi"><div class="mode ${moving ? '' : 'stopped'}"><ha-icon icon="${icon}"></ha-icon>${esc(mode)}</div>
          <div class="where">${where}</div>
          <div class="sub">${FL_STATUS[st.attributes.status] ? esc(FL_STATUS[st.attributes.status]) + ' · ' + tr('last seen {ago}', { ago: ago(seenAt(st)) }) : tr('Updated {ago}', { ago: ago(seenAt(st)) })}</div></div>
        </div>`;
      tc.classList.add('show');
    }

    // How someone is moving right now, from the phone's own latest speed. The people list, the pins and the
    // live view all use this, so they always agree. null when the tracker gives no speed.
    // Current speed in m/s: the tracker's own speed where it's known to be m/s (Family Locator, the Home
    // Assistant app), otherwise worked out from its last two positions, so other trackers (Traccar, GPS
    // Logger, a car...) don't sit at 0 and "Stopped" while they drive (#47).
    _speedNowMs(pid) {
      const h = this._hass, trk = this._trk(pid);
      const v = speedMs(h, trk || pid);
      if (v != null) return v;
      const st = (trk && h.states[trk]) || h.states[pid];
      if (!st || st.attributes.latitude == null) return null;
      const p = { t: new Date(st.last_updated).getTime(), lat: +st.attributes.latitude, lon: +st.attributes.longitude };
      const all = this._posBuf || (this._posBuf = {});
      const buf = all[pid] || (all[pid] = []);
      const q = buf[buf.length - 1];
      if (!q || (p.t > q.t && (q.lat !== p.lat || q.lon !== p.lon))) { buf.push(p); if (buf.length > 4) buf.shift(); }
      let a, b;
      if (buf.length >= 2) { a = buf[buf.length - 2]; b = buf[buf.length - 1]; }
      else {
        const ps = this._hist[pid] && this._hist[pid].pts;
        if (ps && ps.length >= 2) { a = ps[ps.length - 2]; b = ps[ps.length - 1]; }
      }
      if (!a || !b) return null;
      if (Date.now() - b.t > 3 * 60e3) return 0;      // no new position for 3 minutes: not moving
      const dt = (b.t - a.t) / 1000;
      if (dt < 3 || dt > 300) return null;
      return (mi(a, b) * 1609.344) / dt;
    }

    // drive, drive_stopped, walk or stop right now, with stop-and-go traffic kept as driving.
    // Family Locator's tracker carries the server's answer (movement.py); other trackers are worked out
    // here from their recent points with the same rules.
    _motion(pid) {
      const h = this._hass, trk = this._trk(pid);
      const st = (trk && h.states[trk]) || h.states[pid];
      if (!st) return null;
      const age = (Date.now() - new Date(seenAt(st)).getTime()) / 1000;
      const m = st.attributes.motion;
      if (st.attributes.member_id && m !== undefined) {
        if (m === 'drive' || m === 'drive_stopped') return age > MV.HOLD_ROAD ? 'stop' : m === 'drive' && age > 120 ? 'drive_stopped' : m;
        if (m === 'walk') return age > 300 ? 'stop' : 'walk';
        return m || null;
      }
      this._speedNowMs(pid);   // keeps this person's recent positions (_posBuf) up to date
      const now = Date.now(), from = now - 20 * 60e3;
      const hist = ((this._hist[pid] && this._hist[pid].pts) || []).filter((p) => p.t >= from);
      const live = ((this._posBuf && this._posBuf[pid]) || []).filter((p) => p.t >= from && (!hist.length || p.t > hist[hist.length - 1].t));
      const pts = hist.concat(live.map((p) => ({ t: p.t, lat: p.lat, lon: p.lon, spd: null })));
      const sms = speedMs(h, trk || pid);
      if (pts.length && sms != null) pts[pts.length - 1] = { ...pts[pts.length - 1], spd: sms };
      return motionNow(pts, now);
    }

    _moveNow(pid, t) {
      const m = this._motion(pid);
      if (m == null) return null;
      return m === 'drive_stopped' ? 'drive' : m;
    }

    _moveLabel(pid, t, noStopped) {
      const k = this._moveKind(pid, t);
      return tr({ drive: 'Driving', walk: 'Walking', drive_stopped: noStopped ? 'Driving' : 'Driving (stopped)' }[k]);
    }

    _moveKind(pid, t) {
      const trk = this._trk(pid);
      const st = trk ? this._hass.states[trk] : null;
      let mph = null;
      const sms = st ? speedMs(this._hass, trk) : null;
      if (sms != null && Date.now() - new Date(seenAt(st)).getTime() < 5 * 60e3) mph = sms * 2.23694;
      const mo = this._motion(pid);
      if (mo === 'drive_stopped') return 'drive_stopped';
      const now = this._moveNow(pid, t);
      if (now === 'drive' || now === 'walk') return now;
      const drivingTrip = t.maxMph >= 15;
      if (drivingTrip) return mph != null ? 'drive_stopped' : 'drive';
      return 'walk';
    }

    _renderTripCard() {
      const tc = this._root.querySelector('.tripcard');
      if (this._follow && this._person) { this._renderFollow(tc); return; }
      const t = this._selTrip();
      if (!t) { tc.classList.remove('show'); tc.innerHTML = ''; return; }
      const rec = this._hist[this._person];
      const from = t.partial ? tr('Earlier') : this._place(t.from, t.t0, rec.geo);
      const to = t.live ? this._moveLabel(this._person, t) : this._place(t.to, t.t1, rec.geo);
      tc.innerHTML = `<button class="tclose" title="${esc(tr('Close trip'))}"><ha-icon icon="mdi:close"></ha-icon></button>
        <div class="route big"><span class="dot a"></span><span>${esc(from)}</span><ha-icon icon="mdi:arrow-right"></ha-icon><span class="dot b"></span><span>${esc(to)}</span></div>
        <div class="sub">${esc(dayLabel(t.t0))} · ${fmtTime(t.t0)} – ${t.live ? tr('now') : fmtTime(t.t1)}</div>
        <div class="stats"><div><b>${distNum(t.dist).toFixed(1)}</b><span>${U.metric ? 'km' : tr('miles')}</span></div><div><b>${fmtDur(t.t1 - t.t0)}</b><span>${tr('time')}</span></div><div><b>${spd(t.avgMph)}</b><span>${tr('avg {unit}', { unit: spdU() })}</span></div><div><b>${t.maxMph ? spd(t.maxMph) : '–'}</b><span>${tr('top {unit}', { unit: spdU() })}</span></div></div>`;
      tc.classList.add('show');
      this._playUi();
    }
  }

  if (!customElements.get('people-map-card')) customElements.define('people-map-card', PeopleMapCard);
  window.customCards = window.customCards || [];
  window.customCards.push(
    { type: 'people-map-card', name: 'Family Locator', description: 'Private family locator: live map, trips, alerts, crash check and phone setup links' }
  );
})();
