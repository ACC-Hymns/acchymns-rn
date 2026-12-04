jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

jest.mock('@/hooks/useDisplayMoreMenu', () => {
    const toggleBookmark = jest.fn();
    const shareSong = jest.fn(async () => undefined);
    const openReportIssueAfterMenuCloses = jest.fn();
    const bumpNativeMenuKey = jest.fn();
    const bumpMenuInstanceId = jest.fn();
    return {
        useDisplayMoreMenu: () => ({
            i18n: { t: (key: string) => key },
            nativeMenuKey: 1,
            menuInstanceId: 1,
            toggleBookmark,
            shareSong,
            openReportIssueAfterMenuCloses,
            bumpNativeMenuKey,
            bumpMenuInstanceId,
            bookmarkLabel: 'Bookmark',
        }),
        __menu: {
            toggleBookmark,
            shareSong,
            openReportIssueAfterMenuCloses,
            bumpNativeMenuKey,
            bumpMenuInstanceId,
        },
    };
});

jest.mock('@expo/ui/swift-ui', () => {
    const React = require('react');
    const { Pressable, Text, View } = require('react-native');
    const Host = ({ children }: { children?: React.ReactNode }) => React.createElement(View, null, children);
    const Button = ({ label, onPress }: { label?: string; onPress?: () => void }) =>
        React.createElement(Pressable, { onPress }, React.createElement(Text, null, label));
    const Menu = ({ children, label }: { children?: React.ReactNode; label?: React.ReactNode }) =>
        React.createElement(View, null, label, children);
    return { Host, Button, Menu, RNHostView: Host };
});

jest.mock('zeego/dropdown-menu', () => {
    const React = require('react');
    const { Pressable, Text, View } = require('react-native');
    const Passthrough = ({ children }: { children?: React.ReactNode }) => React.createElement(View, null, children);
    const Item = ({ children, onSelect }: { children?: React.ReactNode; onSelect?: () => void }) =>
        React.createElement(Pressable, { onPress: () => { void onSelect?.(); } }, children);
    const ItemTitle = ({ children }: { children?: React.ReactNode }) => React.createElement(Text, null, children);
    return {
        Root: Passthrough,
        Trigger: Passthrough,
        Content: Passthrough,
        Item,
        ItemTitle,
        ItemIcon: Passthrough,
    };
});

jest.mock('@react-native-vector-icons/ionicons', () => {
    const React = require('react');
    const { Text } = require('react-native');
    const Icon = ({ name }: { name: string }) => React.createElement(Text, null, name);
    return { __esModule: true, default: Icon };
});

import { DisplayMoreMenu } from '@/components/DisplayMoreMenu';
import * as menuHook from '@/hooks/useDisplayMoreMenu';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

const menu = (menuHook as any).__menu as {
    toggleBookmark: jest.Mock;
    shareSong: jest.Mock;
    openReportIssueAfterMenuCloses: jest.Mock;
    bumpNativeMenuKey: jest.Mock;
};

const originalOS = Platform.OS;

beforeAll(() => {
    if (typeof globalThis.requestIdleCallback !== 'function') {
        (globalThis as any).requestIdleCallback = (callback: () => void) => {
            callback();
            return 0;
        };
    }
});

afterEach(() => {
    Platform.OS = originalOS;
    jest.clearAllMocks();
});

async function pressText(label: string) {
    await fireEvent(screen.getByText(label), 'click');
}

describe('DisplayMoreMenu', () => {
    it('fires iOS menu actions', async () => {
        Platform.OS = 'ios';
        await render(<DisplayMoreMenu bookId="ZH" songId="12" />);

        await pressText('Bookmark');
        await pressText('Share');
        await pressText('reportIssue');
        expect(menu.toggleBookmark).toHaveBeenCalledTimes(1);
        expect(menu.shareSong).toHaveBeenCalledTimes(1);
        expect(menu.openReportIssueAfterMenuCloses).toHaveBeenCalledTimes(1);
    });

    it('fires android menu actions', async () => {
        Platform.OS = 'android';
        await render(<DisplayMoreMenu bookId="ZH" songId="12" />);

        expect(screen.getByText('ellipsis-horizontal')).toBeTruthy();
        await pressText('Bookmark');
        await act(async () => {
            await pressText('share');
        });
        await pressText('reportIssue');
        expect(menu.toggleBookmark).toHaveBeenCalledTimes(1);
        expect(menu.shareSong).toHaveBeenCalledTimes(1);
        expect(menu.bumpNativeMenuKey).toHaveBeenCalledTimes(1);
        expect(menu.openReportIssueAfterMenuCloses).toHaveBeenCalledTimes(1);
    });
});
