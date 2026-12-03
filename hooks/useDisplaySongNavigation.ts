import { useCallback, useMemo } from 'react';
import { useNavigation } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { SongList } from '@/constants/types';
import type { SheetMusicSwipeDirection } from '@/components/display/sheet-music-viewer-types';

type SongNavigation = {
    setParams: (params: { number: string }) => void;
    getParent: () => SongNavigation | undefined;
    getState: () => {
        index: number;
        routes: { params?: object }[];
    };
};

function routeOwnsSongParams(params: object | undefined): boolean {
    if (!params) return false;
    return 'number' in params || 'id' in params;
}

/**
 * Update the song number on the current screen instead of replacing the route.
 * `router.replace` inserts a new stack screen, and on iPad that still plays the
 * system push (and its dimming view) even when a nested screen asked for none.
 */
function setSongNumber(navigation: SongNavigation, number: string) {
    navigation.setParams({ number });
    const seen = new Set<SongNavigation>();
    let parent = navigation.getParent();
    while (parent && !seen.has(parent)) {
        seen.add(parent);
        const state = parent.getState();
        const route = state.routes[state.index];
        if (routeOwnsSongParams(route?.params)) {
            parent.setParams({ number });
        }
        parent = parent.getParent();
    }
}

type UseDisplaySongNavigationArgs = {
    bookId: string;
    songNumber?: string;
    songs?: SongList;
};

export function useDisplaySongNavigation({
    songNumber,
    songs,
}: UseDisplaySongNavigationArgs) {
    const navigation = useNavigation() as unknown as SongNavigation;
    const songNumbers = useMemo(
        () => Object.keys(songs || {}).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
        [songs],
    );

    const currentIndex = useMemo(
        () => (songNumber ? songNumbers.indexOf(songNumber) : -1),
        [songNumber, songNumbers],
    );

    const previousSongNumber = currentIndex > 0 ? songNumbers[currentIndex - 1] : undefined;
    const nextSongNumber =
        currentIndex >= 0 && currentIndex < songNumbers.length - 1
            ? songNumbers[currentIndex + 1]
            : undefined;

    const goToSong = useCallback((number: string) => {
        setSongNumber(navigation, number);
    }, [navigation]);

    const goToPrevious = useCallback(() => {
        if (!previousSongNumber) return;
        goToSong(previousSongNumber);
    }, [goToSong, previousSongNumber]);

    const goToNext = useCallback(() => {
        if (!nextSongNumber) return;
        goToSong(nextSongNumber);
    }, [goToSong, nextSongNumber]);

    const handleHorizontalSwipe = useCallback((direction: SheetMusicSwipeDirection) => {
        if (direction === 'right' && previousSongNumber) {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            goToSong(previousSongNumber);
            return;
        }
        if (direction === 'left' && nextSongNumber) {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            goToSong(nextSongNumber);
        }
    }, [goToSong, nextSongNumber, previousSongNumber]);

    return {
        songNumbers,
        currentIndex,
        previousSongNumber,
        nextSongNumber,
        goToPrevious,
        goToNext,
        handleHorizontalSwipe,
    };
}
