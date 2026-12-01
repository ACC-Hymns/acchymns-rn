import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookSummary, SongList } from '@/constants/types';
import { resolveSongDocument, SongDocumentSource } from '@/scripts/song-document';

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
        queryFn: () => resolveSongDocument(book!, songId!),
        enabled,
    });

    const shouldInvert = invertSheetMusic && theme === 'dark';

    const notes = songs && songId && songs[songId]?.notes;
    const songNotes = notes ? [...notes].reverse() : [];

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