# State set from effects

Every `useEffect` / `useLayoutEffect` in the app source (excluding `ios/` and `android/`) was read. This file lists the ones that call a React state setter, either directly or by handing the setter to a subscription.

An effect runs after paint. If it then calls `setState`, React paints again. That second paint is the problem when the next value was already knowable from props, state, or context during the first render: the screen flashes the stale value, and any other effect that depends on the new state runs as a second step. React's own guidance is to compute that value while rendering, and to use an effect only to talk to something outside React (a subscription, a timer, storage, the network, a native player).

Two replacements cover most of the list:

- **Derive it.** `const value = f(props, state)` during render. No effect, no extra paint.
- **Store it outside React and read it with `useSyncExternalStore` or `useQuery`.** The app already uses React Query for hymnals and song JSON (`hooks/useSongData.ts`, `hooks/useSongListData.ts`). The same cache should own the other async reads. `useSyncExternalStore` is the replacement for `useState` + `subscribe` + `useEffect`.

Adjusting state *during* render is the supported way to reset a piece of state when an id changes. Remounting with `key` does the same thing when the whole subtree should start over.

Effects that never touch React state (navigation redirects, Reanimated shared values, `Animated` loops, PostHog identify, TrackPlayer setup, header `setOptions`) are listed at the bottom and are not problems of this kind.

---

## Derived state copied into `useState`

These effects exist only to keep a state variable equal to something the render already has. Delete the state and the effect.

### Bookmark flag is recomputed after song data arrives

`hooks/useDisplayMoreMenu.ts` lines 81–88. `setIsBookmarked` from `existingBookmarks`, `bookId`, and `songId`.

The effect also waits on `songData`, which the flag does not use. The menu stays "not bookmarked" for an extra frame after bookmarks load, then flips. `toggleSavedBookmark` already sets the same flag, so the effect paints it a second time.

**Fix:** drop `isBookmarked` state.

```ts
const isBookmarked = hasBookmark(existingBookmarks, { book: bookId, number: songId ?? '' });
```

### PDF insets are a copy of the `contentInsets` prop

`components/display/ExpoPdfSheetMusicViewer.tsx` lines 67–69. `setInsets(contentInsets)` on every prop change.

The first paint uses the previous insets, then the effect commits the new ones and the PDF lays out again. The imperative `setContentInsets` also writes this state, which is why it was copied into state at all.

**Fix:** keep state only for an override the ref API sets. Render `override ?? contentInsets`. When `contentInsets` changes, clear the override during render (store the previous prop in state and compare), so a parent update wins over a stale imperative value.

### Cover-failure flag is reset from the URL prop

`components/GradientButton.tsx` lines 30–32. `setCoverLoadFailed(failedCoverUrls.has(coverImageUrl))` whenever `coverImageUrl` changes.

Changing the cover paints the previous failure flag for one frame. A failed URL that was already recorded in `failedCoverUrls` still flashes the image, then hides it.

**Fix:** remount the image subtree with `key={coverImageUrl}`, and initialize the flag from the module set. No effect. The `onError` handler keeps writing the set and the local flag.

### Theme screen mirrors context in both directions

`app/(main)/(tabs)/(settings)/theme.tsx` lines 46–51 and 57–59.

One effect copies `context.themeOverride` into `selectedTheme`. The other writes `selectedTheme` back with `setThemeOverride` whenever local state changes, including the first run. Opening the screen persists the current value even when the user did not tap anything. If `themeOverride` is still null, the initial `'system'` is written into preferences. A tap then does local set → effect → context set → the other effect → local set.

**Fix:** delete `selectedTheme`. Read `context.themeOverride ?? 'system'` and call `context.setThemeOverride(themeItem)` from `onPress`.

### Language screen writes the fallback into preferences on mount

`app/(main)/(tabs)/(settings)/language.tsx` lines 50–52. `setLanguageOverride(selectedLanguage)` on every change, including mount.

Initial state is `context.languageOverride ?? device locale ?? 'en'`. The effect then stores that string. A null override means "follow the device"; the effect turns it into an explicit override, so a later device-language change stops applying. Same two-store setup as theme, just missing the context → local effect, so a preference change from elsewhere never shows up.

**Fix:** same as theme. Display `context.languageOverride`, and call `setLanguageOverride` only from the row press.

### Release tag form is overwritten from context

`app/(main)/(tabs)/(settings)/release_tag.tsx` lines 43–47. `setSelectedTag` and `setCustomTag` from `context.hymnalReleaseTag`.

First paint is always "GitHub latest" and an empty custom field (`useState` initial values), then the effect fills in the stored tag. Any later change to `hymnalReleaseTag` also replaces `customTag`, so an in-progress custom string is wiped if the preference updates underneath the form.

**Fix:** don't render the form until preferences are loaded (the root layout already gates on that), and initialize both fields from context in `useState`. Keep edits in state. Write the preference from the save handler (`setSelectedTag` / `setHymnalReleaseTag` around line 113), not from an effect. If the stored tag can change while the screen is open, reset during render by comparing the previous stored tag, and skip the reset while the custom field is dirty.

### Broadcast song screen copies `BOOK_DATA` into local state

`app/(main)/(tabs)/(settings)/broadcast_song.tsx` lines 87–88, inside the effect at 78–89. `setBookData(context.BOOK_DATA)`.

`bookData` is an alias of context. It lags by one commit, and the effect also reloads sort order every time `BOOK_DATA` changes identity, because the copy and the load share one effect.

**Fix:** read `context.BOOK_DATA` directly. Leave the sort-order load as its own async read (see below).

### Home hymnal order is reconciled in an effect

`app/(main)/(tabs)/(home)/index.tsx` lines 67–78. `setSortOrder(reconciledOrder)` and `setCanPersistOrder(true)` when `BOOK_DATA` and `sortOrder` disagree.

`reconcileHymnalOrder` is a pure function of state the render already has. The effect depends on `sortOrder`, so the `setSortOrder` it performs runs the effect again. The equality check stops the loop, but the extra commit is still there, and it flips `canPersistOrder`, which fires the save effect at lines 80–93. Removing a hymnal therefore paints the old order, then the reconciled order, then writes storage.

**Fix:** store the raw saved order. Derive the displayed order during render:

```ts
const displayedOrder = useMemo(
  () => reconcileHymnalOrder(sortOrder, bookKeys),
  [sortOrder, bookKeys],
);
```

Persist in the drag-end handler (already calls `setSortOrder` around line 207), not from a watcher. On the initial load, if the stored order was invalid, save once inside the load callback rather than via `canPersistOrder`.

### Tab accessory height is cleared because another flag changed

`app/(main)/(tabs)/_layout.tsx` lines 281–285. `setRegularAccessoryHeight(null)` when the accessory unmounts or dual placement is off.

`activePlacement` is then derived from that height. The effect nulls the height after the accessory is already gone, so one frame still treats the old measurement as live.

**Fix:** during render, ignore the stored height unless the accessory is mounted:

```ts
const measuredHeight = bottomAccessoryMounted && usesDualPlacement ? regularAccessoryHeight : null;
```

No effect. `onLayout` remains the only writer.

### App readiness is the conjunction of three flags

`app/_layout.tsx` lines 366–376. `setAppIsReady(true)` once fonts, hymnals, and preferences have loaded.

The flags are already state. The effect adds a commit whose only job is to OR them into a fourth boolean. Splash stays up for that extra turn.

**Fix:** `const appIsReady = loaded && hymnalsLoaded && isPreferencesLoaded`.

### Dismissed hymnal packages reset after the release tag paints

`app/_layout.tsx` lines 191–200. On a change to `hymnalReleaseTag`, calls `clearAllDismissedHymnalPackages()`, which is `setDismissedHymnalPackages({})`.

The previous tag is kept in a ref and compared after paint. The dismissed map from the old tag is visible for one frame, and any reader in that commit still sees it.

**Fix:** reset during render. Remember the last tag in state; when `hymnalReleaseTag` differs and this is not the first pass, call `setDismissedHymnalPackages({})` and update the remembered tag before returning JSX. Or clear the map inside `setHymnalReleaseTag` so the two updates land in one event.

### ECAMP book match waits for an effect

`hooks/useEcampDisplayState.ts` lines 207–222 (the synchronous half of the effect). `setBook(matchedBook)`, and `setSongs(null)` / `setSongNumber(null)` when there is no display or no book.

`findBookForDisplayRecord` is synchronous. The label falls back to `display.bookMedium` and then swaps to the matched book name on the next paint. The async `getSongData` later in the same effect is a real external read; the book is not.

**Fix:** `const book = useMemo(() => display ? findBookForDisplayRecord(...) : undefined, [display, context?.BOOK_DATA])`. Keep an effect only for the song-list fetch. Also, that fetch returns early without clearing `songs` / `songNumber` when the number is missing (`if (!number) return` at line 233), so the previous hymn stays on screen. Clear those in the same turn you start the request, or store results keyed by `displayKey` and ignore mismatches.

### Song notes are copied out of the song list

`hooks/useSongDocument.ts` lines 36–37, reached from the effect at 47–49. `setSongNotes(notes ? [...notes].reverse() : [])` from `songs[songId]`.

Notes are already in the prop. They sit empty until `resolveSongDocument` finishes, so the piano control pops in late even when the PDF resolve is the only slow part. `reload` is the effect dependency, and `reload` changes whenever `songs` changes identity, so a new song-list object refetches the document and sets notes again.

**Fix:** derive notes during render from `songs` and `songId`. Keep the effect (or, better, `useQuery`) for `source` only.

### Liquid glass is reset from a boolean the render just computed

`components/EcampSingingBanner.tsx` lines 68–71. `setUseLiquidGlass(liquidGlassCapable)` when `liquidGlassCapable` or `displayKey` changes.

`liquidGlassCapable` is a `useMemo` of platform checks. The effect's real job is to undo a fallback (`setUseLiquidGlass(false)` from the accessibility check and the 400ms timeout) when the song changes. Doing that in an effect paints the fallback for the new song, then flips back.

**Fix:** split a child component that owns `useLiquidGlass`, `glassLayoutConfirmedRef`, and the accessibility / timeout effects, and render it with `key={displayKey}`. The parent passes `liquidGlassCapable` as the initial state. Remounting resets all of it without a copying effect.

### Column count listens to `Dimensions` instead of reading the window

`app/(main)/(tabs)/(home)/selection/[id].tsx` lines 100–106. `setNumColumns` from a `Dimensions` change listener.

The grid renders with the old column count until the listener fires. `Dimensions.addEventListener` is also the legacy API.

**Fix:** `const { width } = useWindowDimensions()` and `const numColumns = getSongNumberColumns(width)` during render. Delete the state and the effect. `key={numColumns}` on the list already remounts when the count changes.

### Media-track state is cleared even though the hook ignores it

`hooks/useTabBarMediaTrack.ts` lines 64–67. When `watch` is false, `setTrack(null)`.

The return is already `watch ? track : null` (line 80). The effect still schedules a commit to null the stored track. `refreshTrack` (lines 10–16) does the same `setTrack(null)` when `watch` is false.

**Fix:** delete the nulling branch. Keep the event subscription and the poll only while `watch` is true. Before `setTrack`, bail out when `next?.mediaId` and the fields you render equal the current track, so the 2s poll does not render the accessory on every tick.

---

## One effect's `setState` exists to wake the next effect

### Opening the music sheet copies the route param into state first

`app/(main)/display/[id]/[number]/index.tsx` lines 249–256, then 258–290.

The first effect does `setPendingOpenSheetToken(params.openSheet)`. The second waits for `pendingOpenSheetToken` and `isDisplayFullyLoaded`, then `setSelectedIndex(...)` and `setPendingOpenSheetToken(null)`, and calls `present()` on the sheet.

The token is not information the UI displays. It is a queue between two effects. The sheet cannot start opening until the extra commit lands, and `hasPiano` is in the first effect's dependency list, so a late piano result sets the token again and restarts the chain. `lastHandledOpenSheetTokenRef` is doing the dedupe the state was added for.

**Fix:** one effect. Dependencies: the open-sheet token, `isDisplayFullyLoaded`, and `hasPiano`. If the token was already handled, return. Otherwise record it on the ref, `setSelectedIndex`, and `present()` after idle. No `pendingOpenSheetToken` state.

### Piano seek override is cleared because playback or the song changed

`components/display/DisplayMusicSheet.tsx` lines 158–169.

Line 158: when `progress.position` is within 1s of `pianoSeekOverride`, `setPianoSeekOverride(null)`. Line 167: `clearPianoSeekOverride()` whenever `songNotes` changes.

Both are "this state is now stale." The position check runs after paint, so the slider shows the override for one more frame after playback has caught up. The song-notes effect clears the override after the new song has already rendered with the previous hymn's seek position. `clearPianoSeekOverride` also clears a timeout; that part is a real side effect, the `setState(null)` is not.

**Fix:** track the song id (or `songNotes` identity) in state during render and set the override to null in that same turn when it changes. For the catch-up check, derive the displayed position: `override !== null && Math.abs(progress.position - override) > 1 ? override : progress.position`, and clear the stored override in the seek handler's timeout only. The Android landscape effect at line 139 only calls `present()` and does not set state.

---

## External reads that still land in `useState`

These effects are aimed at something outside React, so an effect (or a query) belongs here. The `useState` around them is the costly part: empty initial state, a hand-rolled `cancelled` flag, no cache, and a second copy of data another screen already loaded. Prefer React Query, which this app already uses, or `useSyncExternalStore` for a module that can push updates.

### Preferences load, then a second effect writes them back

`hooks/usePreferences.ts` lines 16–21. `loadPreferences().then(setPreferences)` and `setIsLoaded(true)`.

The save effect at lines 23–31 does not set state, but it runs because this one did. `setPreferences` and `setIsLoaded(true)` are in different promise jobs (`.then` vs `.finally`), so they may not batch. One commit can apply the loaded preferences while `isLoaded` is still false; the next sets `isLoaded` and the save effect writes the blob it just read. That is the path `BUGS.md` describes, where a failed token check nulls `broadcastingToken` and the save effect then deletes it from AsyncStorage.

**Fix:** keep the load, and do not mirror state out through an effect. Write storage inside `setPreference` / `resetPreferences` (those already update state). Gate the save on a ref that ignores the load commit, or replace the hook with a small external store hydrated once before the provider renders.

### Search history and bookmarks are loaded into empty arrays

`app/(main)/(tabs)/search.tsx` lines 120–130 (`setSearchHistory`) and 148–158 (`setExistingBookmarks`).

Both paint empty, then fill in. Bookmarks are loaded again on the bookmarks screen (`bookmarks.tsx` uses `useFocusEffect` rather than `useEffect`, same shape: `loadBookmarks().then(setBookmarks)`). Search and the song menu can each hold a different snapshot. `handleBookmarkToggle` closes over `existingBookmarks` and writes the whole array back, so a stale effect result overwrites a newer toggle.

**Fix:** one React Query cache for bookmarks (`queryKey: ['bookmarks']`, `queryFn: loadBookmarks`) and one for recent searches. Toggle with `setQueryData` and then `saveBookmarks`. `useDisplayMoreMenu`'s `useLayoutEffect` (lines 66–79, `setSongData` and `setExistingBookmarks`) should call `useSongData` and the same bookmark query instead of fetching again. Song JSON is already cached in `useSongData`.

### Hymnal sort order is loaded into a loading flag plus an order array

`app/(main)/(tabs)/(home)/index.tsx` lines 45–64. `setSortOrder`, `setCanPersistOrder`, `setIsInitialLoad(false)`.

`broadcast_song.tsx` lines 78–86 does a second `loadHymnalSortOrder` into its own `setSortOrder`. Two screens, two copies, and the home screen's follow-up effect (above) immediately rewrites the loaded value.

**Fix:** `useQuery` for the stored order, shared by both screens. Derive the reconciled list as described above. The skeleton can key off `query.isLoading` instead of `isInitialLoad`.

### Root layout loads the user id and hymnals into state

`app/_layout.tsx` lines 347–364. `setStableUserId`, `SET_BOOK_DATA`, `setHymnalsLoaded`.

This runs once per launch and blocks render through `appIsReady`, so the extra commit is the splash. It is still a private copy of data React Query could hold, and `completeHymnalPackage` has to call `SET_BOOK_DATA` again after install because nothing else observes the filesystem.

**Fix:** `useQuery` for `loadHymnals()` and for the stable user id. Invalidate the hymnal query from `completeHymnalPackage` instead of poking the setter. Readiness becomes `query.isSuccess && preferences.isPreferencesLoaded && loaded`.

The effect at lines 119–131 does not set state itself; it registers `setDownloadProgressValues` as the download callback. That is a subscription stored in a module global. A tiny external store plus `useSyncExternalStore` would let the importer read progress without the root effect installing a setter.

### Song document resolve sets loading, source, and notes

`hooks/useSongDocument.ts` lines 47–49 call `reload`, which sets `loading`, `source`, and `songNotes` (lines 31–43).

A fast swipe starts a second resolve. `reload` has no cancel flag; a slow response for hymn A can `setSource` after hymn B has already been requested. Notes should not be in this state at all (see above).

**Fix:** `useQuery` with `queryKey: ['song-document', bookId, songId]` and `queryFn: () => resolveSongDocument(...)`. React Query drops stale responses. Derive `songNotes` from `songs[songId]`.

### Menu loads song JSON and bookmarks in `useLayoutEffect`

`hooks/useDisplayMoreMenu.ts` lines 66–79. `setSongData` and `setExistingBookmarks`.

`useLayoutEffect` still commits a separate render; it only moves that render to before paint, and it blocks paint on two storage reads. `getSongData` here bypasses the React Query cache `useSongData` already maintains, so the menu and the display screen can disagree until both finish.

**Fix:** `useSongData(bookId, songId)` and the shared bookmark query. Delete this layout effect and the `isBookmarked` effect.

### ECAMP display and dismiss listeners push into `useState`

`hooks/useEcampDisplayState.ts` line 72. `subscribeEcampBannerDismiss(setDismissedSongKey)`.

Line 204. `subscribeEcampDisplayState(handleDisplayUpdate)`, and `handleDisplayUpdate` calls `setDisplay`.

Subscribing in an effect is legal. The cost is the usual one: state starts `null`, the first store value arrives after paint, and `getDismissedEcampSongKey()` in the `useState` initializer can disagree with the first subscription callback. `userDismissed` is then derived from `display` by calling `isEcampBannerDismissedForDisplay` again, so `dismissedSongKey` is not even what the hook returns.

**Fix:** `useSyncExternalStore(subscribeEcampDisplayState, getSnapshot)` and the same for the dismiss key, if those modules expose a getter. If `userDismissed` only reads the dismiss module, delete `dismissedSongKey` state. The song fetch stays a query keyed by `displayKey`. The effects at lines 74, 153, and 162 do not set React state.

### Scripture picker subscribes and copies the selection

`components/ScripturePicker.tsx` lines 33–37. The effect returns `subscribeScriptureReferences`, whose callback calls `setSelection`.

Initial state is a separate `getScriptureReference(pickerIndex)` call. A change that happens between the initial read and the subscription is dropped until the next emit. `pickerIndex` is a dependency, so switching pickers resets via the effect instead of the store.

**Fix:**

```ts
const selection = useSyncExternalStore(
  subscribeScriptureReferences,
  () => getScriptureReference(pickerIndex) ?? null,
);
```

`subscribeScriptureReferences` must call the listener with no arguments (or wrap it). `getServerSnapshot` can return `null` if this ever renders on web before hydration.

### Web color scheme waits for an effect to "hydrate"

`hooks/useColorScheme.web.ts` lines 11–13. `setHasHydrated(true)` on mount.

Every web consumer renders twice. Before the effect, system theme is ignored and `Appearance.getColorScheme()` is used; after it, `useSystemColorScheme()` is used. The flag exists to avoid a server/client mismatch, which is the case `useSyncExternalStore` is for.

**Fix:** `useSyncExternalStore` with `getServerSnapshot` returning `null` (or `'light'`) and `getSnapshot` returning the system scheme. No `hasHydrated` state.

### Broadcast unlock sets `loading` and `authorized` from a mount effect

`app/(main)/(tabs)/(settings)/broadcast.tsx` lines 74–106. `setLoading(false)`, `setAuthorized(true)`, and `context.setBroadcastingChurch`.

`let init = false` is a local on every render. It works only because the dependency list is `[]`, so the effect never re-runs. If `context` were null on that first run, the effect returns and never tries again. `setLoading(false)` runs only when there is no stored token. A stored token that fails validation calls `signout()` and leaves `loading` true, which is the stuck spinner in `BUGS.md`. There is no `catch` on `validate_token`.

**Fix:** `useQuery` keyed by the token, `queryFn` = `validate_token`. Derive `loading` from `isPending` and `authorized` from `isSuccess`. Navigate to broadcast options when the query succeeds (`useEffect` that only calls `router.replace` is fine; it does not need to set `authorized` first). On a thrown error, stay on the PIN screen and keep the stored token.

### Bible references gate the screen on `isLoaded`

`app/(main)/(tabs)/(settings)/broadcast_bible.tsx` lines 98–102. `setIsLoaded(true)` in `finally` after `ensureScriptureReferencesLoaded()`.

The screen cannot distinguish "loaded empty" from "still loading" except by this flag, and a failure still sets `isLoaded`, so the UI proceeds with missing references.

**Fix:** `useQuery` around `ensureScriptureReferencesLoaded`. Render the spinner from `isPending`, and the error state from `isError`.

### Note buttons resolve an asset URI into state

`components/NoteButton.tsx` lines 15–31. `setImageUri` after `Asset.fromModule(...).downloadAsync()`.

The button paints a blank square, then the image. Changing `note` or `clef` does not clear `imageUri` first, so the previous note's image stays up until the new download finishes. There is no cancel flag; an older download can win.

**Fix:** pass the module id to `expo-image` and let it load the asset, or `useQuery` keyed by `note` and `clef` so a stale download cannot write the new key. Empty `note` already has its own branch and does not need the effect.

### Conic gradient measures the child in an effect

`components/ConicGradient.tsx` lines 46–62. `setLayout` from `UIManager.measureLayout`.

The gradient appears one frame late, and `findNodeHandle` plus `UIManager.measureLayout` is the old measurement API. The effect depends on `children`, which is a new element every parent render, so it remeasures constantly.

**Fix:** `onLayout` on the child view, the same way `HymnalPackageRow`'s `ProgressLine` already stores width (that `setContainerWidth` is in `onLayout`, not an effect). The gradient's `useEffect`s only drive `Animated` and do not set React state.

### Report client becomes ready in an effect

`scripts/report.ts` lines 10–32. `setIsReady(true)` after the DynamoDB client resolves credentials.

Nothing can report until the effect has run, and a failed init leaves `isReady` false with no error state. Callers that ignore `isReady` and call `report()` hit the "client not ready" warning if they win the race.

**Fix:** create the client lazily inside `report()` on first use and await credentials there. Drop `isReady`, or expose the in-flight promise so the caller awaits it.

### Importer waits 200ms and then sets `isReady`

`app/(main)/hymnal_importer.tsx` lines 41–57. `setIsReady(true)` from a timeout, or from `AppState` becoming `active`.

This one is a real subscription plus a timer. The cost is a boolean whose only consumer is `useHymnalUpdates(isReady)`. The query is disabled, then enabled, which is a second fetch gate on top of React Query's own `enabled`.

**Fix:** pass `enabled: AppState.currentState === 'active'` (and subscribe to `AppState` only to force a rerender, via `useSyncExternalStore`) instead of a delayed `isReady`. If the 200ms delay is still required on iOS, keep that timeout, but it is the one effect in this file that should set state.

### Bottom accessory remounts by toggling `mounted`

`app/(main)/(tabs)/_layout.tsx` lines 51–80, inside `useBottomAccessoryRemountOnResize`. `setMounted(false)`, then after 150ms `setMountKey` and `setMounted(true)`, driven by `useWindowDimensions`.

The timeout is the reason this is an effect: the native accessory has to unmount and come back after the resize settles. The `if (!enabled) setMounted(true)` branch is not. When `enabled` flips off, state catches up a frame later.

**Fix:** keep the timer effect for the iPad resize. When `enabled` is false, derive `mounted` as true and skip the setState. `width` and `height` from `useWindowDimensions` are already render-time values; the effect should only schedule the delayed remount.

### Playback position clears the seek override from a subscription

Covered above with the piano sheet. `progress.position` comes from the player. Comparing it during render removes the need for the effect to set state.

### Tab media poll writes the track on an interval

`hooks/useTabBarMediaTrack.ts` lines 42–78. Event listeners and a 2s `setInterval` call `refreshTrack`, which `setTrack`s.

Listening to `PlaybackStateChanged`, `MediaItemTransition`, and `QueueChanged` is the right shape. The interval is a second writer of the same state and will rerender the tab bar even when nothing changed, because `setTrack(next)` does not compare.

**Fix:** keep the listeners. Drop the interval, or compare `mediaId` / title / artwork before setting. `useSyncExternalStore` fits if `@rntp/player` can be wrapped in a snapshot getter.

### ECAMP banner fallback timers set `useLiquidGlass`

`components/EcampSingingBanner.tsx` lines 73–90 (`setUseLiquidGlass(false)` from `AccessibilityInfo`) and lines 103–115 (same setter from a 400ms timeout).

These talk to an API and a timer, so an effect is appropriate. They are listed because they write the same state the copying effect at line 68 also writes, and the two fight when `displayKey` changes. The `key={displayKey}` split above leaves these two effects as the only writers after the initial state.

The effect at lines 117–121 writes a Reanimated shared value, not React state.

---

## Same pattern, different hook

`useFocusEffect` is a `useEffect` that re-runs on focus. These set React state and have the same stale-snapshot problem. They are not in the `useEffect` grep, so they are called out separately.

| Location | What it sets | Fix |
| --- | --- | --- |
| `app/(main)/(tabs)/bookmarks.tsx` 48–56 | `setBookmarks` / `setBookmarksLoaded` from `loadBookmarks` on focus. Also `setIsNavigating(false)` on blur. | Shared bookmark query. `invalidateQueries` on focus if a toggle on another screen should show up. |
| `app/(main)/display/[id]/[number]/index.tsx` 292–360 | `setIsHorizontal`, `setHasPiano`, `setIsZoomedOut`, `setShowBackToTop` inside the focus callback. | Orientation: `useWindowDimensions` (width > height), same as the banner already does. Piano: `useQuery` on the mp3 HEAD request keyed by `bookId`/`songId`, so a slow response cannot mark a different hymn. Reset zoom and back-to-top during render when `params.number` changes, or `key` the viewer on the song id. |
| `app/(main)/(tabs)/search.tsx` 110–116 | `setIsNavigating(false)` on blur. | Fine as a focus cleanup. Not a derived-state copy. |
| `app/(main)/(tabs)/discover.tsx` 180–184 | `setDiscoverPageVisited(true)` on focus, which sets preference state. | Call it from the navigation action that opens Discover, or keep this. It is an event, not a mirror of props. |

---

## Effects that were checked and do not set React state

These showed up in the `useEffect` search and are outside this problem:

- `app/(main)/display/[id]/[number]/index.tsx` 362 and 391 — orientation lock, Reanimated opacity.
- `app/_layout.tsx` 82, 108, 378 — TrackPlayer setup, media-session refresh, query prefetch.
- `app/(main)/(tabs)/(settings)/release_tag.tsx` 37 and `developer.tsx` 110 — `router.replace` when a settings gate is off.
- `app/(main)/(tabs)/_layout.tsx` 223 — feature-intro `router.replace`.
- `app/(main)/(tabs)/(home)/index.tsx` 80 and 141 — saving sort order, skeleton `Animated` loop. The save is the outbound half of the derived-state issue above; it should move to the drag handler.
- `hooks/usePreferences.ts` 23 — `savePreferences`. Move into the setters.
- `hooks/useEcampDisplayState.ts` 74, 153, 162 — dismiss sync and logs.
- `hooks/useDisplayMoreMenu.ts` 90 — clears a timeout.
- `components/display/DisplayMusicSheet.tsx` 139 and 171 — re-present the sheet, create audio players.
- `components/feature-intro/FeatureIntroPager.tsx` 163 — Reanimated shared values.
- `components/PostHogIdentity.tsx` 16 and 24 — `posthog.identify` and feature-flag callback.
- `app/(main)/hymnal_importer.tsx` 113 — clears dismissed packages for outdated hymnals. Writes context state as a reaction to query data; fold it into the query success path or the dismiss store so it does not run from render.
- `components/HymnalPackageRow.tsx` 26 and 36 — `Animated` spring and loop.
- `components/EcampSingingBanner.tsx` 117 — shared value reset.
