import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import {
    createAudioPlayer,
    setAudioModeAsync,
    type AudioPlayer,
    type AudioStatus,
} from 'expo-audio';
import TrackPlayer, {
    Event,
    PlaybackState,
    PlayerCommand,
    type BackgroundEvent,
    type MediaItem,
    type RemoteControlConfig,
} from '@rntp/player';
import { markMediaPlayed } from '@/hooks/useTabBarMediaTrack';

const PIANO_MEDIA_BASE_URL = 'https://acchymnsmedia.s3.us-east-2.amazonaws.com';

/**
 * S3 labels these files `audio/mp3`. ExoPlayer does not treat that as MPEG audio,
 * so the item can surface metadata and then refuse to play. `audio/mpeg` is the
 * type the player can decode.
 */
const PIANO_MIME_TYPE = 'audio/mpeg';

/**
 * Playback category, including while the ringer switch is silent.
 * `doNotMix` is the session expo-audio needs for lock-screen controls.
 * Without `shouldPlayInBackground`, expo-audio pauses every player in
 * `OnAppEntersBackground`, so leaving the app (swipe up on iOS) stops the hymn.
 * `UIBackgroundModes` already includes `audio`.
 */
const PLAYBACK_AUDIO_MODE = {
    playsInSilentMode: true,
    shouldPlayInBackground: true,
    interruptionMode: 'doNotMix',
} as const;

const PIANO_PLAYER_OPTIONS = {
    updateInterval: 250,
    keepAudioSessionActive: true,
    // A zero buffer is honored as "buffer nothing" on some iPadOS builds, so the
    // stream never becomes ready. Ask for a real forward buffer instead.
    preferredForwardBufferDuration: 20,
} as const;

let playbackAudioReady: Promise<void> | null = null;
let playbackEventsAttached = false;

export function logPlayback(step: string, details?: Record<string, unknown>): void {
    if (details) {
        console.log(`[playback] ${step}`, details);
        return;
    }
    console.log(`[playback] ${step}`);
}

function describePlaybackError(error: unknown): Record<string, unknown> {
    if (error instanceof Error) {
        return { name: error.name, message: error.message, stack: error.stack };
    }
    return { message: String(error) };
}

function describeMediaUrl(url: MediaItem['url'] | undefined): string | number | null {
    if (url == null) {
        return null;
    }
    if (typeof url === 'string' || typeof url === 'number') {
        return url;
    }
    return url.uri;
}

/** Native player state at this instant. Failures here are logged instead of thrown. */
export function playbackSnapshot(): Record<string, unknown> {
    try {
        const item = TrackPlayer.getActiveMediaItem();
        const progress = TrackPlayer.getProgress();
        return {
            state: TrackPlayer.getPlaybackState(),
            isPlaying: TrackPlayer.isPlaying(),
            mediaId: item?.mediaId ?? null,
            title: item?.title ?? null,
            url: describeMediaUrl(item?.url),
            mimeType: item?.mimeType ?? null,
            position: progress.position,
            duration: progress.duration,
            buffered: progress.buffered,
            cached: progress.cached,
            platform: Platform.OS,
        };
    } catch (error) {
        return { snapshotError: describePlaybackError(error) };
    }
}

function logPlaybackLater(step: string, delayMs: number): void {
    setTimeout(() => {
        logPlayback(step, { ...playbackSnapshot(), ...pianoSnapshot() });
    }, delayMs);
}

/**
 * TrackPlayer accepts play() and then returns to paused with the position stuck.
 * The starting notes already play through expo-audio, so the piano uses that
 * player too. TrackPlayer still holds the item for the tab-bar accessory.
 */
let pianoPlayer: AudioPlayer | null = null;
let pianoUrl: string | null = null;
let pianoMediaId: string | null = null;
let pianoMetadata: { title?: string; artist?: string; artworkUrl?: string } | null = null;
let requestedTrack: MediaItem | null = null;
let lastPianoStatusKey = '';
/**
 * True while expo-audio is the iOS Now Playing target. Its command-center
 * handlers already pause, resume, and seek that player. TrackPlayer stays
 * registered too, but it must not start its own player on those buttons.
 */
let pianoLockScreenActive = false;
const pianoStatusListeners = new Set<(status: AudioStatus) => void>();

const PIANO_LOCK_SCREEN_OPTIONS = {
    showSeekForward: true,
    showSeekBackward: true,
    seekForwardIntervalSeconds: 10,
    seekBackwardIntervalSeconds: 10,
} as const;

function mediaUrlString(url: MediaItem['url'] | undefined): string | null {
    const described = describeMediaUrl(url);
    return typeof described === 'string' ? described : null;
}

function pianoSnapshot(): Record<string, unknown> {
    const player = pianoPlayer;
    if (!player) {
        return { piano: null, pianoUrl, pianoMediaId };
    }
    const status = player.currentStatus;
    return {
        pianoPlaying: player.playing,
        pianoTime: player.currentTime,
        pianoDuration: player.duration,
        pianoLoaded: player.isLoaded,
        pianoBuffering: player.isBuffering,
        pianoState: status.playbackState,
        pianoTimeControl: status.timeControlStatus,
        pianoWaitReason: status.reasonForWaitingToPlay,
        pianoUrl,
        pianoMediaId,
    };
}

function publishPianoStatus(status: AudioStatus): void {
    if (status.playing) {
        markMediaPlayed(pianoMediaId);
    }
    pianoStatusListeners.forEach((listener) => listener(status));
}

function onPianoStatus(status: AudioStatus): void {
    const key = [
        status.playing,
        status.isLoaded,
        status.isBuffering,
        status.playbackState,
        status.timeControlStatus,
        status.reasonForWaitingToPlay,
        status.error,
        Math.floor(status.duration),
    ].join('|');
    if (key !== lastPianoStatusKey) {
        lastPianoStatusKey = key;
        logPlayback('piano: status', {
            playing: status.playing,
            currentTime: status.currentTime,
            duration: status.duration,
            isLoaded: status.isLoaded,
            isBuffering: status.isBuffering,
            playbackState: status.playbackState,
            timeControlStatus: status.timeControlStatus,
            reasonForWaitingToPlay: status.reasonForWaitingToPlay,
            error: status.error,
            mediaId: pianoMediaId,
        });
    }
    publishPianoStatus(status);
}

export function subscribePianoPlayback(listener: (status: AudioStatus) => void): () => void {
    pianoStatusListeners.add(listener);
    if (pianoPlayer) {
        listener(pianoPlayer.currentStatus);
    }
    return () => {
        pianoStatusListeners.delete(listener);
    };
}

export function usePianoPlayback(): { playing: boolean; position: number; duration: number } {
    const [status, setStatus] = useState<AudioStatus | null>(null);
    useEffect(() => subscribePianoPlayback(setStatus), []);
    return {
        playing: status?.playing ?? false,
        position: status?.currentTime ?? 0,
        duration: status?.duration ?? 0,
    };
}

function bindPianoSource(track: MediaItem): void {
    const url = mediaUrlString(track.url);
    if (!url) {
        logPlayback('piano: missing url', { mediaId: track.mediaId ?? null });
        return;
    }
    pianoMediaId = track.mediaId ?? null;
    pianoMetadata = {
        title: track.title,
        artist: track.artist,
        artworkUrl: mediaUrlString(track.artworkUrl) ?? undefined,
    };
    if (pianoPlayer && pianoUrl === url) {
        return;
    }
    if (!pianoPlayer) {
        const source = { uri: url };
        logPlayback('piano: create player', { url, mediaId: pianoMediaId });
        pianoPlayer = createAudioPlayer(source, PIANO_PLAYER_OPTIONS);
        logPlayback('piano: player created', { url, mediaId: pianoMediaId });
        pianoPlayer.addListener('playbackStatusUpdate', onPianoStatus);
    } else {
        logPlayback('piano: replace source', { url, mediaId: pianoMediaId, ...pianoSnapshot() });
        if (pianoPlayer.playing) {
            pianoPlayer.pause();
        }
        setPianoLockScreenActive(false);
        pianoPlayer.replace({ uri: url });
        lastPianoStatusKey = '';
    }
    pianoUrl = url;
    publishPianoStatus(pianoPlayer.currentStatus);
}

export function pausePianoPlayback(source: string): void {
    logPlayback('pause: expo', { source, ...pianoSnapshot() });
    pianoPlayer?.pause();
}

export async function seekPianoPlayback(seconds: number): Promise<void> {
    const player = pianoPlayer;
    if (!player) {
        logPlayback('seek: no piano player', { seconds });
        return;
    }
    logPlayback('seek: expo', { seconds, ...pianoSnapshot() });
    await player.seekTo(seconds);
}

export async function seekPianoBy(offsetSeconds: number): Promise<void> {
    const player = pianoPlayer;
    if (!player) {
        return;
    }
    const duration = player.duration;
    const next = Math.max(0, player.currentTime + offsetSeconds);
    await seekPianoPlayback(duration > 0 ? Math.min(next, duration) : next);
}

function attachPlaybackEventLogs(): void {
    if (playbackEventsAttached) {
        return;
    }
    playbackEventsAttached = true;
    TrackPlayer.addEventListener(Event.PlaybackStateChanged, (event) => {
        logPlayback('event: state', { state: event.state, ...playbackSnapshot() });
    });
    TrackPlayer.addEventListener(Event.IsPlayingChanged, (event) => {
        logPlayback('event: isPlaying', { playing: event.playing, ...playbackSnapshot() });
    });
    TrackPlayer.addEventListener(Event.PlaybackError, (event) => {
        logPlayback('event: error', { code: event.code, message: event.message, ...playbackSnapshot() });
    });
    TrackPlayer.addEventListener(Event.MediaItemTransition, (event) => {
        logPlayback('event: item', {
            index: event.index,
            mediaId: event.item?.mediaId ?? null,
            title: event.item?.title ?? null,
            url: describeMediaUrl(event.item?.url),
        });
    });
    TrackPlayer.addEventListener(Event.QueueChanged, () => {
        logPlayback('event: queue', playbackSnapshot());
    });
    TrackPlayer.addEventListener(Event.MetadataReceived, (event) => {
        logPlayback('event: metadata', {
            title: event.title ?? null,
            artist: event.artist ?? null,
            albumTitle: event.albumTitle ?? null,
        });
    });
}

/**
 * Remote / notification controls for single-track piano playback.
 *
 * On iOS the audible player is expo-audio, which also installs
 * MPRemoteCommandCenter targets in setActiveForLockScreen. Native handling
 * runs TrackPlayer's own play() as well, so resume starts a second copy at
 * 0:00 on top of the hymn that was paused. JS handling leaves that player
 * stopped and reports the button to handlePianoRemoteCommand.
 */
export function trackPlayerCommands(): RemoteControlConfig {
    return {
        capabilities: [
            PlayerCommand.PlayPause,
            PlayerCommand.Seek,
            PlayerCommand.SkipForward,
            PlayerCommand.SkipBackward,
        ],
        handling: Platform.OS === 'ios' ? 'js' : 'native',
        forwardInterval: 10,
        backwardInterval: 10,
    };
}

function setPianoLockScreenActive(active: boolean): void {
    const player = pianoPlayer;
    if (!player) {
        pianoLockScreenActive = false;
        return;
    }
    if (!active) {
        player.setActiveForLockScreen(false);
        pianoLockScreenActive = false;
        return;
    }
    player.setActiveForLockScreen(true, pianoMetadata ?? undefined, PIANO_LOCK_SCREEN_OPTIONS);
    pianoLockScreenActive = true;
}

export function configureTrackPlayerCommands(): void {
    try {
        TrackPlayer.setCommands(trackPlayerCommands());
    } catch (error) {
        logPlayback('commands: failed', describePlaybackError(error));
        throw error;
    }
    // setCommands removes every shared command-center target, including
    // expo-audio's. Put the hymn back in charge of the lock screen.
    if (Platform.OS === 'ios' && pianoLockScreenActive) {
        setPianoLockScreenActive(true);
    }
}

/**
 * iOS remote buttons are already applied by expo-audio when the lock screen
 * is active. TrackPlayer still emits them, and it reports play for a pause
 * because its own player never started. Running them again would undo the
 * pause or skip twice.
 */
export async function handlePianoRemoteCommand(event: BackgroundEvent): Promise<void> {
    if (Platform.OS === 'ios' && pianoLockScreenActive) {
        logPlayback('remote: lock screen owns command', { type: event.type, ...pianoSnapshot() });
        return;
    }
    switch (event.type) {
        case Event.RemotePlay:
            await startPianoPlayback('remote');
            break;
        case Event.RemotePause:
            pausePianoPlayback('remote');
            break;
        case Event.RemoteSeek:
            await seekPianoPlayback(event.position);
            break;
        case Event.RemoteSkipBackward:
            await seekPianoBy(-(event.interval || 10));
            break;
        case Event.RemoteSkipForward:
            await seekPianoBy(event.interval || 10);
            break;
        default:
            break;
    }
}

export function pianoMediaUrl(bookId: string, songNumber: string): string {
    return `${PIANO_MEDIA_BASE_URL}/${bookId}/${songNumber}.mp3`;
}

function isAlreadySetupError(error: unknown): boolean {
    return error instanceof Error && error.message.includes('already set up');
}

function delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function readActiveMediaId(): string | null {
    try {
        return TrackPlayer.getActiveMediaItem()?.mediaId ?? null;
    } catch (error) {
        logPlayback('read: active item failed', describePlaybackError(error));
        return null;
    }
}

function readPlaybackState(): PlaybackState | null {
    try {
        return TrackPlayer.getPlaybackState();
    } catch (error) {
        logPlayback('read: state failed', describePlaybackError(error));
        return null;
    }
}

/**
 * Notes and piano both use the shared audio session. Configure it before either
 * one plays, and do it again after `setupPlayer`, which replaces the iOS category.
 */
export function ensurePlaybackAudio(): Promise<void> {
    if (playbackAudioReady) {
        return playbackAudioReady;
    }
    logPlayback('session: starting', { mode: PLAYBACK_AUDIO_MODE });
    playbackAudioReady = startPlaybackAudio().catch((error) => {
        playbackAudioReady = null;
        logPlayback('session: failed', describePlaybackError(error));
        throw error;
    });
    return playbackAudioReady;
}

async function startPlaybackAudio(): Promise<void> {
    logPlayback('session: setAudioMode before player');
    await setAudioModeAsync(PLAYBACK_AUDIO_MODE);
    logPlayback('session: setAudioMode before player done');
    try {
        logPlayback('session: setupPlayer');
        TrackPlayer.setupPlayer({
            contentType: 'music',
            handleAudioBecomingNoisy: true,
        });
        logPlayback('session: setupPlayer done', playbackSnapshot());
    } catch (error) {
        if (!isAlreadySetupError(error)) {
            throw error;
        }
        logPlayback('session: setupPlayer already done', describePlaybackError(error));
    }
    attachPlaybackEventLogs();
    logPlayback('session: setAudioMode after player');
    await setAudioModeAsync(PLAYBACK_AUDIO_MODE);
    configureTrackPlayerCommands();
    logPlayback('session: ready', playbackSnapshot());
}

function pianoTrackIsLoaded(track: MediaItem): boolean {
    if (readActiveMediaId() !== track.mediaId) {
        return false;
    }
    const state = readPlaybackState();
    return state !== null
        && state !== PlaybackState.Idle
        && state !== PlaybackState.Error;
}

/**
 * The Android controller connects after `setupPlayer` returns. Until it does,
 * `setMediaItem` is dropped, so metadata and playback both fail until a later
 * attempt. Retry while this hymn is still the one on screen.
 */
export async function loadPianoTrack(
    track: MediaItem,
    isCurrent: () => boolean,
): Promise<void> {
    requestedTrack = track;
    logPlayback('load: start', {
        mediaId: track.mediaId ?? null,
        url: describeMediaUrl(track.url),
        mimeType: track.mimeType ?? null,
        title: track.title ?? null,
    });
    await ensurePlaybackAudio();
    if (!isCurrent()) {
        logPlayback('load: cancelled before bind', { mediaId: track.mediaId ?? null });
        return;
    }
    // Yield so the hymn document can commit before the native player is built.
    // Constructing it on the same turn as the song query blocks the screen on iPad.
    await delay(0);
    if (!isCurrent()) {
        logPlayback('load: cancelled before bind', { mediaId: track.mediaId ?? null });
        return;
    }
    bindPianoSource(track);
    for (let attempt = 0; attempt < 12; attempt++) {
        if (!isCurrent()) {
            logPlayback('load: cancelled', { attempt, mediaId: track.mediaId ?? null, ...playbackSnapshot() });
            return;
        }
        if (pianoTrackIsLoaded(track)) {
            logPlayback('load: already loaded', { attempt, ...playbackSnapshot() });
            configureTrackPlayerCommands();
            return;
        }
        try {
            logPlayback('load: setMediaItem', { attempt, mediaId: track.mediaId ?? null, ...playbackSnapshot() });
            TrackPlayer.setMediaItem(track);
            logPlayback('load: setMediaItem returned', { attempt, ...playbackSnapshot() });
        } catch (error) {
            logPlayback('load: setMediaItem threw', { attempt, ...describePlaybackError(error), ...playbackSnapshot() });
        }
        if (pianoTrackIsLoaded(track)) {
            if (!isCurrent()) {
                logPlayback('load: cancelled after set', { attempt, mediaId: track.mediaId ?? null });
                return;
            }
            logPlayback('load: ready', { attempt, ...playbackSnapshot() });
            configureTrackPlayerCommands();
            return;
        }
        const waitMs = 40 * (attempt + 1);
        logPlayback('load: not ready, waiting', { attempt, waitMs, ...playbackSnapshot() });
        await delay(waitMs);
    }
    logPlayback('load: gave up', { mediaId: track.mediaId ?? null, ...playbackSnapshot() });
}

export function createPianoMediaItem(
    bookId: string,
    songNumber: string,
    title: string,
    artist: string,
): MediaItem {
    return {
        mediaId: `${bookId}:${songNumber}`,
        url: pianoMediaUrl(bookId, songNumber),
        title,
        artist,
        artworkUrl: 'https://raw.githubusercontent.com/ACC-Hymns/acchymns-rn/refs/heads/main/assets/icons/ios-dark.png',
        mimeType: PIANO_MIME_TYPE,
    };
}

export async function startPianoPlayback(source: string): Promise<void> {
    logPlayback('play: start', { source, ...playbackSnapshot(), ...pianoSnapshot() });
    await ensurePlaybackAudio();
    logPlayback('play: reapply audio mode', { source, mode: PLAYBACK_AUDIO_MODE });
    await setAudioModeAsync(PLAYBACK_AUDIO_MODE);
    if (requestedTrack) {
        bindPianoSource(requestedTrack);
    }
    const player = pianoPlayer;
    if (!player) {
        logPlayback('play: no piano player', { source, ...playbackSnapshot() });
        return;
    }
    if (player.duration > 0 && player.currentTime >= player.duration - 0.05) {
        logPlayback('play: seek to start', { source, ...pianoSnapshot() });
        await player.seekTo(0);
    }
    setPianoLockScreenActive(true);
    logPlayback('play: calling expo play()', { source, ...pianoSnapshot() });
    player.play();
    logPlayback('play: expo play() returned', { source, ...pianoSnapshot() });
    logPlaybackLater('play: +250ms', 250);
    logPlaybackLater('play: +1000ms', 1000);
}

export async function togglePianoPlayback(source: string): Promise<void> {
    logPlayback('toggle: pressed', { source, ...playbackSnapshot(), ...pianoSnapshot() });
    try {
        await ensurePlaybackAudio();
        const playing = pianoPlayer?.playing ?? false;
        logPlayback('toggle: session ready', { source, playing, ...pianoSnapshot() });
        if (playing) {
            pausePianoPlayback(source);
            return;
        }
        await startPianoPlayback(source);
    } catch (error) {
        logPlayback('toggle: failed', { source, ...describePlaybackError(error), ...playbackSnapshot(), ...pianoSnapshot() });
        throw error;
    }
}

/**
 * Re-apply media-session commands when the queue or active item changes.
 * setupPlayer() only enables play/pause, and other clients can mutate the
 * shared command center.
 *
 * Do not refresh on playback-state changes. setCommands removes and reinstalls
 * the system play target, and doing that while the player is leaving "ready"
 * for "buffering" pauses it before audio starts. On iOS, configure also
 * puts expo-audio back on the command center after that reset.
 */
export function registerTrackPlayerMediaSessionRefresh(): () => void {
    const refresh = (reason: string) => {
        logPlayback('commands: refresh', { reason, ...playbackSnapshot() });
        configureTrackPlayerCommands();
    };
    const subscriptions = [
        TrackPlayer.addEventListener(Event.QueueChanged, () => refresh('queue')),
        TrackPlayer.addEventListener(Event.MediaItemTransition, () => refresh('item')),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
}
