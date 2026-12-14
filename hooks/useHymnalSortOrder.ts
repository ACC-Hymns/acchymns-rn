import { loadHymnalSortOrder, saveHymnalSortOrder } from '@/scripts/hymnalSortStorage';
import { QueryClient, useQuery } from '@tanstack/react-query';

export const hymnalSortOrderQueryKey = ['hymnal-sort-order'] as const;

export type HymnalSortOrderCache = { order: string[]; isValid: boolean };

export function useHymnalSortOrder() {
    return useQuery({
        queryKey: hymnalSortOrderQueryKey,
        queryFn: loadHymnalSortOrder,
    });
}

export async function updateHymnalSortOrderCache(
    queryClient: QueryClient,
    next: string[],
): Promise<void> {
    queryClient.setQueryData<HymnalSortOrderCache>(hymnalSortOrderQueryKey, {
        order: next,
        isValid: true,
    });
    await saveHymnalSortOrder(next);
}