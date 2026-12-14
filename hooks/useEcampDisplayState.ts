import {
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
    useSyncExternalStore,
} from 'react';
import { useGlobalSearchParams, usePathname } from 'expo-router';
import { useQuery } from '@tanstack/react-query';

import { HymnalContext } from '@/constants/context';
import { BookSummary, SongList } from '@/constants/types';
import {
    EcampDisplayState,
    ecampDisplaySongKey,
    ecampDisplayStateKey,
    ecampDisplayStatesEqual,
    findBookForDisplayRecord,
    findSongNumberInList,
    isViewingEcampSong,
    mergeEcampDisplayState,
} from '@/scripts/ecampDisplay';
import {
    startEcampDisplaySubscription,
    subscribeEcampDisplayState,
} from '@/scripts/ecampDisplaySubscription';
import { getSongData } from '@/scripts/hymnals';
import { songDataQueryKey } from '@/scripts/songSearch';
import { isEcampBannerRoute } from '@/constants/ecampBanner';
import {
    dismissEcampBanner,
    getDismissedEcampSongKey,
    isEcampBannerDismissedForDisplay,
    subscribeEcampBannerDismiss,
    syncEcampBannerDismissForSongKey,
} from '@/scripts/ecampBannerDismiss';

export type EcampSongRoute = {
    bookId: string;
    number: string;
};

export function useEcampDisplayState() {
    const context = useContext(HymnalContext);
    const pathname = usePathname();
    const routeParams = useGlobalSearchParams<{ id?: string; number?: string }>();
    const routeHidden = !isEcampBannerRoute(pathname);
    const bannerEnabled = context?.recommendedHymnBannerEnabled ?? true;
    const [display, setDisplay] = useState<EcampDisplayState | null>(null);

    useSyncExternalStore(
        (onStoreChange) => subscribeEcampBannerDismiss(() => onStoreChange()),
        getDismissedEcampSongKey,
        () => null,
    );

    const book = useMemo((): BookSummary | undefined => {
        if (!display) {
            return undefined;
        }

        return findBookForDisplayRecord(display.bookMedium, context?.BOOK_DATA ?? {});
    }, [context?.BOOK_DATA, display]);

    const bookId = book?.name.short ?? '';

    const songsQuery = useQuery({
        queryKey: songDataQueryKey(bookId),
        queryFn: () => getSongData(bookId),
        enabled: Boolean(display && bookId),
    });

    const songs: SongList | null = display && songsQuery.data ? songsQuery.data : null;

    const songNumber = useMemo(() => {
        if (!display || !songsQuery.data) {
            return null;
        }

        return findSongNumberInList(songsQuery.data, display.songNumber);
    }, [display, songsQuery.data]);

    const displayKey = ecampDisplayStateKey(display);
    const songKey = ecampDisplaySongKey(display);
    const userDismissed = isEcampBannerDismissedForDisplay(display);

    const dismissBanner = useCallback(() => {
        if (!display) {
            return;
        }

        dismissEcampBanner(display);
    }, [display]);

    useEffect(() => {
        syncEcampBannerDismissForSongKey(songKey);
    }, [songKey]);

    const handleDisplayUpdate = useCallback((state: EcampDisplayState | null) => {
        if (state === null) {
            setDisplay(null);
            return;
        }

        setDisplay((previous) => {
            const merged = mergeEcampDisplayState(previous, state);
            if (ecampDisplayStatesEqual(previous, merged)) {
                return previous;
            }

            return merged;
        });
    }, []);

    const title = useMemo(() => {
        if (!songs || !songNumber) {
            return null;
        }

        return songs[songNumber]?.title ?? null;
    }, [songNumber, songs]);

    const songRoute = useMemo<EcampSongRoute | null>(() => {
        if (!book || !songNumber) {
            return null;
        }

        return {
            bookId: book.name.short,
            number: songNumber,
        };
    }, [book, songNumber]);

    const hymnalLabel = useMemo(() => {
        if (!display) {
            return null;
        }

        return book?.name.medium ?? display.bookMedium ?? null;
    }, [book, display]);

    const viewingSameSong = useMemo(() => {
        if (!display) {
            return false;
        }

        return isViewingEcampSong(
            pathname,
            routeParams,
            display,
            songRoute,
            book,
            context?.BOOK_DATA,
        );
    }, [book, context?.BOOK_DATA, display, pathname, routeParams, songRoute]);

    useEffect(() => {
        if (!bannerEnabled) {
            return;
        }

        let releaseSubscription: (() => void) | undefined;
        let cancelled = false;

        startEcampDisplaySubscription()
            .then((release) => {
                if (cancelled) {
                    release();
                    return;
                }
                releaseSubscription = release;
            })
            .catch(() => {});

        return () => {
            cancelled = true;
            if (releaseSubscription) {
                releaseSubscription();
            }
        };
    }, [bannerEnabled]);

    useEffect(() => {
        if (!bannerEnabled) {
            return;
        }

        return subscribeEcampDisplayState(handleDisplayUpdate);
    }, [bannerEnabled, handleDisplayUpdate]);

    return {
        display,
        displayKey,
        songKey,
        title,
        book,
        hymnalLabel,
        songRoute,
        viewingSameSong,
        userDismissed,
        dismissBanner,
        hidden: routeHidden || !bannerEnabled || viewingSameSong || userDismissed,
    };
}