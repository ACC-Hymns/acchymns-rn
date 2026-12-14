import React from 'react';
import { Share } from 'react-native';
import { QueryClient, QueryClientProvider, notifyManager } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFeatureFlagVariantKey } from 'posthog-react-native';
import { useGlobalSearchParams, useNavigation, usePathname } from 'expo-router';
import { getLocales } from 'expo-localization';
import { HymnalContext, HymnalContextType } from '@/constants/context';
import { isIOS26DesignEnabled } from '@/constants/iosDesign';
import { BookIndex, BookSummary, SongList } from '@/constants/types';
import { validate_token } from '@/scripts/broadcast';
import { loadBookmarks, saveBookmarks } from '@/scripts/bookmarkStorage';
import {
    dismissEcampBanner,
    isEcampBannerDismissedForDisplay,
    syncEcampBannerDismissForSongKey,
} from '@/scripts/ecampBannerDismiss';
import {
    startEcampDisplaySubscription,
    subscribeEcampDisplayState,
} from '@/scripts/ecampDisplaySubscription';
import { getBookIndex, getSongData, loadHymnals } from '@/scripts/hymnals';
import { resolveSongDocument } from '@/scripts/song-document';
import { logSongLoad } from '@/scripts/songLoadLog';
import { getOrCreateStableUserId } from '@/scripts/userIdentity';
import { useDisplayMoreMenu } from '@/hooks/useDisplayMoreMenu';
import { useDisplaySongNavigation } from '@/hooks/useDisplaySongNavigation';
import { useEcampDisplayState } from '@/hooks/useEcampDisplayState';
import {
    installedHymnalsQueryKey,
    stableUserIdQueryKey,
    useInstalledHymnals,
    useStableUserId,
} from '@/hooks/useInstalledHymnals';
import { usePreferences } from '@/hooks/usePreferences';
import { useSongData } from '@/hooks/useSongData';
import { useSongDocument } from '@/hooks/useSongDocument';
import { useSongListData } from '@/hooks/useSongListData';
import { useTabBarMediaAccessoryVisible } from '@/hooks/useTabBarMediaAccessoryVisible';
import { useTabBarMediaTrack } from '@/hooks/useTabBarMediaTrack';

const mockEcampListeners: Array<(state: unknown) => void> = [];

jest.mock('@/scripts/hymnals', () => ({
    getSongData: jest.fn(),
    getBookIndex: jest.fn(),
    loadHymnals: jest.fn(),
}));

jest.mock('@/scripts/userIdentity', () => ({
    getOrCreateStableUserId: jest.fn(),
}));

jest.mock('@/scripts/bookmarkStorage', () => ({
    loadBookmarks: jest.fn(async () => []),
    saveBookmarks: jest.fn(async () => undefined),
}));

jest.mock('expo-localization', () => ({
    getLocales: jest.fn(() => [{ languageCode: 'en' }]),
}));

jest.mock('@/scripts/song-document', () => ({
    resolveSongDocument: jest.fn(),
}));

jest.mock('@/scripts/songLoadLog', () => ({
    logSongLoad: jest.fn(),
}));

jest.mock('@/scripts/ecampDisplaySubscription', () => ({
    startEcampDisplaySubscription: jest.fn(async () => jest.fn()),
    subscribeEcampDisplayState: jest.fn((listener: (state: unknown) => void) => {
        mockEcampListeners.push(listener);
        return jest.fn();
    }),
}));

jest.mock('@/scripts/ecampBannerDismiss', () => ({
    dismissEcampBanner: jest.fn(),
    getDismissedEcampSongKey: jest.fn(() => null),
    isEcampBannerDismissedForDisplay: jest.fn(() => false),
    subscribeEcampBannerDismiss: jest.fn((listener: (key: string | null) => void) => {
        listener(null);
        return jest.fn();
    }),
    syncEcampBannerDismissForSongKey: jest.fn(),
}));

jest.mock('expo-router', () => ({
    usePathname: jest.fn(() => '/'),
    useGlobalSearchParams: jest.fn(() => ({})),
    useNavigation: jest.fn(),
    router: { push: jest.fn() },
}));

jest.mock('posthog-react-native', () => ({
    useFeatureFlagVariantKey: jest.fn(() => true),
}));

jest.mock('@/hooks/useTabBarMediaTrack', () => ({
    useTabBarMediaTrack: jest.fn(() => ({
        mediaId: 'played',
        url: 'https://example.com/song.mp3',
    })),
}));

jest.mock('@/constants/iosDesign', () => ({
    isIOS26DesignEnabled: jest.fn(() => true),
}));

jest.mock('@/scripts/broadcast', () => ({
    validate_token: jest.fn(async () => ({ status: 200 })),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        multiGet: jest.fn(async (keys: readonly string[] = []) => keys.map((key) => [key, null])),
        multiSet: jest.fn(async () => undefined),
        multiRemove: jest.fn(async () => undefined),
        getItem: jest.fn(async () => null),
        setItem: jest.fn(async () => undefined),
        removeItem: jest.fn(async () => undefined),
    },
}));

function book(short: string, medium = `${short} medium`): BookSummary {
    return {
        name: { short, medium, long: `${short} long` },
        primaryColor: '#111111',
        secondaryColor: '#eeeeee',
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

function withProviders(client: QueryClient, hymnal?: HymnalContextType) {
    return function Providers({ children }: { children: React.ReactNode }) {
        const inner = hymnal
            ? React.createElement(HymnalContext.Provider, { value: hymnal }, children)
            : children;
        return React.createElement(QueryClientProvider, { client }, inner);
    };
}

function hymnal(value: Partial<HymnalContextType>): HymnalContextType {
    return value as HymnalContextType;
}

type SongNav = {
    setParams: jest.Mock;
    getParent: () => SongNav | undefined;
    getState: () => { index: number; routes: { params?: object }[] };
};

beforeAll(() => {
    globalThis.requestIdleCallback = ((callback: () => void) => {
        callback();
        return 0;
    }) as typeof globalThis.requestIdleCallback;
});

beforeEach(() => {
    mockEcampListeners.length = 0;
    jest.mocked(getSongData).mockReset();
    jest.mocked(getSongData).mockResolvedValue({});
    jest.mocked(getBookIndex).mockReset();
    jest.mocked(getBookIndex).mockResolvedValue({});
    jest.mocked(loadHymnals).mockReset();
    jest.mocked(getOrCreateStableUserId).mockReset();
    jest.mocked(loadBookmarks).mockReset();
    jest.mocked(loadBookmarks).mockResolvedValue([]);
    jest.mocked(saveBookmarks).mockReset();
    jest.mocked(saveBookmarks).mockResolvedValue(undefined);
    jest.mocked(resolveSongDocument).mockReset();
    jest.mocked(logSongLoad).mockClear();
    jest.mocked(usePathname).mockReset();
    jest.mocked(usePathname).mockReturnValue('/');
    jest.mocked(useGlobalSearchParams).mockReset();
    jest.mocked(useGlobalSearchParams).mockReturnValue({});
    jest.mocked(useNavigation).mockReset();
    jest.mocked(startEcampDisplaySubscription).mockReset();
    jest.mocked(startEcampDisplaySubscription).mockResolvedValue(jest.fn());
    jest.mocked(subscribeEcampDisplayState).mockClear();
    jest.mocked(dismissEcampBanner).mockClear();
    jest.mocked(isEcampBannerDismissedForDisplay).mockReset();
    jest.mocked(isEcampBannerDismissedForDisplay).mockReturnValue(false);
    jest.mocked(syncEcampBannerDismissForSongKey).mockClear();
    jest.mocked(useFeatureFlagVariantKey).mockReset();
    jest.mocked(useFeatureFlagVariantKey).mockReturnValue(true);
    jest.mocked(isIOS26DesignEnabled).mockReset();
    jest.mocked(isIOS26DesignEnabled).mockReturnValue(true);
    jest.mocked(useTabBarMediaTrack).mockReset();
    jest.mocked(useTabBarMediaTrack).mockReturnValue({
        mediaId: 'played',
        url: 'https://example.com/song.mp3',
    });
    jest.mocked(getLocales).mockReset();
    jest.mocked(getLocales).mockReturnValue([{ languageCode: 'en' }] as never);
    jest.mocked(AsyncStorage.multiGet).mockReset();
    jest.mocked(AsyncStorage.multiGet).mockImplementation(async (keys) =>
        (keys ?? []).map((key) => [key, null] as [string, null]),
    );
    jest.mocked(AsyncStorage.multiSet).mockReset();
    jest.mocked(AsyncStorage.multiSet).mockResolvedValue(undefined);
    jest.mocked(AsyncStorage.multiRemove).mockReset();
    jest.mocked(AsyncStorage.multiRemove).mockResolvedValue(undefined);
    jest.mocked(validate_token).mockReset();
    jest.mocked(validate_token).mockResolvedValue({ status: 200 } as never);
});

beforeAll(() => {
    notifyManager.setScheduler((callback) => {
        callback();
    });
});

afterAll(() => {
    notifyManager.setScheduler((callback) => {
        setTimeout(callback, 0);
    });
});

describe('useSongData', () => {
    it('returns the requested song and refetches it', async () => {
        jest.mocked(getSongData).mockResolvedValue({
            '12': { title: 'Amazing Grace' },
            '13': { title: 'Other' },
        });
        const client = createTestQueryClient();
        const rendered = await renderHook(() => useSongData('GH', '12'), {
            wrapper: withProviders(client),
        });

        await waitFor(() => {
            expect(rendered.result.current.song).toEqual({ title: 'Amazing Grace' });
        });
        expect(rendered.result.current.loading).toBe(false);
        expect(rendered.result.current.error).toBeUndefined();

        const missing = await renderHook(() => useSongData('GH', '99'), {
            wrapper: withProviders(client),
        });
        await waitFor(() => {
            expect(missing.result.current.loading).toBe(false);
        });
        expect(missing.result.current.song).toBeUndefined();

        jest.mocked(getSongData).mockClear();
        await act(async () => {
            rendered.result.current.refetch();
        });
        await waitFor(() => {
            expect(getSongData).toHaveBeenCalledWith('GH');
        });
    });

    it('stays idle when the book id is empty and surfaces query errors', async () => {
        const client = createTestQueryClient();
        const disabled = await renderHook(() => useSongData('', '1'), {
            wrapper: withProviders(client),
        });
        expect(disabled.result.current.song).toBeUndefined();
        expect(disabled.result.current.loading).toBe(false);
        expect(disabled.result.current.error).toBeUndefined();
        await act(async () => {
            disabled.result.current.refetch();
        });
        expect(getSongData).toHaveBeenCalledWith('');
        expect(disabled.result.current.song).toBeUndefined();

        const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        jest.mocked(getSongData).mockRejectedValueOnce(new Error('song broke'));
        const failed = await renderHook(() => useSongData('ERR', '1'), {
            wrapper: withProviders(createTestQueryClient()),
        });
        await waitFor(() => {
            expect(failed.result.current.error).toBe('song broke');
        });

        jest.mocked(getSongData).mockRejectedValueOnce('plain failure');
        const plain = await renderHook(() => useSongData('ERR2', '1'), {
            wrapper: withProviders(createTestQueryClient()),
        });
        await waitFor(() => {
            expect(plain.result.current.error).toBe('plain failure');
        });
        errorSpy.mockRestore();
    });
});

describe('useSongListData', () => {
    it('reports a missing book without fetching', async () => {
        const rendered = await renderHook(() => useSongListData(undefined), {
            wrapper: withProviders(createTestQueryClient()),
        });

        expect(rendered.result.current.songs).toBeUndefined();
        expect(rendered.result.current.loading).toBe(false);
        expect(rendered.result.current.error).toBe('bookData is undefined');
        await act(async () => {
            rendered.result.current.refetch();
        });
        expect(getSongData).toHaveBeenCalledWith(undefined);
        expect(getBookIndex).not.toHaveBeenCalled();
        expect(rendered.result.current.error).toBe('bookData is undefined');
    });

    it('loads songs and skips the topical index when it is unavailable', async () => {
        let resolveSongs: (songs: SongList) => void = () => undefined;
        jest.mocked(getSongData).mockImplementation(() => new Promise((resolve) => {
            resolveSongs = resolve;
        }));
        const rendered = await renderHook(
            () => useSongListData(book('GH')),
            { wrapper: withProviders(createTestQueryClient()) },
        );
        expect(rendered.result.current.loading).toBe(true);

        await act(async () => {
            resolveSongs({ '1': { title: 'One' } });
        });
        await waitFor(() => {
            expect(rendered.result.current.loading).toBe(false);
        });
        expect(rendered.result.current.songs?.['1'].title).toBe('One');
        expect(rendered.result.current.topicalIndex).toBeUndefined();
        expect(getBookIndex).not.toHaveBeenCalled();

        jest.mocked(getSongData).mockClear();
        await act(async () => {
            rendered.result.current.refetch();
        });
        await waitFor(() => {
            expect(getSongData).toHaveBeenCalledWith('GH');
        });
        expect(getBookIndex).not.toHaveBeenCalled();
    });

    it('waits for the topical index and refetches both queries', async () => {
        jest.mocked(getSongData).mockResolvedValue({ '1': { title: 'One' } });
        let resolveIndex: (index: BookIndex) => void = () => undefined;
        jest.mocked(getBookIndex).mockImplementation(() => new Promise((resolve) => {
            resolveIndex = resolve;
        }));
        const indexed = { ...book('ZH'), indexAvailable: true };
        const rendered = await renderHook(() => useSongListData(indexed), {
            wrapper: withProviders(createTestQueryClient()),
        });

        await waitFor(() => {
            expect(rendered.result.current.songs?.['1'].title).toBe('One');
        });
        expect(rendered.result.current.loading).toBe(true);

        await act(async () => {
            resolveIndex({ Praise: ['1'] });
        });
        await waitFor(() => {
            expect(rendered.result.current.loading).toBe(false);
        });
        expect(rendered.result.current.topicalIndex).toEqual({ Praise: ['1'] });

        jest.mocked(getSongData).mockClear();
        jest.mocked(getBookIndex).mockClear();
        await act(async () => {
            rendered.result.current.refetch();
        });
        await waitFor(() => {
            expect(getSongData).toHaveBeenCalledWith('ZH');
            expect(getBookIndex).toHaveBeenCalledWith('ZH');
        });
    });

    it('prefers the song error and stringifies a non-Error failure', async () => {
        const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        jest.mocked(getSongData).mockRejectedValue(new Error('song fail'));
        jest.mocked(getBookIndex).mockRejectedValue('index fail');
        const both = await renderHook(
            () => useSongListData({ ...book('BOTH'), indexAvailable: true }),
            { wrapper: withProviders(createTestQueryClient()) },
        );
        await waitFor(() => {
            expect(both.result.current.error).toBe('song fail');
        });

        jest.mocked(getSongData).mockRejectedValue('plain');
        const plain = await renderHook(
            () => useSongListData(book('PLAIN')),
            { wrapper: withProviders(createTestQueryClient()) },
        );
        await waitFor(() => {
            expect(plain.result.current.error).toBe('plain');
        });
        errorSpy.mockRestore();
    });
});

describe('installed hymnal queries', () => {
    it('exposes the query keys and loads hymnals plus the stable user id', async () => {
        expect(installedHymnalsQueryKey).toEqual(['installed-hymnals']);
        expect(stableUserIdQueryKey).toEqual(['stable-user-id']);
        jest.mocked(loadHymnals).mockResolvedValue({ GH: book('GH') });
        jest.mocked(getOrCreateStableUserId).mockResolvedValue('user-123');

        const hymnals = await renderHook(() => useInstalledHymnals(), {
            wrapper: withProviders(createTestQueryClient()),
        });
        const user = await renderHook(() => useStableUserId(), {
            wrapper: withProviders(createTestQueryClient()),
        });

        expect(typeof hymnals.result.current.status).toBe('string');
        expect(typeof user.result.current.status).toBe('string');
        await waitFor(() => {
            expect(hymnals.result.current.data).toEqual({ GH: book('GH') });
            expect(user.result.current.data).toBe('user-123');
        });
    });
});

describe('useTabBarMediaAccessoryVisible', () => {
    it('is visible on a main tab when the flag, design, and track are all on', async () => {
        jest.mocked(usePathname).mockReturnValue('/');
        const rendered = await renderHook(() => useTabBarMediaAccessoryVisible());

        expect(rendered.result.current).toBe(true);
        expect(useFeatureFlagVariantKey).toHaveBeenCalledWith('bottom-accessory');
        expect(useTabBarMediaTrack).toHaveBeenCalledWith(true);
    });

    it('hides the accessory when any required condition is off', async () => {
        jest.mocked(useFeatureFlagVariantKey).mockReturnValue(false);
        const flagOff = await renderHook(() => useTabBarMediaAccessoryVisible());
        expect(flagOff.result.current).toBe(false);
        expect(useTabBarMediaTrack).toHaveBeenCalledWith(false);

        jest.mocked(useFeatureFlagVariantKey).mockReturnValue('false');
        const stringOff = await renderHook(() => useTabBarMediaAccessoryVisible());
        expect(stringOff.result.current).toBe(false);

        jest.mocked(useFeatureFlagVariantKey).mockReturnValue(undefined);
        const missing = await renderHook(() => useTabBarMediaAccessoryVisible());
        expect(missing.result.current).toBe(false);

        jest.mocked(useFeatureFlagVariantKey).mockReturnValue(true);
        jest.mocked(isIOS26DesignEnabled).mockReturnValue(false);
        const oldDesign = await renderHook(() => useTabBarMediaAccessoryVisible());
        expect(oldDesign.result.current).toBe(false);

        jest.mocked(isIOS26DesignEnabled).mockReturnValue(true);
        jest.mocked(useTabBarMediaTrack).mockReturnValue(null);
        const noTrack = await renderHook(() => useTabBarMediaAccessoryVisible());
        expect(noTrack.result.current).toBe(false);

        jest.mocked(useTabBarMediaTrack).mockReturnValue({
            mediaId: 'played',
            url: 'https://example.com/song.mp3',
        });
        jest.mocked(usePathname).mockReturnValue('/discover');
        const discover = await renderHook(() => useTabBarMediaAccessoryVisible());
        expect(discover.result.current).toBe(false);
        expect(useTabBarMediaTrack).toHaveBeenCalledWith(true);

        jest.mocked(usePathname).mockReturnValue('/display/GH/1');
        const display = await renderHook(() => useTabBarMediaAccessoryVisible());
        expect(display.result.current).toBe(false);
        expect(useTabBarMediaTrack).toHaveBeenCalledWith(false);
    });
});

describe('useDisplayMoreMenu', () => {
    it('toggles a bookmark and shares the loaded song', async () => {
        jest.mocked(getSongData).mockResolvedValue({
            '1': { title: 'Amazing Grace' },
        });
        const share = jest.spyOn(Share, 'share').mockResolvedValue({
            action: Share.sharedAction,
        });
        const rendered = await renderHook(
            () => useDisplayMoreMenu({ bookId: 'GH', songId: '1' }),
            { wrapper: withProviders(createTestQueryClient()) },
        );

        expect(rendered.result.current.isBookmarked).toBe(false);
        expect(rendered.result.current.bookmarkLabel).toBe('Save as Bookmark');
        await waitFor(() => {
            expect(rendered.result.current.songData).toEqual({ title: 'Amazing Grace' });
        });

        await act(async () => {
            await rendered.result.current.shareSong();
        });
        expect(share).toHaveBeenCalledWith({
            title: 'Amazing Grace',
            message: 'https://acchymns.app/display/GH/1',
        });

        await act(async () => {
            await rendered.result.current.toggleBookmark();
        });
        await waitFor(() => {
            expect(rendered.result.current.isBookmarked).toBe(true);
        });
        expect(rendered.result.current.bookmarkLabel).toBe('Remove Bookmark');
        expect(saveBookmarks).toHaveBeenCalledWith([{ book: 'GH', number: '1' }]);
        share.mockRestore();
    });

    it('starts from a saved bookmark and can clear it', async () => {
        jest.mocked(loadBookmarks).mockResolvedValue([{ book: 'GH', number: '1' }]);
        jest.mocked(getSongData).mockResolvedValue({});
        const rendered = await renderHook(
            () => useDisplayMoreMenu({ bookId: 'GH', songId: '1' }),
            { wrapper: withProviders(createTestQueryClient()) },
        );

        await waitFor(() => {
            expect(rendered.result.current.isBookmarked).toBe(true);
        });
        expect(rendered.result.current.bookmarkLabel).toBe('Remove Bookmark');
        await act(async () => {
            await rendered.result.current.toggleBookmark();
        });
        await waitFor(() => {
            expect(rendered.result.current.isBookmarked).toBe(false);
        });
        expect(saveBookmarks).toHaveBeenCalledWith([]);
    });

    it('bumps menu keys, opens the report once, and cancels it on unmount', async () => {
        jest.mocked(getSongData).mockResolvedValue({});
        const onReport = jest.fn();
        const rendered = await renderHook(
            () => useDisplayMoreMenu({
                bookId: 'GH',
                songId: '1',
                onReportIssuePress: onReport,
            }),
            { wrapper: withProviders(createTestQueryClient()) },
        );

        await act(async () => {
            rendered.result.current.bumpNativeMenuKey();
        });
        expect(rendered.result.current.nativeMenuKey).toBe(1);
        await act(async () => {
            rendered.result.current.bumpMenuInstanceId();
        });
        expect(rendered.result.current.menuInstanceId).toBe(1);

        await act(async () => {
            rendered.result.current.openReportIssueAfterMenuCloses();
            rendered.result.current.openReportIssueAfterMenuCloses();
        });
        await waitFor(() => {
            expect(onReport).toHaveBeenCalledTimes(1);
        }, { timeout: 2000 });
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 500));
        });
        expect(onReport).toHaveBeenCalledTimes(1);

        const cancelled = jest.fn();
        const pending = await renderHook(
            () => useDisplayMoreMenu({
                bookId: 'GH',
                onReportIssuePress: cancelled,
            }),
            { wrapper: withProviders(createTestQueryClient()) },
        );
        await act(async () => {
            pending.result.current.openReportIssueAfterMenuCloses();
        });
        await pending.unmount();
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 500));
        });
        expect(cancelled).not.toHaveBeenCalled();

        const missingSong = await renderHook(
            () => useDisplayMoreMenu({ bookId: 'GH' }),
            { wrapper: withProviders(createTestQueryClient()) },
        );
        await act(async () => {
            await missingSong.result.current.toggleBookmark();
        });
        expect(saveBookmarks).toHaveBeenCalledWith([{ book: 'GH', number: '' }]);
    });
});

describe('useDisplaySongNavigation', () => {
    it('sorts song numbers and updates the current route plus owning parents', async () => {
        const setParams = jest.fn();
        const parentSetParams = jest.fn();
        const grandSetParams = jest.fn();
        const greatSetParams = jest.fn();
        let parent: SongNav;
        let grand: SongNav;
        let great: SongNav;
        parent = {
            setParams: parentSetParams,
            getParent: () => grand,
            getState: () => ({ index: 0, routes: [{ params: { number: '9' } }] }),
        };
        grand = {
            setParams: grandSetParams,
            getParent: () => great,
            getState: () => ({ index: 0, routes: [{ params: { title: 'nope' } }] }),
        };
        great = {
            setParams: greatSetParams,
            getParent: () => parent,
            getState: () => ({ index: 0, routes: [{ params: { id: 'GH' } }] }),
        };
        jest.mocked(useNavigation).mockReturnValue({
            setParams,
            getParent: () => parent,
            getState: () => ({ index: 0, routes: [] }),
        });

        const songs = {
            '10': { title: 'Ten' },
            '2': { title: 'Two' },
            '1': { title: 'One' },
        };
        const rendered = await renderHook(() => useDisplaySongNavigation({
            bookId: 'GH',
            songNumber: '2',
            songs,
        }));

        expect(rendered.result.current.songNumbers).toEqual(['1', '2', '10']);
        expect(rendered.result.current.currentIndex).toBe(1);
        expect(rendered.result.current.previousSongNumber).toBe('1');
        expect(rendered.result.current.nextSongNumber).toBe('10');

        await act(async () => {
            rendered.result.current.goToNext();
        });
        expect(setParams).toHaveBeenCalledWith({ number: '10' });
        expect(parentSetParams).toHaveBeenCalledWith({ number: '10' });
        expect(grandSetParams).not.toHaveBeenCalled();
        expect(greatSetParams).toHaveBeenCalledWith({ number: '10' });

        setParams.mockClear();
        const first = await renderHook(() => useDisplaySongNavigation({
            bookId: 'GH',
            songNumber: '1',
            songs,
        }));
        await act(async () => {
            first.result.current.goToPrevious();
        });
        expect(setParams).not.toHaveBeenCalled();

        const last = await renderHook(() => useDisplaySongNavigation({
            bookId: 'GH',
            songNumber: '10',
            songs,
        }));
        setParams.mockClear();
        await act(async () => {
            last.result.current.goToNext();
        });
        expect(setParams).not.toHaveBeenCalled();

        const missing = await renderHook(() => useDisplaySongNavigation({
            bookId: 'GH',
        }));
        expect(missing.result.current.songNumbers).toEqual([]);
        expect(missing.result.current.currentIndex).toBe(-1);
        expect(missing.result.current.previousSongNumber).toBeUndefined();
        expect(missing.result.current.nextSongNumber).toBeUndefined();
        await act(async () => {
            missing.result.current.goToPrevious();
            missing.result.current.goToNext();
        });
    });
});

describe('useSongDocument', () => {
    const songs = {
        '3': { title: 'Grace', notes: ['a', 'b'] },
    };

    it('stays idle and skips reload when the song is not ready', async () => {
        const rendered = await renderHook(
            (theme: 'light' | 'dark') => useSongDocument({
                invertSheetMusic: true,
                theme,
            }),
            {
                wrapper: withProviders(createTestQueryClient()),
                initialProps: 'dark',
            },
        );

        expect(rendered.result.current.source).toBeUndefined();
        expect(rendered.result.current.loading).toBe(false);
        expect(rendered.result.current.songNotes).toEqual([]);
        expect(rendered.result.current.shouldInvert).toBe(true);
        await rendered.rerender('light');
        expect(rendered.result.current.shouldInvert).toBe(false);
        await act(async () => {
            await rendered.result.current.reload();
        });
        expect(resolveSongDocument).not.toHaveBeenCalled();
    });

    it('loads a document, reverses notes, and reloads', async () => {
        const source = {
            kind: 'pdf' as const,
            fileUri: 'file://song.pdf',
            mimeType: 'application/pdf',
            fileExtension: 'pdf',
            songId: '3',
        };
        jest.mocked(resolveSongDocument).mockResolvedValue(source);
        const gh = book('GH');
        const rendered = await renderHook(
            (args: { theme: 'light' | 'dark'; invertSheetMusic: boolean }) => useSongDocument({
                book: gh,
                songs,
                songId: '3',
                invertSheetMusic: args.invertSheetMusic,
                theme: args.theme,
            }),
            {
                wrapper: withProviders(createTestQueryClient()),
                initialProps: { theme: 'dark' as const, invertSheetMusic: true },
            },
        );

        await waitFor(() => {
            expect(rendered.result.current.source).toEqual(source);
        });
        expect(rendered.result.current.loading).toBe(false);
        expect(rendered.result.current.songNotes).toEqual(['b', 'a']);
        expect(rendered.result.current.shouldInvert).toBe(true);
        expect(logSongLoad).toHaveBeenCalledWith('document: query start', {
            bookId: 'GH',
            songId: '3',
        });
        expect(logSongLoad).toHaveBeenCalledWith('document: query done', expect.objectContaining({
            bookId: 'GH',
            songId: '3',
            kind: 'pdf',
        }));

        await rendered.rerender({ theme: 'light', invertSheetMusic: true });
        expect(rendered.result.current.shouldInvert).toBe(false);
        await rendered.rerender({ theme: 'dark', invertSheetMusic: false });
        expect(rendered.result.current.shouldInvert).toBe(false);

        jest.mocked(resolveSongDocument).mockClear();
        await act(async () => {
            await rendered.result.current.reload();
        });
        expect(resolveSongDocument).toHaveBeenCalledWith(gh, '3');
    });

    it('logs a failed document query', async () => {
        const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        jest.mocked(resolveSongDocument).mockRejectedValue(new Error('missing file'));
        const failed = await renderHook(() => useSongDocument({
            book: book('GH'),
            songs,
            songId: '3',
            invertSheetMusic: false,
            theme: 'light',
        }), { wrapper: withProviders(createTestQueryClient()) });
        await waitFor(() => {
            expect(logSongLoad).toHaveBeenCalledWith('document: query failed', expect.objectContaining({
                bookId: 'GH',
                songId: '3',
                message: 'missing file',
            }));
        });
        expect(failed.result.current.source).toBeUndefined();

        jest.mocked(resolveSongDocument).mockRejectedValue('bad');
        const plain = await renderHook(() => useSongDocument({
            book: book('ZH'),
            songs: { '1': { title: 'One' } },
            songId: '1',
            invertSheetMusic: false,
            theme: 'light',
        }), { wrapper: withProviders(createTestQueryClient()) });
        await waitFor(() => {
            expect(logSongLoad).toHaveBeenCalledWith('document: query failed', expect.objectContaining({
                message: 'bad',
                bookId: 'ZH',
            }));
        });
        expect(plain.result.current.songNotes).toEqual([]);
        errorSpy.mockRestore();
    });
});

describe('useEcampDisplayState', () => {
    const gospel = book('GH', 'Gospel Hymns');

    function wrapper(enabled = true) {
        return withProviders(
            createTestQueryClient(),
            hymnal({
                BOOK_DATA: { GH: gospel },
                recommendedHymnBannerEnabled: enabled,
            }),
        );
    }

    async function publish(state: unknown) {
        const listener = mockEcampListeners[mockEcampListeners.length - 1];
        await act(async () => {
            listener?.(state);
        });
    }

    it('resolves the singing song and dismisses the banner', async () => {
        jest.mocked(getSongData).mockResolvedValue({
            '12': { title: 'Amazing Grace' },
        });
        const rendered = await renderHook(() => useEcampDisplayState(), {
            wrapper: wrapper(true),
        });

        expect(rendered.result.current.display).toBeNull();
        expect(rendered.result.current.hidden).toBe(false);
        expect(startEcampDisplaySubscription).toHaveBeenCalled();
        expect(mockEcampListeners).toHaveLength(1);

        await publish({
            songNumber: '12',
            bookMedium: 'Gospel Hymns',
            verses: [1],
        });
        await waitFor(() => {
            expect(rendered.result.current.title).toBe('Amazing Grace');
        });
        expect(rendered.result.current.book).toBe(gospel);
        expect(rendered.result.current.hymnalLabel).toBe('Gospel Hymns');
        expect(rendered.result.current.songRoute).toEqual({ bookId: 'GH', number: '12' });
        expect(rendered.result.current.songKey).toBe('12|Gospel Hymns');
        expect(rendered.result.current.hidden).toBe(false);
        expect(rendered.result.current.viewingSameSong).toBe(false);
        expect(getSongData).toHaveBeenCalledWith('GH');
        expect(syncEcampBannerDismissForSongKey).toHaveBeenCalledWith('12|Gospel Hymns');

        const current = rendered.result.current.display;
        await publish({
            songNumber: '12',
            bookMedium: 'Gospel Hymns',
            verses: [1],
        });
        expect(rendered.result.current.display).toBe(current);

        await act(async () => {
            rendered.result.current.dismissBanner();
        });
        expect(dismissEcampBanner).toHaveBeenCalledWith(current);

        await publish(null);
        expect(rendered.result.current.display).toBeNull();
        expect(rendered.result.current.title).toBeNull();
        expect(rendered.result.current.songRoute).toBeNull();
        await act(async () => {
            rendered.result.current.dismissBanner();
        });
        expect(dismissEcampBanner).toHaveBeenCalledTimes(1);
    });

    it('hides the banner on the same song, a dismissed song, or a non-banner route', async () => {
        jest.mocked(getSongData).mockResolvedValue({
            '12': { title: 'Amazing Grace' },
        });
        jest.mocked(usePathname).mockReturnValue('/display/GH/12');
        const sameSong = await renderHook(() => useEcampDisplayState(), {
            wrapper: wrapper(true),
        });
        await publish({
            songNumber: '12',
            bookMedium: 'Gospel Hymns',
            verses: [1],
        });
        await waitFor(() => {
            expect(sameSong.result.current.viewingSameSong).toBe(true);
        });
        expect(sameSong.result.current.hidden).toBe(true);

        jest.mocked(usePathname).mockReturnValue('/');
        jest.mocked(isEcampBannerDismissedForDisplay).mockReturnValue(true);
        const dismissed = await renderHook(() => useEcampDisplayState(), {
            wrapper: wrapper(true),
        });
        await publish({
            songNumber: '12',
            bookMedium: 'Gospel Hymns',
            verses: [1],
        });
        await waitFor(() => {
            expect(dismissed.result.current.userDismissed).toBe(true);
        });
        expect(dismissed.result.current.hidden).toBe(true);

        jest.mocked(isEcampBannerDismissedForDisplay).mockReturnValue(false);
        jest.mocked(usePathname).mockReturnValue('/discover');
        const offRoute = await renderHook(() => useEcampDisplayState(), {
            wrapper: wrapper(true),
        });
        await publish({
            songNumber: '12',
            bookMedium: 'Gospel Hymns',
            verses: [1],
        });
        await waitFor(() => {
            expect(offRoute.result.current.title).toBe('Amazing Grace');
        });
        expect(offRoute.result.current.hidden).toBe(true);
    });

    it('skips the subscription when the banner is disabled and releases it on unmount', async () => {
        const disabled = await renderHook(() => useEcampDisplayState(), {
            wrapper: wrapper(false),
        });
        expect(disabled.result.current.hidden).toBe(true);
        expect(startEcampDisplaySubscription).not.toHaveBeenCalled();
        expect(mockEcampListeners).toHaveLength(0);

        const release = jest.fn();
        jest.mocked(startEcampDisplaySubscription).mockResolvedValue(release);
        jest.mocked(startEcampDisplaySubscription).mockRejectedValueOnce(new Error('offline'));
        const failed = await renderHook(() => useEcampDisplayState(), {
            wrapper: wrapper(true),
        });
        await act(async () => {
            await Promise.resolve();
        });
        expect(failed.result.current.display).toBeNull();

        jest.mocked(startEcampDisplaySubscription).mockResolvedValue(release);
        const rendered = await renderHook(() => useEcampDisplayState(), {
            wrapper: wrapper(true),
        });
        await act(async () => {
            await Promise.resolve();
        });
        await rendered.unmount();
        await act(async () => {
            await Promise.resolve();
        });
        expect(release).toHaveBeenCalled();
    });
});

describe('usePreferences', () => {
    it('loads stored preferences and applies setters', async () => {
        jest.mocked(AsyncStorage.multiGet).mockImplementation(async (keys) =>
            (keys ?? []).map((key) => {
                if (key === 'languageOverride') {
                    return [key, 'es'] as [string, string];
                }
                if (key === 'broadcastingToken') {
                    return [key, 'secret-token'] as [string, string];
                }
                if (key === 'featureIntroSeenVersion') {
                    return [key, '1.0.0'] as [string, string];
                }
                return [key, null] as [string, null];
            }),
        );

        const rendered = await renderHook(() => usePreferences());
        await waitFor(() => {
            expect(rendered.result.current.isPreferencesLoaded).toBe(true);
        });
        expect(rendered.result.current.languageOverride).toBe('es');
        expect(rendered.result.current.broadcastingToken).toBe('secret-token');
        expect(rendered.result.current.featureIntroSeenVersion).toBe('1.0.0');
        expect(validate_token).toHaveBeenCalledWith('secret-token');

        await act(async () => {
            rendered.result.current.setLanguageOverride('fr');
        });
        expect(rendered.result.current.languageOverride).toBe('fr');
        await waitFor(() => {
            expect(AsyncStorage.multiSet).toHaveBeenCalled();
        });
        const saved = jest.mocked(AsyncStorage.multiSet).mock.calls.at(-1)?.[0] as [string, string][];
        expect(saved).toEqual(expect.arrayContaining([['languageOverride', 'fr']]));

        await act(async () => {
            rendered.result.current.setFeatureFlagOverride('discover', true);
        });
        expect(rendered.result.current.featureFlagOverrides).toEqual({ discover: true });
        await act(async () => {
            rendered.result.current.setFeatureFlagOverride('camp', false);
        });
        expect(rendered.result.current.featureFlagOverrides).toEqual({
            discover: true,
            camp: false,
        });
        await act(async () => {
            rendered.result.current.setFeatureFlagOverride('discover', null);
        });
        expect(rendered.result.current.featureFlagOverrides).toEqual({ camp: false });
        await act(async () => {
            rendered.result.current.clearFeatureFlagOverrides();
        });
        expect(rendered.result.current.featureFlagOverrides).toBeNull();

        await act(async () => {
            await rendered.result.current.resetPreferences();
        });
        expect(rendered.result.current.featureIntroSeenVersion).toBe('1.0.0');
        expect(rendered.result.current.languageOverride).toBeNull();
        expect(rendered.result.current.developerMode).toBe(false);
        expect(rendered.result.current.featureFlagOverrides).toBeNull();
    });

    it('logs load, save, and reset failures and ignores a cancelled load', async () => {
        const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        jest.mocked(AsyncStorage.multiGet).mockRejectedValueOnce(new Error('read failed'));
        const failedLoad = await renderHook(() => usePreferences());
        await waitFor(() => {
            expect(failedLoad.result.current.isPreferencesLoaded).toBe(true);
        });
        expect(failedLoad.result.current.languageOverride).toBeNull();
        expect(errorSpy).toHaveBeenCalledWith('Error loading preferences:', expect.any(Error));

        jest.mocked(AsyncStorage.multiSet).mockRejectedValueOnce(new Error('disk full'));
        await act(async () => {
            failedLoad.result.current.setLanguageOverride('de');
        });
        await waitFor(() => {
            expect(errorSpy).toHaveBeenCalledWith('Error saving preferences:', expect.any(Error));
        });
        expect(failedLoad.result.current.languageOverride).toBe('de');

        jest.mocked(AsyncStorage.multiSet).mockRejectedValueOnce(new Error('reset failed'));
        await act(async () => {
            await failedLoad.result.current.resetPreferences();
        });
        expect(errorSpy).toHaveBeenCalledWith('Error resetting preferences:', expect.any(Error));
        expect(failedLoad.result.current.developerMode).toBe(false);
        errorSpy.mockRestore();

        let resolveGet: (rows: [string, string | null][]) => void = () => undefined;
        jest.mocked(AsyncStorage.multiGet).mockImplementation(
            () => new Promise((resolve) => {
                resolveGet = resolve as (rows: [string, string | null][]) => void;
            }),
        );
        const cancelled = await renderHook(() => usePreferences());
        expect(cancelled.result.current.isPreferencesLoaded).toBe(false);
        await cancelled.unmount();
        resolveGet([]);
        await act(async () => {
            await Promise.resolve();
        });
    });
});
