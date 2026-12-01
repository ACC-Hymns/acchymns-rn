import { BookSummary } from '@/constants/types';
import { loadHymnals } from '@/scripts/hymnals';
import { getOrCreateStableUserId } from '@/scripts/userIdentity';
import { useQuery } from '@tanstack/react-query';

export const installedHymnalsQueryKey = ['installed-hymnals'] as const;
export const stableUserIdQueryKey = ['stable-user-id'] as const;

export function useInstalledHymnals() {
    return useQuery({
        queryKey: installedHymnalsQueryKey,
        queryFn: loadHymnals,
        retry: 3,
    });
}

export function useStableUserId() {
    return useQuery({
        queryKey: stableUserIdQueryKey,
        queryFn: getOrCreateStableUserId,
        retry: 3,
    });
}

export type InstalledHymnalsData = Record<string, BookSummary>;