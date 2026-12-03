import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookSummary, SongList } from '@/constants/types';
import { resolveSongDocument, SongDocumentSource } from '@/scripts/song-document';
import { logSongLoad } from '@/scripts/songLoadLog';

type UseSongDocumentArgs = {
    book?: BookSummary;
    songs?: SongList;
    songId?: string;
    invertSheetMusic: boolean;
    theme: 'light' | 'dark';
};

export function useSongDocument({
    book,
    songs,
    songId,
    invertSheetMusic,
    theme,
}: UseSongDocumentArgs) {
    const bookShortId = book?.name.short;
    const enabled = Boolean(book && songs && songId);

    const {
        data,
        isLoading,
        isFetching,
        refetch,
    } = useQuery({
        queryKey: ['song-document', bookShortId, songId],
        queryFn: async () => {
            logSongLoad('document: query start', { bookId: bookShortId, songId });
            try {
                const source = await resolveSongDocument(book!, songId!);
                logSongLoad('document: query done', {
                    bookId: bookShortId,
                    songId,
                    kind: source.kind,
                });
                return source;
            } catch (error) {
                logSongLoad('document: query failed', {
                    bookId: bookShortId,
                    songId,
                    message: error instanceof Error ? error.message : String(error),
                });
                throw error;
            }
        },
        enabled,
    });

    const shouldInvert = invertSheetMusic && theme === 'dark';

    const notes = songs && songId ? songs[songId]?.notes : undefined;
    const songNotes = useMemo(
        () => (notes && notes.length > 0 ? [...notes].reverse() : []),
        [notes],
    );

    const source: SongDocumentSource | undefined = enabled ? data : undefined;

    const loading = enabled && !source && (isLoading || isFetching);

    const reload = useCallback(async () => {
        if (!enabled) {
            return;
        }
        await refetch();
    }, [enabled, refetch]);

    return {
        source,
        songNotes,
        loading,
        shouldInvert,
        reload,
    };
}