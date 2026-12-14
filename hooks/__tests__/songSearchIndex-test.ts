import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import { BookSummary } from '@/constants/types';
import { getSongData } from '@/scripts/hymnals';
import {
    invalidateSongCatalog,
    removeSongCatalog,
    useSongSearchIndex,
} from '@/hooks/useSongSearchIndex';

jest.mock('@/scripts/hymnals', () => ({
    getSongData: jest.fn(),
}));

const mockedGetSongData = jest.mocked(getSongData);

function book(short: string): BookSummary {
    return {
        name: { short, medium: short, long: short },
        primaryColor: '#000000',
        secondaryColor: '#ffffff',
        fileExtension: 'pdf',
        addOn: false,
        indexAvailable: false,
    };
}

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

describe('invalidateSongCatalog', () => {
    it('invalidates song data, the book index, and the search index', async () => {
        const client = createTestQueryClient();
        const invalidate = jest.spyOn(client, 'invalidateQueries');

        await invalidateSongCatalog(client, 'GH');
        expect(invalidate).toHaveBeenCalledWith({ queryKey: ['song-data', 'GH'] });
        expect(invalidate).toHaveBeenCalledWith({ queryKey: ['book-index', 'GH'] });
        expect(invalidate).toHaveBeenCalledWith({ queryKey: ['song-search-index'] });

        invalidate.mockClear();
        await invalidateSongCatalog(client);
        expect(invalidate).toHaveBeenCalledWith({ queryKey: ['song-data'] });
        expect(invalidate).toHaveBeenCalledWith({ queryKey: ['book-index'] });
        expect(invalidate).toHaveBeenCalledWith({ queryKey: ['song-search-index'] });
    });
});

describe('removeSongCatalog', () => {
    it('keeps the search index when a single book is removed', () => {
        const client = createTestQueryClient();
        const remove = jest.spyOn(client, 'removeQueries');

        removeSongCatalog(client, 'GH');
        expect(remove).toHaveBeenCalledWith({ queryKey: ['song-data', 'GH'] });
        expect(remove).toHaveBeenCalledWith({ queryKey: ['book-index', 'GH'] });
        expect(remove).not.toHaveBeenCalledWith({ queryKey: ['song-search-index'] });

        remove.mockClear();
        removeSongCatalog(client);
        expect(remove).toHaveBeenCalledWith({ queryKey: ['song-data'] });
        expect(remove).toHaveBeenCalledWith({ queryKey: ['book-index'] });
        expect(remove).toHaveBeenCalledWith({ queryKey: ['song-search-index'] });
    });
});

describe('useSongSearchIndex', () => {
    beforeEach(() => {
        mockedGetSongData.mockReset();
    });

    it('does not fetch when books are missing or empty', async () => {
        const client = createTestQueryClient();
        const missing = await renderHook(() => useSongSearchIndex(undefined), {
            wrapper: withQuery(client),
        });
        expect(missing.result.current.fetchStatus).toBe('idle');

        const emptyClient = createTestQueryClient();
        const empty = await renderHook(() => useSongSearchIndex({}), {
            wrapper: withQuery(emptyClient),
        });
        expect(empty.result.current.fetchStatus).toBe('idle');

        const blankClient = createTestQueryClient();
        const books = { GH: undefined } as unknown as Record<string, BookSummary>;
        const blank = await renderHook(() => useSongSearchIndex(books), {
            wrapper: withQuery(blankClient),
        });
        expect(blank.result.current.fetchStatus).toBe('idle');
        expect(mockedGetSongData).not.toHaveBeenCalled();
    });

    it('indexes songs returned for each installed book', async () => {
        const gh = book('GH');
        const zh = book('ZH');
        mockedGetSongData.mockImplementation(async (id: string) => {
            if (id === 'GH') {
                return {
                    '4': { title: 'Amazing, Grace', first_line: 'How sweet the sound' },
                };
            }
            return null;
        });

        const books = {
            ZH: zh,
            GH: gh,
            missing: undefined,
        } as unknown as Record<string, BookSummary>;
        const client = createTestQueryClient();
        const rendered = await renderHook(() => useSongSearchIndex(books), {
            wrapper: withQuery(client),
        });

        await waitFor(() => {
            expect(rendered.result.current.data).toEqual([
                expect.objectContaining({
                    title: 'Amazing, Grace',
                    number: '4',
                    stripped_title: 'amazing grace',
                    stripped_first_line: 'how sweet the sound',
                    book: gh,
                }),
            ]);
        });
        expect(mockedGetSongData).toHaveBeenCalledWith('GH');
        expect(mockedGetSongData).toHaveBeenCalledWith('ZH');
        expect(mockedGetSongData).not.toHaveBeenCalledWith('missing');
    });
});
