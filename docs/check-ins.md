# Check-ins

A check-in tells the family where you are: "Sam checked in at Grandma's." Handy when you get somewhere safely, or to say where you are when it isn't one of your saved places.

## Checking in

1. Open the map and tap **Check in** (above the People list, or on your own trips page).
2. **Where are you?** starts with the place you're at, or the street address. Change it to anything you like, such as "Grandma's" or "Football".
3. Tap **Check in**.

If your location is more than 15 minutes old, the box starts empty and you type where you are. That way nobody is told you're somewhere you left hours ago.

Admins also see **Save as a place**. It saves the spot as a Home Assistant zone with the name you typed. A saved place is shared with the whole family and sent to everyone's phones, like any other saved place. It's greyed out when the name is the place you're already at, or another saved place's name, so you don't get two of the same place. Type a new name to save a smaller place inside a big one.

You can only check yourself in. An admin can't check in for someone else, so "Sam checked in" always means Sam did.

## Getting check-ins

Check-ins only go to people who ask for them:

1. Tap **⋮ → Settings**.
2. Under **Get check-ins**, turn on the phones you want them on.

The notification uses the person's name from Home Assistant (or the name in Family Locator if they have no Home Assistant person). Tapping it opens the map on the person who checked in. It opens on the dashboard where you turned on **Get check-ins**. You only get check-ins from people your login is allowed to see. To stop, switch your phones off again. If a phone you'd switched on isn't listed any more (you removed the Home Assistant app or renamed the phone), tap **Stop getting check-ins**.

## A Check in button on your dashboard

Family Locator doesn't need to know who's who for this: a button checks in whoever presses it.

- **Quick check-in** (no typing): a button that runs the **Check in** action.

  ```yaml
  type: button
  name: Check in
  icon: mdi:map-marker-check-outline
  tap_action:
    action: perform-action
    perform_action: family_locator.check_in
  ```

  Add `data: { place: "School" }` to always use the same place. With no place it uses the saved place you're at. If your location is old, it asks you to open **Check in** and type where you are.

- **Check in with the box**: a button that opens the map with `?checkin=1` added to its address, for example `navigate_path: /family-locator/0?checkin=1`.

## History

Check-ins show in a person's trips list, between their trips, for anyone allowed to see that person's trips. They're kept as long as the location history (90 days unless you changed it in Family Locator's options).

## For automations

Every check-in fires a `family_locator_check_in` event with `id`, `member`, `name` and `place`. No coordinates are included.

## Where a check-in's place goes

- Family Locator's own database, for as long as location history is kept.
- The `family_locator_check_in` event. Home Assistant's recorder and automation traces keep events for their own time.
- The notifications, which pass through Google's or Apple's push service and stay in each phone's notification list.
- A place saved with **Save as a place** becomes a normal Home Assistant zone. It's sent to the family's OwnTracks phones and stays until you delete it.

## Good to know

- Tapping **Check in** twice can send two check-ins.
- A check-in uses the last location Family Locator has for you. If your phone hasn't reported for a while, type where you are.
- Going back to a version without check-ins forgets who turned on **Get check-ins**. Past check-ins stay in the history.
- Someone added with the same name as a person who was removed with their history kept gets a new id, so they don't see that history. Once the old history has expired, the id can be used again.
