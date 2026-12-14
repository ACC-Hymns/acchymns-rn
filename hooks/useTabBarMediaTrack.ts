import { useCallback, useEffect, useRef, useState } from 'react';
import TrackPlayer, { Event, MediaItem } from '@rntp/player';

const DEBUG_MEDIA_ACCESSORY = __DEV__;

/** Songs whose piano track has started at least once this session. Loading alone does not count. */
const playedMediaIds = new Set<string>();
const playedListeners = new Set<() => void>();

export function markMediaPlayed(mediaId: string | null | undefined): void {
    if (!mediaId || playedMediaIds.has(mediaId)) {
        return;
    }
    playedMediaIds.add(mediaId);
    playedListeners.forEach((listener) => listener());
}

export function subscribeMediaPlayed(listener: () => void): () => void {
    playedListeners.add(listener);
    return () => {
        playedListeners.delete(listener);
    };
}

function rememberPlayedTrack(item: MediaItem | null) {
    if (item?.mediaId && TrackPlayer.isPlaying()) {
        playedMediaIds.add(item.mediaId);
    }
}

function trackIfPlayed(item: MediaItem | null): MediaItem | null {
    if (!item?.mediaId || !playedMediaIds.has(item.mediaId)) {
        return null;
    }
    return item;
}

export function useTabBarMediaTrack(watch: boolean): MediaItem | null {
    const [track, setTrack] = useState<MediaItem | null>(null);
    const debugSnapshotRef = useRef<string>('');

    const refreshTrack = useCallback(async () => {
        if (!watch) {
            return;
        }
        const next = await TrackPlayer.getActiveMediaItem();
        rememberPlayedTrack(next);
        setTrack(trackIfPlayed(next));

        if (!DEBUG_MEDIA_ACCESSORY) {
            return;
        }
        try {
            const playback = await TrackPlayer.getPlaybackState();
            const index = TrackPlayer.getActiveMediaItemIndex();
            const queue = await TrackPlayer.getQueue();
            const snapshot = JSON.stringify({
                playbackState: playback,
                activeIndex: index ?? null,
                queueLen: queue?.length ?? 0,
                mediaId: next?.mediaId ?? null,
                title: next?.title ?? null,
                artist: next?.artist ?? null,
                artworkUrl: next?.artworkUrl ?? null,
            });
            if (snapshot !== debugSnapshotRef.current) {
                debugSnapshotRef.current = snapshot;
            }
        } catch (e) {
            console.warn('[MediaBottomAccessory:state] refresh failed', e);
        }
    }, [watch]);

    useEffect(() => {
        if (!watch) {
            return;
        }

        const playbackSub = TrackPlayer.addEventListener(Event.PlaybackStateChanged, () => {
            void refreshTrack();
        });
        const playingSub = TrackPlayer.addEventListener(Event.IsPlayingChanged, (event) => {
            if (event.playing) {
                const item = TrackPlayer.getActiveMediaItem();
                if (item?.mediaId) {
                    playedMediaIds.add(item.mediaId);
                }
            }
            void refreshTrack();
        });
        const transitionSub = TrackPlayer.addEventListener(Event.MediaItemTransition, () => {
            void refreshTrack();
        });
        const queueSub = TrackPlayer.addEventListener(Event.QueueChanged, () => {
            void refreshTrack();
        });
        const playedSub = subscribeMediaPlayed(() => {
            void refreshTrack();
        });

        void Promise.resolve().then(() => {
            void refreshTrack();
        });

        return () => {
            playbackSub.remove();
            playingSub.remove();
            transitionSub.remove();
            queueSub.remove();
            playedSub();
        };
    }, [watch, refreshTrack]);

    return watch ? track : null;
}
