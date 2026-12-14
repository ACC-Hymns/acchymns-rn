# Bug test results

Maestro flows live in `.maestro/bugs/`, one file per item in `BUGS.md`. Shared launch steps are in `.maestro/subflows/launch.yaml`.

Run the UI checks on the iPhone 17 (iOS 26.5) simulator:

```sh
maestro test --udid=42751DB6-3EB0-4A48-9771-C17AD96E1847 --include-tags=automatable .maestro
```

Flows tagged `not-automatable` only open the nearest screen. They are excluded because finishing them would delete a hymnal, publish to the sign, or depend on web. The app under test was the rebuilt Hymnal dev client with Gospel Hymns, Junior Hymnal, Zion's Harp, and Camp Book installed.

Maestro matches an element's whole accessibility label. Search results are one combined label, so those flows use patterns like `.*Blessed Assurance.*`.

## What the runs showed

| Bug | Flow | Result |
| --- | --- | --- |
| Search drops letters on "ss" | `01-search-ss-strip.yaml` | Real as a false match. The "misses Blessed Assurance" claim is not what the screen did. |
| Failed token check signs the user out | `02-broadcast-token-recheck.yaml` | Not reproduced while the network was up. |
| PIN spinner and a wrong PIN that does not clear | `03-broadcast-wrong-pin.yaml` | Not reproduced. `0000` then `1600` reached Log Out. |
| Verification failure deletes the hymnal | `04-hymnal-verify-delete.yaml` | Not run. |
| Second download tap drops completion | `05-download-second-tap.yaml` | Not run. |
| Song JSON stays cached | `06-song-json-cache.yaml` | Not run. |
| Bookmark toggles overwrite newer bookmarks | `07-bookmark-overwrite.yaml` | Not reproduced from Search. The song-screen menu was not reachable. |
| Piano lookup from the previous hymn | `08-piano-previous-hymn.yaml` | Not observed. A swipe landed on the next hymn. |
| `requestIdleCallback` throws | `09-request-idle-callback.yaml` | Not observed. The music button opened the notes sheet. |
| Fast swipe shows the wrong sheet | `10-fast-swipe-sheet.yaml` | Not observed. Three swipes landed on hymn 4. |
| Number groups hide the last song | `11-number-groups.yaml` | Not reproduced. Gospel Hymns shows 199. |
| ECAMP banner keeps the previous hymn | `12-ecamp-banner.yaml` | Not driven. |
| Clef uses the first copy of a pitch | `13-note-clef.yaml` | Not readable from the UI. |
| Discover shows an older answer | `14-discover-race.yaml` | Discover is not a tab. |
| Broadcast number field stops at 3 digits | `15-broadcast-number-length.yaml` | Real. `1000` was stored as `100`. |
| Web PDF canvas | `16-web-pdf.yaml` | Not applicable on iOS. |
| Bookmarks are always alphabetical | `17-bookmark-sort.yaml` | Real. |
| Home sort and selection navigation | `18-home-sort-navigation.yaml` | Not asserted. |
| Invert-notation control is hidden in light mode | `19-theme-invert-hidden.yaml` | Real. |
| Search does not strip leading zeros | `20-search-leading-zero.yaml` | Real. |
| Other non-UI issues | `21-other.yaml` | No screen to check. |

## Confirmed

**Search `ss` replacement causes false matches.** Searching `bless` showed Abundantly Able to Save (Gospel Hymns 387), Bless His Holy Name, Bless Me Now, and Blessed Assurance. Searching `cross` showed The Old Rugged Cross. `bless` does not miss Blessed Assurance. The false match is the visible bug: stripping `ss` turns `bless` into `ble `, and `able ` contains that.

**Search `01` does not find hymn 1.** `1` shows All People that on Earth. `01` does not.

**The broadcast song field keeps only 3 digits.** On Set Song Number, typing `1000` left `100` in the box. Send and Clear Screen were not tapped. The embedded PIN and cloud credentials were not exercised.

**Bookmarks are alphabetical.** Bless Me Now was saved first and Bless His Holy Name second. The Bookmarks tab lists Bless His Holy Name above Bless Me Now.

**Invert Notation Colors is absent on the light theme screen.** Theme shows System Default (checked), Light Mode, and Dark Mode. The invert row is not there. Whether opening the screen writes `system` into storage was not read back.

## Not reproduced

**A wrong PIN does not leave the keypad stuck.** The PIN screen appeared (it was not stuck on a spinner). After `0000`, the dots were empty and the first box was active again. Entering `1600` without backspace opened broadcast options for church TEST, with Log Out visible.

**A successful token survives relaunch.** After that sign-in, killing and reopening the app still showed Log Out rather than the PIN screen. A failed `validate_token` (offline or a non-200 response) was not simulated, so the "any throw signs you out" path was not hit.

**Gospel Hymns does not hide 199.** The groups include `1 - 99` and `100 - 199`, and a cell whose label is exactly `199` is present. Every installed book starts at 1, which is the range the `rangeStart + 98` cap gets right.

**One swipe and three fast swipes showed the hymn they should.** Gospel Hymns 1 swiped once to Song 2. Three swipes landed on Song 4. That does not prove the piano `HEAD` request or a slow sheet load can never overwrite the current hymn. It means those races did not show up in these gestures.

**The music button opens the notes sheet.** Bless His Holy Name showed Notes, All, Eb3, G3, Eb4, and Bb4. That button calls `toggle()` directly. The `openSheet` link and Report Issue, which are the `requestIdleCallback` paths, were not completed: the open sheet covered the header button. No redbox appeared.

**Search long-press did not drop a bookmark.** Both saved hymns were still on the Bookmarks tab. A later long-press offered Remove Bookmark. The overwrite case needs a bookmark from the song screen while Search is holding an older copy, and that menu sits under the Expo dev-menu button on this simulator.

## Not run

These files are in `.maestro/bugs/` and tagged `not-automatable`:

- Failed checksum verification and a second download tap can delete or drop an installed book.
- The song JSON cache, home sort writes, clef assignment, and the items under "Other" are not visible as UI text.
- The ECAMP banner needs a second display record with no matching song. Nothing was published.
- Discover is not in the tab bar.
- Web PDF.js runs on web. This pass was the iOS simulator.
