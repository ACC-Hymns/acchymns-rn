jest.mock('expo-localization', () => ({
    getLocales: () => [{ languageCode: 'en' }],
}));

jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
}));

jest.mock('@react-native-vector-icons/ionicons/static', () => {
    const React = require('react');
    const { Text } = require('react-native');
    const Icon = ({ name }: { name: string }) => React.createElement(Text, null, name);
    return { __esModule: true, default: Icon };
});

jest.mock('@expo/ui/community/bottom-sheet', () => {
    const React = require('react');
    const { View } = require('react-native');
    const sheet = { dismiss: jest.fn(), present: jest.fn() };
    const BottomSheetModal = React.forwardRef((props: any, ref: any) => {
        React.useImperativeHandle(ref, () => sheet);
        React.useEffect(() => {
            void props.onChange?.(0);
        }, []);
        return React.createElement(View, null, props.children);
    });
    return {
        BottomSheetModal,
        BottomSheetView: ({ children }: { children?: React.ReactNode }) => React.createElement(View, null, children),
        __sheet: sheet,
    };
});

jest.mock('react-native-gesture-handler', () => {
    const React = require('react');
    return {
        FlatList: require('react-native').FlatList,
        GestureDetector: ({ children }: { children?: React.ReactNode }) => children,
        Gesture: { Pan: () => ({}) },
    };
});

import { DiscoverFiltersBottomSheet } from '@/components/DiscoverFiltersBottomSheet';
import { HymnalContext } from '@/constants/context';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as BottomSheet from '@expo/ui/community/bottom-sheet';
import { createRef } from 'react';

const sheet = (BottomSheet as any).__sheet as { dismiss: jest.Mock; present: jest.Mock };

const book = (id: string, medium: string) => ({
    name: { short: id, medium, long: medium },
    primaryColor: '#111',
    secondaryColor: '#222',
    fileExtension: 'png',
    addOn: false,
    indexAvailable: false,
});

async function renderSheet(selected: string[], setSelectedHymnals = jest.fn()) {
    const onSheetChanges = jest.fn();
    const ref = createRef<any>();
    await render(
        <HymnalContext.Provider
            value={{
                BOOK_DATA: {
                    GH: book('GH', 'Grace Hymnal'),
                    ZH: book('ZH', "Zion's Harp"),
                },
            } as any}
        >
            <DiscoverFiltersBottomSheet
                bottomSheetModalRef={ref}
                hymnalsAvailable={['GH', 'ZH']}
                selectedHymnals={selected}
                setSelectedHymnals={setSelectedHymnals}
                onSheetChanges={onSheetChanges}
            />
        </HymnalContext.Provider>,
    );
    return { onSheetChanges, setSelectedHymnals };
}

async function pressText(label: string) {
    await fireEvent(screen.getByText(label), 'click');
}

describe('DiscoverFiltersBottomSheet', () => {
    beforeEach(() => {
        sheet.dismiss.mockClear();
    });

    it('applies a toggled hymnal and closes', async () => {
        const { onSheetChanges, setSelectedHymnals } = await renderSheet(['GH']);
        await waitFor(() => expect(onSheetChanges).toHaveBeenCalledWith(0));

        expect(screen.getByText('Filters')).toBeTruthy();
        expect(screen.getByText('Grace Hymnal')).toBeTruthy();
        await pressText("Zion's Harp");
        await pressText('Confirm');
        expect(setSelectedHymnals).toHaveBeenCalledWith(['GH', 'ZH']);
        expect(sheet.dismiss).toHaveBeenCalledTimes(1);
    });

    it('clears the selection and then cancels', async () => {
        const { setSelectedHymnals } = await renderSheet(['GH']);
        await waitFor(() => expect(screen.getByText('Clear')).toBeTruthy());

        await pressText('Clear');
        expect(screen.getByText('Cancel')).toBeTruthy();
        await pressText('Cancel');
        expect(sheet.dismiss).toHaveBeenCalledTimes(1);
        expect(setSelectedHymnals).not.toHaveBeenCalled();
    });
});
