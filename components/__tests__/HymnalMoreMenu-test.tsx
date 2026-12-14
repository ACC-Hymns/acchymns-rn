jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

jest.mock('expo-localization', () => ({
    getLocales: () => [{ languageCode: 'en' }],
}));

jest.mock('expo-router', () => {
    const back = jest.fn();
    return {
        router: { back, push: jest.fn(), replace: jest.fn() },
        __router: { back },
    };
});

jest.mock('zeego/dropdown-menu', () => {
    const React = require('react');
    const { Pressable, Text, View } = require('react-native');
    const Passthrough = ({ children }: { children?: React.ReactNode }) => React.createElement(View, null, children);
    const PressItem = ({ children, onSelect }: { children?: React.ReactNode; onSelect?: () => void }) =>
        React.createElement(Pressable, { onPress: () => { void onSelect?.(); } }, children);
    const ItemTitle = ({ children }: { children?: React.ReactNode }) => React.createElement(Text, null, children);
    return {
        Root: Passthrough,
        Trigger: Passthrough,
        Content: Passthrough,
        Group: Passthrough,
        Label: ItemTitle,
        CheckboxItem: PressItem,
        Item: PressItem,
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

import { HymnalMoreMenu } from '@/components/HymnalMoreMenu';
import { HymnalContext } from '@/constants/context';
import { BookSummary, SortMode } from '@/constants/types';
import * as expoRouter from 'expo-router';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

const back = (expoRouter as any).__router.back as jest.Mock;

const bookSummary: BookSummary = {
    name: { short: 'ZH', medium: "Zion's Harp", long: "Zion's Harp" },
    primaryColor: '#111111',
    secondaryColor: '#222222',
    fileExtension: 'png',
    addOn: false,
    indexAvailable: true,
};

async function pressText(label: string) {
    await fireEvent(screen.getByText(label), 'click');
}

async function renderMenu(summary: BookSummary, onSortModeChange = jest.fn(), deleteHymnal = jest.fn()) {
    await render(
        <HymnalContext.Provider value={{ deleteHymnal } as any}>
            <HymnalMoreMenu bookSummary={summary} sortMode={SortMode.NUMERICAL} onSortModeChange={onSortModeChange} />
        </HymnalContext.Provider>,
    );
    return { onSortModeChange, deleteHymnal };
}

describe('HymnalMoreMenu', () => {
    beforeEach(() => {
        jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('renders sort actions and reports the selected mode', async () => {
        const { onSortModeChange } = await renderMenu(bookSummary);

        expect(screen.getByText('Sorting Options')).toBeTruthy();
        await pressText('Numerical');
        await pressText('Alphabetical');
        await pressText('Topical');
        expect(onSortModeChange).toHaveBeenNthCalledWith(1, SortMode.NUMERICAL);
        expect(onSortModeChange).toHaveBeenNthCalledWith(2, SortMode.ALPHABETICAL);
        expect(onSortModeChange).toHaveBeenNthCalledWith(3, SortMode.TOPICAL);
    });

    it('hides topical sort when the hymnal has no index', async () => {
        await renderMenu({ ...bookSummary, indexAvailable: false });

        expect(screen.getByText('Numerical')).toBeTruthy();
        expect(screen.queryByText('Topical')).toBeNull();
    });

    it('confirms removal and deletes the hymnal', async () => {
        const { deleteHymnal } = await renderMenu(bookSummary);
        await pressText('Remove Hymnal');

        const buttons = (Alert.alert as jest.Mock).mock.calls[0][2];
        await buttons[1].onPress();
        expect(back).toHaveBeenCalledTimes(1);
        expect(deleteHymnal).toHaveBeenCalledWith('ZH');
    });
});
