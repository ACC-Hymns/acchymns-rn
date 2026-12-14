import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import { Bookmark } from '@/constants/types';
import { loadBookmarks, saveBookmarks } from '@/scripts/bookmarkStorage';
import { loadHymnalSortOrder, saveHymnalSortOrder } from '@/scripts/hymnalSortStorage';
import { loadRecentSearches, saveRecentSearches } from '@/scripts/recentSearchStorage';
import {
    bookmarksQueryKey,
    updateStoredBookmarks,
    useStoredBookmarks,
} from '@/hooks/useStoredBookmarks';
import {
    hymnalSortOrderQueryKey,
    updateHymnalSortOrderCache,
    useHymnalSortOrder,
} from '@/hooks/useHymnalSortOrder';
import {
    recentSearchesQueryKey,
    updateRecentSearchesCache,
    useRecentSearches,
} from '@/hooks/useRecentSearches';

jest.mock('@/scripts/bookmarkStorage', () => ({
    loadBookmarks: jest.fn(async () => []),
    saveBookmarks: jest.fn(async () => undefined),
}));

jest.mock('@/scripts/recentSearchStorage', () => ({
    loadRecentSearches: jest.fn(async () => []),
    saveRecentSearches: jest.fn(async () => undefined),
}));

jest.mock('@/scripts/hymnalSortStorage', () => ({
    loadHymnalSortOrder: jest.fn(async () => ({ order: [], isValid: false })),
    saveHymnalSortOrder: jest.fn(async () => undefined),
}));

const grace: Bookmark = { book: 'GH', number: '12' };
const zion: Bookmark = { book: 'ZH', number: '4' };

function createTestQueryClient() {
    return new QueryClient({
        defaultOptions: {
            queries: { retry: false, gcTime: Infinity },
        },
    });
}

function withQuery(client: QueryClient) {
    return function QueryWrapper({ children }: { children: React.ReactNode }) {
        return React.createElement(QueryClientProvider, { client }, children);
    };
}

describe('updateStoredBookmarks', () => {
    beforeEach(() => {
        jest.mocked(saveBookmarks).mockClear();
    });

    it('starts from an empty list when the cache is missing', async () => {
        const client = createTestQueryClient();
        const next = await updateStoredBookmarks(client, (prev) => {
            expect(prev).toEqual([]);
            return [...prev, grace];
        });

        expect(next).toEqual([grace]);
        expect(client.getQueryData(bookmarksQueryKey)).toEqual([grace]);
        expect(saveBookmarks).toHaveBeenCalledWith([grace]);
    });

    it('updates and saves the cached bookmarks', async () => {
        const client = createTestQueryClient();
        client.setQueryData(bookmarksQueryKey, [grace]);

        const next = await updateStoredBookmarks(client, (prev) => [...prev, zion]);

        expect(next).toEqual([grace, zion]);
        expect(client.getQueryData(bookmarksQueryKey)).toEqual([grace, zion]);
        expect(saveBookmarks).toHaveBeenCalledWith([grace, zion]);
    });
});

describe('updateRecentSearchesCache', () => {
    beforeEach(() => {
        jest.mocked(saveRecentSearches).mockClear();
    });

    it('replaces the cached searches and saves them', async () => {
        const client = createTestQueryClient();
        client.setQueryData(recentSearchesQueryKey, ['old']);

        await updateRecentSearchesCache(client, ['grace', 'zion']);

        expect(client.getQueryData(recentSearchesQueryKey)).toEqual(['grace', 'zion']);
        expect(saveRecentSearches).toHaveBeenCalledWith(['grace', 'zion']);

        await updateRecentSearchesCache(client, []);
        expect(client.getQueryData(recentSearchesQueryKey)).toEqual([]);
        expect(saveRecentSearches).toHaveBeenCalledWith([]);
    });
});

describe('updateHymnalSortOrderCache', () => {
    beforeEach(() => {
        jest.mocked(saveHymnalSortOrder).mockClear();
    });

    it('stores the order as a valid cache and saves it', async () => {
        const client = createTestQueryClient();
        client.setQueryData(hymnalSortOrderQueryKey, { order: ['GH'], isValid: false });

        await updateHymnalSortOrderCache(client, ['ZH', 'GH']);

        expect(client.getQueryData(hymnalSortOrderQueryKey)).toEqual({
            order: ['ZH', 'GH'],
            isValid: true,
        });
        expect(saveHymnalSortOrder).toHaveBeenCalledWith(['ZH', 'GH']);
    });
});

describe('storage query hooks', () => {
    it('loads bookmarks, recent searches, and hymnal sort order', async () => {
        jest.mocked(loadBookmarks).mockResolvedValue([grace]);
        jest.mocked(loadRecentSearches).mockResolvedValue(['grace']);
        jest.mocked(loadHymnalSortOrder).mockResolvedValue({ order: ['ZH'], isValid: true });

        const bookmarks = await renderHook(() => useStoredBookmarks(), {
            wrapper: withQuery(createTestQueryClient()),
        });
        const searches = await renderHook(() => useRecentSearches(), {
            wrapper: withQuery(createTestQueryClient()),
        });
        const sortOrder = await renderHook(() => useHymnalSortOrder(), {
            wrapper: withQuery(createTestQueryClient()),
        });

        expect(typeof bookmarks.result.current.status).toBe('string');
        expect(typeof searches.result.current.status).toBe('string');
        expect(typeof sortOrder.result.current.status).toBe('string');

        await waitFor(() => {
            expect(bookmarks.result.current.data).toEqual([grace]);
            expect(searches.result.current.data).toEqual(['grace']);
            expect(sortOrder.result.current.data).toEqual({ order: ['ZH'], isValid: true });
        });
    });
});
