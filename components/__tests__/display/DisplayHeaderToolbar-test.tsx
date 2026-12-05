jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

jest.mock('@/scripts/songLoadLog', () => ({
    logSongLoad: jest.fn(),
}));

jest.mock('@/hooks/useDisplayMoreMenu', () => {
    const toggleBookmark = jest.fn();
    const shareSong = jest.fn();
    const openReportIssueAfterMenuCloses = jest.fn();
    return {
        useDisplayMoreMenu: () => ({
            i18n: { t: (key: string) => key },
            toggleBookmark,
            shareSong,
            openReportIssueAfterMenuCloses,
            bookmarkLabel: 'Bookmark',
        }),
        __menu: { toggleBookmark, shareSong, openReportIssueAfterMenuCloses },
    };
});

jest.mock('expo-router', () => {
    const React = require('react');
    const { Pressable, Text, View } = require('react-native');
    const Button = ({ onPress, hidden, icon }: { onPress?: () => void; hidden?: boolean; icon?: string }) =>
        hidden ? null : React.createElement(Pressable, { onPress }, React.createElement(Text, null, icon));
    const MenuAction = ({ onPress, children }: { onPress?: () => void; children?: React.ReactNode }) =>
        React.createElement(Pressable, { onPress }, React.createElement(Text, null, children));
    const Menu = ({ children, hidden }: { children?: React.ReactNode; hidden?: boolean }) =>
        hidden ? null : React.createElement(View, null, children);
    const Toolbar = ({ children }: { children?: React.ReactNode }) => React.createElement(View, null, children);
    Toolbar.Button = Button;
    Toolbar.Menu = Menu;
    Toolbar.MenuAction = MenuAction;
    return {
        Stack: { Toolbar },
        router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
        useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
        usePathname: () => '/',
        useLocalSearchParams: () => ({}),
    };
});

import { DisplayHeaderToolbar } from '@/components/display/DisplayHeaderToolbar';
import * as menuHook from '@/hooks/useDisplayMoreMenu';
import { logSongLoad } from '@/scripts/songLoadLog';
import { fireEvent, render, screen } from '@testing-library/react-native';

const menu = (menuHook as any).__menu as {
    toggleBookmark: jest.Mock;
    shareSong: jest.Mock;
    openReportIssueAfterMenuCloses: jest.Mock;
};

async function renderToolbar(overrides: Partial<React.ComponentProps<typeof DisplayHeaderToolbar>> = {}) {
    const props = {
        isHeaderVisible: true,
        theme: 'light' as const,
        showMusicButton: true,
        hasBroadcasting: true,
        bookId: 'ZH',
        songId: '12',
        onBack: jest.fn(),
        onMusicPress: jest.fn(),
        onBroadcast: jest.fn(),
        onReportIssuePress: jest.fn(),
        ...overrides,
    };
    await render(<DisplayHeaderToolbar {...props} />);
    return props;
}

async function pressText(label: string) {
    await fireEvent(screen.getByText(label), 'click');
}

describe('DisplayHeaderToolbar', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('hides toolbar actions when the header is hidden', async () => {
        await renderToolbar({ isHeaderVisible: false, showMusicButton: true, hasBroadcasting: true });

        expect(screen.queryByText('chevron.left')).toBeNull();
        expect(screen.queryByText('music.quarternote.3')).toBeNull();
        expect(screen.queryByText('dot.radiowaves.left.and.right')).toBeNull();
        expect(screen.queryByText('Bookmark')).toBeNull();
        expect(logSongLoad).toHaveBeenCalled();
    });

    it('shows back only when music and broadcast are off', async () => {
        const props = await renderToolbar({ showMusicButton: false, hasBroadcasting: false });

        expect(screen.getByText('chevron.left')).toBeTruthy();
        expect(screen.queryByText('music.quarternote.3')).toBeNull();
        expect(screen.queryByText('dot.radiowaves.left.and.right')).toBeNull();
        await pressText('chevron.left');
        expect(props.onBack).toHaveBeenCalledTimes(1);
    });

    it('fires back, music, broadcast, and menu actions', async () => {
        const props = await renderToolbar();

        await pressText('chevron.left');
        await pressText('music.quarternote.3');
        await pressText('dot.radiowaves.left.and.right');
        await pressText('Bookmark');
        await pressText('share');
        await pressText('reportIssue');
        expect(props.onBack).toHaveBeenCalledTimes(1);
        expect(props.onMusicPress).toHaveBeenCalledTimes(1);
        expect(props.onBroadcast).toHaveBeenCalledTimes(1);
        expect(menu.toggleBookmark).toHaveBeenCalledTimes(1);
        expect(menu.shareSong).toHaveBeenCalledTimes(1);
        expect(menu.openReportIssueAfterMenuCloses).toHaveBeenCalledTimes(1);
    });
});
