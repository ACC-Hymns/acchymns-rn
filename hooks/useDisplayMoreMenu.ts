import { Platform, Share } from 'react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useI18n } from '@/hooks/useI18n';
import { useSongData } from '@/hooks/useSongData';
import { hasBookmark, toggleBookmark } from '@/scripts/bookmarks';
import { updateStoredBookmarks, useStoredBookmarks } from '@/hooks/useStoredBookmarks';

type UseDisplayMoreMenuOptions = {
    bookId: string;
    songId?: string;
    onReportIssuePress?: () => void;
};

export function useDisplayMoreMenu({
    bookId,
    songId,
    onReportIssuePress,
}: UseDisplayMoreMenuOptions) {
    const i18n = useI18n();
    const queryClient = useQueryClient();
    const bookmarksQuery = useStoredBookmarks();
    const existingBookmarks = bookmarksQuery.data ?? [];
    const { song: songData } = useSongData(bookId, songId ?? '');
    const [nativeMenuKey, setNativeMenuKey] = useState(0);
    const [menuInstanceId, setMenuInstanceId] = useState(0);
    const reportOpenTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const bookmark = { book: bookId, number: songId ?? '' };
    const isBookmarked = hasBookmark(existingBookmarks, bookmark);

    const toggleSavedBookmark = useCallback(async () => {
        const nextBookmark = { book: bookId, number: songId ?? '' };
        await updateStoredBookmarks(queryClient, (prev) =>
            toggleBookmark(prev, nextBookmark),
        );
    }, [queryClient, bookId, songId]);

    const shareSong = useCallback(async () => {
        await Share.share({
            title: `${songData?.title}`,
            message: `https://acchymns.app/display/${bookId}/${songId}`,
        });
    }, [bookId, songId, songData?.title]);

    const clearPendingReportOpen = useCallback(() => {
        if (reportOpenTimeoutRef.current) {
            clearTimeout(reportOpenTimeoutRef.current);
            reportOpenTimeoutRef.current = null;
        }
    }, []);

    const openReportIssueAfterMenuCloses = useCallback(() => {
        requestIdleCallback(() => {
            clearPendingReportOpen();
            setNativeMenuKey((k) => k + 1);
            const delay = Platform.OS === 'ios' ? 350 : 120;
            reportOpenTimeoutRef.current = setTimeout(() => {
                reportOpenTimeoutRef.current = null;
                onReportIssuePress?.();
            }, delay);
        });
    }, [clearPendingReportOpen, onReportIssuePress]);

    useEffect(() => {
        return () => {
            clearPendingReportOpen();
        };
    }, [clearPendingReportOpen]);

    const bumpNativeMenuKey = useCallback(() => {
        setNativeMenuKey((k) => k + 1);
    }, []);

    const bumpMenuInstanceId = useCallback(() => {
        setMenuInstanceId((id) => id + 1);
    }, []);

    return {
        i18n,
        isBookmarked,
        songData: songData ?? null,
        nativeMenuKey,
        menuInstanceId,
        toggleBookmark: toggleSavedBookmark,
        shareSong,
        openReportIssueAfterMenuCloses,
        bumpNativeMenuKey,
        bumpMenuInstanceId,
        bookmarkLabel: isBookmarked ? i18n.t('removeBookmark') : i18n.t('saveBookmark'),
    };
}