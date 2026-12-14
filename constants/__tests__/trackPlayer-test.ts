import { Event } from '@rntp/player';
import { Platform } from 'react-native';

type PianoPlayer = {
    playing: boolean;
    currentTime: number;
    duration: number;
    play: jest.Mock;
    pause: jest.Mock;
    seekTo: jest.Mock;
    setActiveForLockScreen: jest.Mock;
};

const mockPianoPlayer: PianoPlayer = {
    playing: false,
    currentTime: 30,
    duration: 180,
    play: jest.fn(),
    pause: jest.fn(),
    seekTo: jest.fn(async () => undefined),
    setActiveForLockScreen: jest.fn(),
};

jest.mock('@rntp/player', () => ({
    __esModule: true,
    Event: {
        PlaybackStateChanged: 'event.playback-state-changed',
        IsPlayingChanged: 'event.is-playing-changed',
        PlaybackError: 'event.playback-error',
        MediaItemTransition: 'event.media-item-transition',
        QueueChanged: 'event.queue-changed',
        MetadataReceived: 'event.metadata-received',
        RemotePlay: 'event.remote-play',
        RemotePause: 'event.remote-pause',
        RemoteSeek: 'event.remote-seek',
        RemoteSkipForward: 'event.remote-skip-forward',
        RemoteSkipBackward: 'event.remote-skip-backward',
    },
    PlaybackState: {
        Idle: 'idle',
        Ready: 'ready',
        Buffering: 'buffering',
        Ended: 'ended',
        Error: 'error',
    },
    PlayerCommand: {
        Seek: 'seek',
        PlayPause: 'playPause',
        Next: 'next',
        Previous: 'previous',
        Stop: 'stop',
        SkipForward: 'skipForward',
        SkipBackward: 'skipBackward',
    },
    default: {
        setCommands: jest.fn(),
        setupPlayer: jest.fn(),
        getActiveMediaItem: jest.fn(() => ({ mediaId: 'book:1' })),
        getPlaybackState: jest.fn(() => 'ready'),
        getProgress: jest.fn(() => ({ position: 0, duration: 0, buffered: 0, cached: 0 })),
        isPlaying: jest.fn(() => false),
        addEventListener: jest.fn(() => ({ remove: jest.fn() })),
        setMediaItem: jest.fn(),
    },
}));

jest.mock('expo-audio', () => ({
    createAudioPlayer: jest.fn(() => ({
        ...mockPianoPlayer,
        isLoaded: true,
        isBuffering: false,
        currentStatus: {
            playing: false,
            currentTime: 30,
            duration: 180,
            isLoaded: true,
            isBuffering: false,
            playbackState: 'ready',
            timeControlStatus: 'paused',
            reasonForWaitingToPlay: null,
            error: null,
        },
        addListener: jest.fn(),
        replace: jest.fn(),
    })),
    setAudioModeAsync: jest.fn(async () => undefined),
}));

jest.mock('@/hooks/useTabBarMediaTrack', () => ({
    markMediaPlayed: jest.fn(),
}));

const trackPlayerModule = jest.requireMock('@rntp/player') as {
    default: { setCommands: jest.Mock };
};

function loadTrackPlayer() {
    let loaded: typeof import('@/constants/trackPlayer');
    jest.isolateModules(() => {
        loaded = require('@/constants/trackPlayer');
    });
    return loaded!;
}

const hymn = {
    mediaId: 'book:1',
    url: 'https://example.com/1.mp3',
    title: 'Hymn',
    artist: 'Piano',
};

describe('piano remote commands', () => {
    const originalOS = Platform.OS;
    const realSetTimeout = global.setTimeout.bind(global);

    beforeEach(() => {
        jest.spyOn(console, 'log').mockImplementation(() => undefined);
        jest.spyOn(global, 'setTimeout').mockImplementation((handler, timeout, ...args) => {
            if (timeout === 250 || timeout === 1000) {
                return 0 as unknown as ReturnType<typeof setTimeout>;
            }
            return realSetTimeout(handler as TimerHandler, timeout as number, ...args);
        });
        mockPianoPlayer.playing = false;
        mockPianoPlayer.currentTime = 30;
        mockPianoPlayer.duration = 180;
        mockPianoPlayer.play.mockClear();
        mockPianoPlayer.pause.mockClear();
        mockPianoPlayer.seekTo.mockClear();
        mockPianoPlayer.setActiveForLockScreen.mockClear();
        trackPlayerModule.default.setCommands.mockClear();
    });

    afterEach(() => {
        jest.restoreAllMocks();
        Platform.OS = originalOS;
    });

    it('lets iOS lock-screen controls drive expo-audio instead of TrackPlayer', () => {
        Platform.OS = 'ios';
        const { trackPlayerCommands } = loadTrackPlayer();

        expect(trackPlayerCommands().handling).toBe('js');
    });

    it('keeps Android remote commands on the native player', () => {
        Platform.OS = 'android';
        const { trackPlayerCommands } = loadTrackPlayer();

        expect(trackPlayerCommands().handling).toBe('native');
    });

    it('does not start a second copy when the iOS lock screen resumes playback', async () => {
        Platform.OS = 'ios';
        const { handlePianoRemoteCommand, loadPianoTrack } = loadTrackPlayer();
        await loadPianoTrack(hymn, () => true);

        await handlePianoRemoteCommand({ type: Event.RemotePlay });
        expect(mockPianoPlayer.play).toHaveBeenCalledTimes(1);
        expect(mockPianoPlayer.setActiveForLockScreen).toHaveBeenCalledWith(
            true,
            expect.objectContaining({ title: 'Hymn' }),
            expect.objectContaining({ showSeekForward: true, showSeekBackward: true }),
        );

        mockPianoPlayer.play.mockClear();
        mockPianoPlayer.pause.mockClear();
        mockPianoPlayer.seekTo.mockClear();

        await handlePianoRemoteCommand({ type: Event.RemotePause });
        await handlePianoRemoteCommand({ type: Event.RemotePlay });
        await handlePianoRemoteCommand({ type: Event.RemoteSkipForward, interval: 10 });
        await handlePianoRemoteCommand({ type: Event.RemoteSeek, position: 12 });

        expect(mockPianoPlayer.play).not.toHaveBeenCalled();
        expect(mockPianoPlayer.pause).not.toHaveBeenCalled();
        expect(mockPianoPlayer.seekTo).not.toHaveBeenCalled();
    });

    it('still applies a remote command before the lock screen player is active', async () => {
        Platform.OS = 'ios';
        const { handlePianoRemoteCommand, loadPianoTrack } = loadTrackPlayer();
        await loadPianoTrack(hymn, () => true);

        await handlePianoRemoteCommand({ type: Event.RemoteSkipForward, interval: 10 });

        expect(mockPianoPlayer.seekTo).toHaveBeenCalledWith(40);
    });

    it('reattaches the lock screen after TrackPlayer resets the command center', async () => {
        Platform.OS = 'ios';
        const { configureTrackPlayerCommands, handlePianoRemoteCommand, loadPianoTrack } = loadTrackPlayer();
        await loadPianoTrack(hymn, () => true);
        await handlePianoRemoteCommand({ type: Event.RemotePlay });
        mockPianoPlayer.setActiveForLockScreen.mockClear();

        configureTrackPlayerCommands();

        expect(trackPlayerModule.default.setCommands).toHaveBeenCalledWith(
            expect.objectContaining({ handling: 'js' }),
        );
        expect(mockPianoPlayer.setActiveForLockScreen).toHaveBeenCalledWith(
            true,
            expect.objectContaining({ title: 'Hymn' }),
            expect.anything(),
        );
    });
});
