# Bugs and design issues

Review of the app source, excluding `ios/` and `android/`. Items are ordered by how likely they are to affect users. Line numbers refer to the current tree.

## High

### Search drops letters whenever a word contains "ss"

`scripts/songSearch.ts` (`stripSearchText`) replaces `/s{2,}/g` with a space before lowercasing. That matches runs of the letter s, not whitespace. Both the index and the query go through it, and `scripts/__tests__/songSearch-test.ts` currently locks the behavior in (`"blesssing"` becomes `"ble ing"`).

Practical effect: a query and a title that share a stem no longer match once the run of s's is a different length.

- `"bless"` becomes `"ble "` (trailing space).
- `"Blessed"` / `"Blessing"` become `"ble ed"` / `"ble ing"`.
- `"ble "` is not a substring of either, so searching "bless" misses "Blessed Assurance", "Blessing", "Cross", "Passion", "Assembly", and similar titles.

The same helper is used by Search and Bookmarks. Whitespace is also never collapsed, so a double space in one string fails to match a single space in the other.

### A failed token check permanently signs the user out of broadcast

`scripts/preferences.ts` (`loadPreferences`) calls `validate_token` on launch. Any thrown error, including offline or a Lambda timeout, sets `broadcastingToken` to `null`. `hooks/usePreferences.ts` then writes preferences as soon as loading finishes, and a null token removes the key from AsyncStorage.

A transient network failure logs the user out until they enter the PIN again. `broadcastingChurch` is left in place, so the stored church and token can also disagree. Axios throws on non-2xx (`scripts/broadcast.ts`), so an HTTP error from the Lambda takes this path too.

### Broadcast PIN screen can get stuck on the spinner, and a wrong PIN does not shake

`app/(main)/(tabs)/(settings)/broadcast.tsx`:

- Loading starts as `true` and is only cleared when there is no stored token.
- Re-validating a stored token has no `catch`. A network error leaves the spinner up.
- A non-200 response calls `signout()` and also leaves `loading` true, so the keypad never appears.
- `login()` has no `catch` either. Because Axios rejects non-2xx responses, a wrong PIN rejects before the shake animation and before the PIN is cleared. The dots stay filled and nothing visible happens.

### Failed hymnal verification offers to delete the installed book

`components/HymnalPackageRow.tsx` (`handlePress`). Checksum verification in `scripts/hymnals.ts` (`downloadHymnal`) runs before unzip, so a bad download does not replace the installed folder. The failure alert still treats OK as "delete this hymnal" and styles Ignore as the destructive action. Confirming a failed update deletes the good local copy.

### A second tap during download drops the install-completion handler

`downloadHymnal` returns immediately when `downloadingBooks` already contains the id, and it does not call `onFinish`. `HymnalPackageRow` treats that as failure and calls `unregisterHymnalInstallCompletion`. The in-flight download can still unzip and save the digest, then find no handler, so `completeHymnalPackage` never reloads `BOOK_DATA`. The new hymnal does not show up until the next cold start. The busy check is React state (`progress`), which updates after the synchronous set, so two quick taps both enter `handlePress`.

### Song JSON stays cached after delete or a non-update reinstall

`scripts/hymnals.ts` keeps file contents in a module-level `fileCache` and returns them without checking that the file is still current. `clearCache()` runs only when `isUpdate` is true. `removeHymnal` does not clear the cache.

Delete, then download again (or overwrite without the update flag), and `getSongData` / `getBookIndex` can serve the previous `songs.json` or `index.json` for the rest of the session. React Query invalidation does not help, because the query function reads this cache.

### Bookmark toggles can overwrite newer bookmarks

Search (`app/(main)/(tabs)/search.tsx`) loads bookmarks once on mount and never refreshes them. The display menu (`hooks/useDisplayMoreMenu.ts`) loads them when the song changes. Both save the whole array from that snapshot.

Example: Search is mounted with `[A]`. The user bookmarks `B` from the song screen. Back on Search, toggling `C` writes `[A, C]` and drops `B`. The bookmarks tab reloads on focus, but Search and the display menu do not.

### Piano lookup from the previous hymn can take over the player

`app/(main)/display/[id]/[number]/index.tsx` fires a `HEAD` request inside `useFocusEffect` and does not ignore the result when the effect cleans up. Swiping to the next hymn does not abort the previous request. When it resolves it can:

- set `hasPiano` for the hymn now on screen, even if that hymn has no recording
- call `TrackPlayer.setMediaItem` with the previous hymn's URL, title, and artwork

Every focused hymn also pays for a network `HEAD` before playback can be prepared.

### Opening the piano sheet from the tab-bar player can throw

`requestIdleCallback` is used with no polyfill in:

- `app/(main)/display/[id]/[number]/index.tsx` (open the music sheet from `openSheet` / `openPiano`)
- `hooks/useDisplayMoreMenu.ts` and `components/DisplayMoreMenu.tsx` (open Report Issue after the menu closes)

React Native does not provide `requestIdleCallback`. Those calls throw `ReferenceError`, so the "now playing" accessory's piano shortcut and the report-issue path fail before the sheet or prompt opens.

### Sheet music for a fast swipe can land on the wrong hymn

`hooks/useSongDocument.ts` starts `resolveSongDocument` with no generation token. A slower load for hymn N can finish after hymn N+1 and call `setSource` with N's file. An early return (missing book, songs, or id) also leaves the previous `source` on screen instead of clearing it.

## Medium

### Number groups hide the last song when the first group does not start at 1

`app/(main)/(tabs)/(home)/selection/[id].tsx`. The grouped keypad caps the first section at `rangeStart + 98` and every later section at `rangeStart + 99`. That cap is correct only for the 1–99 bucket (`1 + 98 = 99`). If the first real group starts at 100, 200, and so on, the last number in that hundred is omitted (199, 299, …) and the header shows a short range such as "100–198".

`parseInt` without a radix also drops song ids that do not start with a digit, so those entries exist in the legacy list and disappear in the grouped list. `onScroll` calls `navigation.setOptions` on every scroll event.

The grouped and topical modes render a `FlatList` inside a `FlatList`. React Native warns on nested virtualized lists, and the inner lists do not window their rows. The same nesting is in Search, where recent-search history is a `FlatList` in the outer list header.

### ECAMP banner can show the previous hymn, and the MQTT client can outlive its subscriber

`hooks/useEcampDisplayState.ts`. When the new display record has no matching book or song, the effect returns without clearing `songs` / `songNumber`. The banner keeps the previous title.

`scripts/ecampDisplaySubscription.ts`. `startEcampDisplaySubscription` increments `subscriberCount` before `connectClient` assigns `client`. If the only subscriber unmounts during `ensureIotIdentityPolicyAttached` or signing, `disconnectClient` runs while `client` is still null and does nothing. The socket is then stored and left connected with zero listeners.

`subscribeEcampDisplayState` is a separate effect from `startEcampDisplaySubscription`. The state listener can be removed while the connect started by the other effect is still in flight.

### Note clef and playback use the first copy of a pitch

`components/display/DisplayMusicSheet.tsx` (`getClef`, `playNote`) uses `songNotes.indexOf(note)` rather than the voice index. After the list is reversed in `useSongDocument`, the intended split is "first two voices bass, the rest treble". Repeated pitch strings all inherit the clef and the player of the first occurrence, so a soprano note that matches a bass note is drawn and played as bass.

The note-player effect releases the same `AudioPlayer`s in the cleanup and again in the cancelled branch of the async setup. `playAllNotes` has no cancel flag, so it keeps scheduling notes after the sheet has moved to another hymn and released those players.

### Discover can show an older answer and wipes the prompt before it succeeds

`app/(main)/(tabs)/discover.tsx` (`sendPrompt`) has no request id. A slow response for prompt A can arrive after prompt B and replace B's results. `setPrompt('')` runs before `response.ok` is checked, so a failed request also clears what the user typed.

The Discover API key is `EXPO_PUBLIC_ACCHYMNS_KEY`, so it ships in the client.

### Broadcast authorization lives entirely in the app

`constants/broadcastAuth.ts` hardcodes the ECAMP PIN (`ECAMP_HYMNSIGN_PIN`). `scripts/broadcast.ts` and `scripts/iotCredentials.ts` use an unauthenticated Cognito identity pool embedded in the client. `scripts/iotIdentityPolicy.ts` attaches `HymnSignAppPublish` from the device. `scripts/broadcast.ts` `scan()` can read the whole `ACCHYMNS_DISPLAY_DATA` table; nothing in the UI calls it, but the client still has the call.

The PIN check and the Lambda token check only decide what the UI will do. Writes to DynamoDB and IoT use the identity-pool credentials already in the binary. Anyone with the app can recover the PIN and the pool id.

`app/(main)/display/[id]/[number]/broadcast.tsx` calls `router.back()` after `publishFromContext` even when publish reported errors, so the failure alert is easy to miss and the verse selection is discarded. The alternate song field is `maxLength={3}`, so a number above 999 cannot be entered.

### Web PDF rendering depends on a CDN and allocates very large canvases

Native PDFs use `ExpoPdfSheetMusicViewer`. On web, `scripts/song-document.ts` still builds an HTML document that loads PDF.js 3.4.120 from cdnjs. Offline web cannot render those hymnals. Each page is rasterized at `devicePixelRatio * 2`, and the `resize` listener clears the viewer and renders every page again with no debounce and no cancel of the in-flight render. Image hymns are inlined as base64 inside the HTML string, which doubles their memory cost in the WebView.

### Hymnal file cache and search index do more work than they need to

- `hooks/useSongSearchIndex.ts` loads each hymnal's `songs.json` one after another. The books are independent and can be fetched together.
- `fileCache` in `scripts/hymnals.ts` retains every songs/index file read for the session, with no size limit.
- `getBookIndex` does not check that `index.json` exists. A book flagged `indexAvailable` with a missing file throws instead of returning an empty index.
- Search's `activeHymnals` array is a new filter result every render and is a `useMemo` dependency, so the filtered list is rebuilt every render.
- Alphabetical sort in the selection screen runs a punctuation replace inside the comparator, twice per comparison, during render, with no memo.
- `app/(main)/(tabs)/bookmarks.tsx` imports `padStart` from `pdf-lib` and does not use it. That pulls the PDF library into the bookmarks screen.
- Many screens call `StyleSheet.create` via `makeStyles(...)` on every render.

Bookmarks are also passed through `sortSongsByTitle`, so the list is always alphabetical. Saving a hymn does not keep it at the top or in the order it was saved.

## Lower

### Home sort effect and selection navigation

`app/(main)/(tabs)/(home)/index.tsx` reconciles sort order in an effect that depends on `sortOrder` and then sets it. The equality check stops a loop, but every book-list change still writes AsyncStorage even when the user has not reordered anything.

Numerical selection uses `router.navigate` with no in-flight guard. Alphabetical and topical selection use a 400ms `isNavigating` timeout, so a slow navigation can be tapped twice and a fast one is blocked longer than necessary. `hooks/useRouterPushOnce.ts` exists for this and is not used here.

`SelectionScreen` wraps itself in another `GestureHandlerRootView` even though the root layout already provides one. Nested roots break gesture negotiation.

### Theme screen writes a preference on mount

`app/(main)/(tabs)/(settings)/theme.tsx` initializes from `themeOverride ?? 'system'` and an effect calls `setThemeOverride(selectedTheme)` whenever that state changes, including the first commit. Opening the screen persists `'system'` when the stored value was `null`. The header back-button effect has an empty dependency list, so its icon color stays on the theme from the first render.

Invert-sheet-music is only rendered while the resolved theme is dark, so it cannot be changed while the app is in light mode.

### ECAMP song matching is stricter in some paths than others

`scripts/ecampDisplay.ts` `normalizeSongNumber` strips leading zeros. Search compares `song.number == query` after `stripSearchText`, which does not strip zeros, so `"1"` does not match a stored `"01"`. Broadcast's alternate number field does use `findSongNumberInList`.

### Other

- `scripts/hash.ts` (`hashFolder`) looks signatures up by file name only, so two files with the same name in different folders collide. It also never fails when a signed file is missing from disk. Nothing else in the app calls it.
- `scripts/hymnals.ts` leaves the "delete corrupt book folder" path commented out, so a hymnal directory with an unreadable `summary.json` stays on disk and is skipped forever.
- `app/(main)/(tabs)/search.tsx` keeps an `isNavigating` state that is only ever set back to `false`.
- `app/_layout.tsx` still mounts `PostHogProvider` when `EXPO_PUBLIC_POSTHOG_KEY` is missing.
- `global.Buffer`, `global.process`, `global.btoa`, and `global.atob` are overwritten at import time in `app/_layout.tsx`.
