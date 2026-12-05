import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        multiGet: jest.fn(async () => []),
        multiSet: jest.fn(async () => undefined),
        multiRemove: jest.fn(async () => undefined),
        getItem: jest.fn(async () => null),
        setItem: jest.fn(async () => undefined),
        removeItem: jest.fn(async () => undefined),
    },
}));
import { renderHook, waitFor } from '@testing-library/react-native';
import { HymnalContext, HymnalContextType } from '@/constants/context';
import { BookSummary } from '@/constants/types';
import {
    buildHymnalUpdatesQueryKey,
    fetchHymnalReleaseData,
    getAvailableHymnals,
    HymnalReleaseCache,
    optimisticallyMarkHymnalUpToDate,
    sortHymnalsByPreferredOrder,
    useHymnalUpdates,
} from '@/hooks/useHymnalUpdates';
import type { RemoteHymnalPackage } from '@/scripts/hymnalUpdates';

jest.mock('@/scripts/hymnalUpdates', () => {
    const actual = jest.requireActual('@/scripts/hymnalUpdates');
    return {
        ...actual,
        fetchHymnalReleaseData: jest.fn(),
    };
});

const fetchRelease = jest.mocked(fetchHymnalReleaseData);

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

function remote(id: string, sha256: string): RemoteHymnalPackage {
    return {
        id,
        size: 10,
        downloadUrl: `https://example.com/${id}.zip`,
        sha256,
    };
}

function createTestQueryClient() {
    return new QueryClient({
        defaultOptions: {
            queries: { retry: false, gcTime: Infinity },
        },
    });
}

function withHymnalQuery(client: QueryClient, hymnal: HymnalContextType) {
    return function HymnalQueryWrapper({ children }: { children: React.ReactNode }) {
        return React.createElement(
            QueryClientProvider,
            { client },
            React.createElement(HymnalContext.Provider, { value: hymnal }, children),
        );
    };
}

describe('buildHymnalUpdatesQueryKey', () => {
    it('uses an empty release preference when the tag is missing or blank', () => {
        expect(buildHymnalUpdatesQueryKey(null)).toEqual(['hymnal-updates', '']);
        expect(buildHymnalUpdatesQueryKey(undefined)).toEqual(['hymnal-updates', '']);
        expect(buildHymnalUpdatesQueryKey('   ')).toEqual(['hymnal-updates', '']);
    });

    it('trims a release tag into the query key', () => {
        expect(buildHymnalUpdatesQueryKey(' 2024.1 ')).toEqual(['hymnal-updates', '2024.1']);
    });
});

describe('optimisticallyMarkHymnalUpToDate', () => {
    it('returns undefined and leaves the cache empty when there is no data', () => {
        const client = createTestQueryClient();
        const key = buildHymnalUpdatesQueryKey(null);

        expect(optimisticallyMarkHymnalUpToDate(client, key, 'ZH', 'sha256:abc')).toBeUndefined();
        expect(client.getQueryData(key)).toBeUndefined();
    });

    it('stores a normalized digest and an ISO install time', () => {
        const client = createTestQueryClient();
        const key = buildHymnalUpdatesQueryKey('2024.1');
        const current: HymnalReleaseCache = {
            release: {
                tag_name: '2024.1',
                published_at: '2024-01-01T00:00:00.000Z',
                assets: [],
            },
            resolvedReleaseTag: '2024.1',
            bookSummaries: [],
            remoteHymnals: [],
            installedDigests: {
                GH: { digest: 'keep', installedAt: '2020-01-01T00:00:00.000Z' },
            },
        };
        client.setQueryData(key, current);

        optimisticallyMarkHymnalUpToDate(client, key, 'ZH', 'SHA256:AbC');

        const next = client.getQueryData<HymnalReleaseCache>(key);
        expect(next?.resolvedReleaseTag).toBe('2024.1');
        expect(next?.installedDigests.GH).toEqual(current.installedDigests.GH);
        expect(next?.installedDigests.ZH.digest).toBe('abc');
        expect(next?.installedDigests.ZH.installedAt).toMatch(
            /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
        );
    });
});

describe('getAvailableHymnals', () => {
    it('filters hymnals whose short name is already installed', () => {
        const bookData = {
            gospel: book('GH'),
            keyedAsZh: book('Zion'),
        };
        const packages = [remote('GH', 'aaa'), remote('ZH', 'bbb'), remote('Zion', 'ccc')];

        expect(getAvailableHymnals(packages, bookData).map((item) => item.id)).toEqual(['ZH']);
        expect(getAvailableHymnals([], bookData)).toEqual([]);
        expect(getAvailableHymnals(packages, {}).map((item) => item.id)).toEqual(['GH', 'ZH', 'Zion']);
    });
});

describe('sortHymnalsByPreferredOrder', () => {
    it('orders known hymnal ids and sorts unknown ids after them', () => {
        const hymnals = [
            { id: 'm' },
            { id: 'JH' },
            { id: 'AA' },
            { id: 'GH' },
            { id: 'b' },
            { id: 'ZH' },
        ];

        expect(sortHymnalsByPreferredOrder(hymnals).map((item) => item.id)).toEqual([
            'ZH',
            'GH',
            'JH',
            'AA',
            'b',
            'm',
        ]);
        expect(hymnals.map((item) => item.id)).toEqual(['m', 'JH', 'AA', 'GH', 'b', 'ZH']);
        expect(sortHymnalsByPreferredOrder([])).toEqual([]);
    });
});

describe('useHymnalUpdates', () => {
    beforeEach(() => {
        fetchRelease.mockReset();
    });

    it('does not fetch while disabled', async () => {
        const client = createTestQueryClient();
        const rendered = await renderHook(() => useHymnalUpdates(false), {
            wrapper: withHymnalQuery(client, {
                BOOK_DATA: { ZH: book('ZH') },
                hymnalReleaseTag: '2024.1',
            } as HymnalContextType),
        });

        expect(typeof rendered.result.current.status).toBe('string');
        expect(rendered.result.current.fetchStatus).toBe('idle');
        expect(rendered.result.current.data).toBeUndefined();
        expect(fetchRelease).not.toHaveBeenCalled();
    });

    it('derives outdated hymnals from the release cache', async () => {
        const zh = remote('ZH', 'aaa');
        const gh = remote('GH', 'bbb');
        fetchRelease.mockResolvedValue({
            release: {
                tag_name: '2024.1',
                published_at: '2024-01-01T00:00:00.000Z',
                assets: [],
            },
            resolvedReleaseTag: '2024.1',
            bookSummaries: [],
            remoteHymnals: [zh, gh],
            outdatedHymnals: [zh],
            installedDigests: {
                ZH: { digest: 'aaa', installedAt: '2020-01-01T00:00:00.000Z' },
                GH: { digest: 'old', installedAt: '2020-01-01T00:00:00.000Z' },
            },
        });

        const client = createTestQueryClient();
        const rendered = await renderHook(() => useHymnalUpdates(true), {
            wrapper: withHymnalQuery(client, {
                BOOK_DATA: {
                    ZH: book('ZH'),
                    GH: book('GH'),
                    HS: book('HS'),
                },
                hymnalReleaseTag: '2024.1',
            } as HymnalContextType),
        });

        await waitFor(() => {
            expect(rendered.result.current.data?.outdatedHymnals.map((item) => item.id)).toEqual(['GH']);
        });
        expect(fetchRelease).toHaveBeenCalledWith(['ZH', 'GH', 'HS'], '2024.1');
        expect(rendered.result.current.data?.resolvedReleaseTag).toBe('2024.1');
    });
});
