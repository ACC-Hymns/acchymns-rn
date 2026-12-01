import { Bookmark } from '@/constants/types';
import { loadBookmarks, saveBookmarks } from '@/scripts/bookmarkStorage';
import { QueryClient, useQuery } from '@tanstack/react-query';

export const bookmarksQueryKey = ['bookmarks'] as const;

export function useStoredBookmarks() {
    return useQuery({
        queryKey: bookmarksQueryKey,
        queryFn: loadBookmarks,
    });
}

export async function updateStoredBookmarks(
    queryClient: QueryClient,
    updater: (prev: Bookmark[]) => Bookmark[],
): Promise<Bookmark[]> {
    const prev = queryClient.getQueryData<Bookmark[]>(bookmarksQueryKey) ?? [];
    const next = updater(prev);
    queryClient.setQueryData(bookmarksQueryKey, next);
    await saveBookmarks(next);
    return next;
}