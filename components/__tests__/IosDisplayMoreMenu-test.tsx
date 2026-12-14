jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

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

jest.mock('@expo/ui/swift-ui/modifiers', () => ({
    accessibilityIdentifier: () => ({}),
    accessibilityLabel: () => ({}),
}));

jest.mock('@react-native-vector-icons/ionicons', () => {
    const React = require('react');
    const { Text } = require('react-native');
    const Icon = ({ name }: { name: string }) => React.createElement(Text, null, name);
    return { __esModule: true, default: Icon };
});

import { IosDisplayMoreMenu } from '@/components/IosDisplayMoreMenu';
import { fireEvent, render, screen } from '@testing-library/react-native';

async function pressText(label: string) {
    await fireEvent(screen.getByText(label), 'click');
}

describe('IosDisplayMoreMenu', () => {
    it('fires bookmark, share, and report actions', async () => {
        const onToggleBookmark = jest.fn();
        const onShare = jest.fn();
        const onReportIssue = jest.fn();
        await render(
            <IosDisplayMoreMenu
                nativeMenuKey={2}
                iconColor="#111"
                bookmarkLabel="Save bookmark"
                reportIssueLabel="Report issue"
                shareLabel="Share"
                moreOptionsLabel="More options"
                onToggleBookmark={onToggleBookmark}
                onShare={onShare}
                onReportIssue={onReportIssue}
            />,
        );

        expect(screen.getByText('ellipsis-horizontal')).toBeTruthy();
        await pressText('Save bookmark');
        await pressText('Share');
        await pressText('Report issue');
        expect(onToggleBookmark).toHaveBeenCalledTimes(1);
        expect(onShare).toHaveBeenCalledTimes(1);
        expect(onReportIssue).toHaveBeenCalledTimes(1);
    });
});
