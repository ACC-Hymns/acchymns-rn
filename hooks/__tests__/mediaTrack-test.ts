import TrackPlayer, { Event, type MediaItem } from '@rntp/player';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import {
    markMediaPlayed,
    subscribeMediaPlayed,
    useTabBarMediaTrack,
} from '@/hooks/useTabBarMediaTrack';

type MediaListener = (event?: { playing?: boolean }) => void;

const mockMediaListeners = new Map<string, Set<MediaListener>>();

jest.mock('@rntp/player', () => ({
    __esModule: true,
    Event: {
        PlaybackStateChanged: 'event.playback-state-changed',
        IsPlayingChanged: 'event.is-playing-changed',
        MediaItemTransition: 'event.media-item-transition',
        QueueChanged: 'event.queue-changed',
    },
    default: {
        getActiveMediaItem: jest.fn(() => null),
        isPlaying: jest.fn(() => false),
        getPlaybackState: jest.fn(async () => ({ state: 'ready' })),
        getActiveMediaItemIndex: jest.fn(() => 0),
        getQueue: jest.fn(async () => []),
        addEventListener: jest.fn((event: string, listener: MediaListener) => {
            const listeners = mockMediaListeners.get(event) ?? new Set<MediaListener>();
            listeners.add(listener);
            mockMediaListeners.set(event, listeners);
            return {
                remove: jest.fn(() => {
                    listeners.delete(listener);
                }),
            };
        }),
    },
}));

const player = TrackPlayer as typeof TrackPlayer & {
    getActiveMediaItem: jest.Mock;
    isPlaying: jest.Mock;
    getPlaybackState: jest.Mock;
    getActiveMediaItemIndex: jest.Mock;
    getQueue: jest.Mock;
    addEventListener: jest.Mock;
};

let mediaSeq = 0;

function nextMediaId(prefix: string) {
    mediaSeq += 1;
    return `${prefix}-${mediaSeq}`;
}

function mediaItem(mediaId: string, title = 'Song'): MediaItem {
    return {
        mediaId,
        url: `https://example.com/${mediaId}.mp3`,
        title,
    };
}

async function emitMedia(event: string, payload?: { playing?: boolean }) {
    const listeners = [...(mockMediaListeners.get(event) ?? [])];
    await act(async () => {
        listeners.forEach((listener) => listener(payload));
    });
}

describe('markMediaPlayed', () => {
    it('ignores empty and duplicate ids and stops after unsubscribe', () => {
        const listener = jest.fn();
        const unsubscribe = subscribeMediaPlayed(listener);
        const id = nextMediaId('mark');

        markMediaPlayed(null);
        markMediaPlayed(undefined);
        markMediaPlayed('');
        expect(listener).not.toHaveBeenCalled();

        markMediaPlayed(id);
        expect(listener).toHaveBeenCalledTimes(1);
        markMediaPlayed(id);
        expect(listener).toHaveBeenCalledTimes(1);

        unsubscribe();
        markMediaPlayed(nextMediaId('mark'));
        expect(listener).toHaveBeenCalledTimes(1);
    });
});

describe('useTabBarMediaTrack', () => {
    beforeEach(() => {
        mockMediaListeners.clear();
        player.getActiveMediaItem.mockReset();
        player.getActiveMediaItem.mockReturnValue(null);
        player.isPlaying.mockReset();
        player.isPlaying.mockReturnValue(false);
        player.getPlaybackState.mockReset();
        player.getPlaybackState.mockResolvedValue({ state: 'ready' });
        player.getActiveMediaItemIndex.mockReset();
        player.getActiveMediaItemIndex.mockReturnValue(0);
        player.getQueue.mockReset();
        player.getQueue.mockResolvedValue([]);
        player.addEventListener.mockClear();
    });

    it('does not read playback when watch is false', async () => {
        const rendered = await renderHook(() => useTabBarMediaTrack(false));
        await act(async () => {
            await Promise.resolve();
        });

        expect(rendered.result.current).toBeNull();
        expect(player.getActiveMediaItem).not.toHaveBeenCalled();
        expect(player.addEventListener).not.toHaveBeenCalled();
    });

    it('returns null for an unplayed item and the item once it has played', async () => {
        const unplayedId = nextMediaId('unplayed');
        player.getActiveMediaItem.mockReturnValue(mediaItem(unplayedId));

        const unplayed = await renderHook(() => useTabBarMediaTrack(true));
        await waitFor(() => {
            expect(player.getActiveMediaItem).toHaveBeenCalled();
        });
        expect(unplayed.result.current).toBeNull();
        expect(player.getPlaybackState).toHaveBeenCalled();
        expect(player.getQueue).toHaveBeenCalled();
        expect(player.getActiveMediaItemIndex).toHaveBeenCalled();

        const playedId = nextMediaId('played');
        markMediaPlayed(playedId);
        player.getActiveMediaItem.mockReturnValue(mediaItem(playedId, 'Played'));
        const played = await renderHook(() => useTabBarMediaTrack(true));
        await waitFor(() => {
            expect(played.result.current).toEqual(mediaItem(playedId, 'Played'));
        });
    });

    it('remembers the active item when playback is already playing', async () => {
        const id = nextMediaId('live');
        player.isPlaying.mockReturnValue(true);
        player.getActiveMediaItem.mockReturnValue(mediaItem(id, 'Live'));

        const rendered = await renderHook(() => useTabBarMediaTrack(true));
        await waitFor(() => {
            expect(rendered.result.current).toEqual(mediaItem(id, 'Live'));
        });
    });

    it('returns null when the active item has no media id', async () => {
        player.isPlaying.mockReturnValue(true);
        player.getActiveMediaItem.mockReturnValue({ url: 'https://example.com/bare.mp3' });

        const rendered = await renderHook(() => useTabBarMediaTrack(true));
        await waitFor(() => {
            expect(player.getActiveMediaItem).toHaveBeenCalled();
        });
        expect(rendered.result.current).toBeNull();
    });

    it('marks the active item when playback starts and removes listeners on unmount', async () => {
        const id = nextMediaId('event');
        player.getActiveMediaItem.mockReturnValue(mediaItem(id, 'Event'));
        const rendered = await renderHook(() => useTabBarMediaTrack(true));
        await waitFor(() => {
            expect(player.addEventListener).toHaveBeenCalledWith(Event.PlaybackStateChanged, expect.any(Function));
        });
        expect(rendered.result.current).toBeNull();

        expect(player.addEventListener).toHaveBeenCalledWith(Event.IsPlayingChanged, expect.any(Function));
        expect(player.addEventListener).toHaveBeenCalledWith(Event.MediaItemTransition, expect.any(Function));
        expect(player.addEventListener).toHaveBeenCalledWith(Event.QueueChanged, expect.any(Function));

        await emitMedia(Event.IsPlayingChanged, { playing: false });
        expect(rendered.result.current).toBeNull();

        await emitMedia(Event.IsPlayingChanged, { playing: true });
        await waitFor(() => {
            expect(rendered.result.current).toEqual(mediaItem(id, 'Event'));
        });

        await emitMedia(Event.PlaybackStateChanged);
        await emitMedia(Event.MediaItemTransition);
        await emitMedia(Event.QueueChanged);

        const removes = player.addEventListener.mock.results.map(
            (result) => result.value.remove as jest.Mock,
        );
        await rendered.unmount();
        removes.forEach((remove) => {
            expect(remove).toHaveBeenCalled();
        });
    });

    it('returns null again when watch is turned off', async () => {
        const id = nextMediaId('toggle');
        markMediaPlayed(id);
        player.getActiveMediaItem.mockReturnValue(mediaItem(id));
        const rendered = await renderHook(
            (watch: boolean) => useTabBarMediaTrack(watch),
            { initialProps: true },
        );
        await waitFor(() => {
            expect(rendered.result.current?.mediaId).toBe(id);
        });

        await rendered.rerender(false);
        expect(rendered.result.current).toBeNull();
    });

    it('warns when the debug playback snapshot fails', async () => {
        const id = nextMediaId('debug');
        markMediaPlayed(id);
        player.getActiveMediaItem.mockReturnValue(mediaItem(id, 'Debug'));
        player.getPlaybackState.mockRejectedValue(new Error('snapshot failed'));
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

        const rendered = await renderHook(() => useTabBarMediaTrack(true));
        await waitFor(() => {
            expect(rendered.result.current).toEqual(mediaItem(id, 'Debug'));
        });
        await waitFor(() => {
            expect(warn).toHaveBeenCalledWith(
                '[MediaBottomAccessory:state] refresh failed',
                expect.any(Error),
            );
        });
        warn.mockRestore();
    });
});
