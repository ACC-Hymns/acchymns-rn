import { loadRecentSearches, saveRecentSearches } from '@/scripts/recentSearchStorage';
import { QueryClient, useQuery } from '@tanstack/react-query';

export const recentSearchesQueryKey = ['recent-searches'] as const;

export function useRecentSearches() {
    return useQuery({
        queryKey: recentSearchesQueryKey,
        queryFn: loadRecentSearches,
    });
}

export async function updateRecentSearchesCache(
    queryClient: QueryClient,
    next: string[],
): Promise<void> {
    queryClient.setQueryData(recentSearchesQueryKey, next);
    await saveRecentSearches(next);
}