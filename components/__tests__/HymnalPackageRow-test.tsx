jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

jest.mock('expo-localization', () => ({
    getLocales: () => [{ languageCode: 'en' }],
}));

jest.mock('expo-linear-gradient', () => {
    const React = require('react');
    const { View } = require('react-native');
    return {
        LinearGradient: ({ children }: { children?: React.ReactNode }) => React.createElement(View, null, children),
    };
});

jest.mock('@react-native-vector-icons/ionicons', () => {
    const React = require('react');
    const { Text } = require('react-native');
    const Icon = ({ name }: { name: string }) => React.createElement(Text, null, name);
    return { __esModule: true, default: Icon };
});

jest.mock('posthog-react-native', () => {
    const posthog = { capture: jest.fn(), identify: jest.fn(), reset: jest.fn() };
    return {
        usePostHog: () => posthog,
        useFeatureFlag: jest.fn(),
        __posthog: posthog,
    };
});

jest.mock('@/scripts/hymnals', () => ({
    downloadHymnal: jest.fn(async (...args: any[]) => {
        args[6]?.(true);
    }),
    isHymnalDownloading: jest.fn(() => false),
    registerHymnalInstallCompletion: jest.fn(),
    unregisterHymnalInstallCompletion: jest.fn(),
}));

import HymnalPackageRow from '@/components/HymnalPackageRow';
import { DownloadProgressContext, HymnalContext } from '@/constants/context';
import { BookSummary } from '@/constants/types';
import { downloadHymnal, isHymnalDownloading } from '@/scripts/hymnals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as posthogModule from 'posthog-react-native';
import { Animated } from 'react-native';

const posthog = (posthogModule as any).__posthog as { capture: jest.Mock };
const download = downloadHymnal as jest.Mock;
const downloading = isHymnalDownloading as jest.Mock;

const bookSummary: BookSummary = {
    name: { short: 'ZH', medium: "Zion's Harp", long: "Zion's Harp" },
    primaryColor: '#111111',
    secondaryColor: '#222222',
    fileExtension: 'png',
    addOn: false,
    indexAvailable: true,
};

const item = {
    id: 'ZH',
    size: 2 * 1024 * 1024,
    downloadUrl: 'https://example.com/zh.zip',
    sha256: 'abc',
};

async function renderRow({
    progress = 0,
    mode = 'download' as 'download' | 'update',
    dismissed = false,
    summary,
    onComplete = jest.fn(),
}: {
    progress?: number;
    mode?: 'download' | 'update';
    dismissed?: boolean;
    summary?: BookSummary;
    onComplete?: jest.Mock;
}) {
    const clearDismissedHymnalPackage = jest.fn();
    const view = await render(
        <HymnalContext.Provider
            value={{
                BOOK_DATA: {},
                dismissedHymnalPackages: dismissed ? { ZH: true } : {},
                clearDismissedHymnalPackage,
                completeHymnalPackage: jest.fn(),
                deleteHymnal: jest.fn(),
            } as any}
        >
            <DownloadProgressContext.Provider value={{ ZH: progress }}>
                <HymnalPackageRow item={item} bookSummary={summary} mode={mode} onComplete={onComplete} />
            </DownloadProgressContext.Provider>
        </HymnalContext.Provider>,
    );
    return { view, onComplete, clearDismissedHymnalPackage };
}

async function pressRow(label: string) {
    await fireEvent(screen.getByText(label), 'click');
}

const idleAnimation = {
    start: jest.fn(),
    stop: jest.fn(),
    reset: jest.fn(),
};

describe('HymnalPackageRow', () => {
    beforeEach(() => {
        download.mockClear();
        posthog.capture.mockClear();
        downloading.mockReturnValue(false);
        jest.spyOn(Animated, 'spring').mockReturnValue(idleAnimation as never);
        jest.spyOn(Animated, 'timing').mockReturnValue(idleAnimation as never);
        jest.spyOn(Animated, 'loop').mockReturnValue(idleAnimation as never);
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('shows an available package and starts a download', async () => {
        const { view, onComplete, clearDismissedHymnalPackage } = await renderRow({ summary: bookSummary });

        expect(screen.getByText("Zion's Harp")).toBeTruthy();
        expect(screen.getByText('Size: 2.00 MB')).toBeTruthy();
        expect(screen.getByText('add-circle-outline')).toBeTruthy();
        await pressRow("Zion's Harp");
        expect(clearDismissedHymnalPackage).toHaveBeenCalledWith('ZH');
        expect(download).toHaveBeenCalled();
        expect(posthog.capture).toHaveBeenCalledWith('hymnal_download_started', { hymnal_id: 'ZH' });
        expect(onComplete).toHaveBeenCalledTimes(1);
    });

    it('shows an installed hymnal that has an update', async () => {
        await renderRow({ mode: 'update', summary: bookSummary });

        expect(screen.getByText('Update available')).toBeTruthy();
        expect(screen.getByText('arrow-down-circle-outline')).toBeTruthy();
    });

    it('shows download progress and ignores presses while busy', async () => {
        const { view, onComplete } = await renderRow({ progress: 40, summary: bookSummary });

        expect(screen.getByText('Progress: 40.0%')).toBeTruthy();
        expect(screen.queryByText('add-circle-outline')).toBeNull();
        await pressRow("Zion's Harp");
        expect(download).not.toHaveBeenCalled();
        expect(onComplete).not.toHaveBeenCalled();
    });

    it('shows the starting download state', async () => {
        await renderRow({ progress: -1 });
        expect(screen.getByText('ZH')).toBeTruthy();
        expect(screen.getByText('Starting download...')).toBeTruthy();
    });

    it('renders nothing when the package was dismissed', async () => {
        const { view } = await renderRow({ dismissed: true, summary: bookSummary });
        expect(view.toJSON()).toBeNull();
    });
});
