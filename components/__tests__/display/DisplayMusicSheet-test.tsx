jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

jest.mock('expo-localization', () => ({
    getLocales: () => [{ languageCode: 'en' }],
}));

jest.mock('@react-native-vector-icons/ionicons', () => {
    const React = require('react');
    const { Text } = require('react-native');
    const Icon = ({ name }: { name: string }) => React.createElement(Text, null, name);
    return { __esModule: true, default: Icon };
});

jest.mock('expo-haptics', () => ({
    impactAsync: jest.fn(),
    ImpactFeedbackStyle: { Light: 'light' },
}));

jest.mock('expo-audio', () => ({
    createAudioPlayer: jest.fn(() => ({
        isLoaded: true,
        playing: false,
        currentTime: 0,
        duration: 1,
        addListener: jest.fn(() => ({ remove: jest.fn() })),
        seekTo: jest.fn(),
        play: jest.fn(),
        release: jest.fn(),
    })),
}));

jest.mock('expo-asset', () => ({
    Asset: {
        fromModule: () => ({
            name: 'C4',
            type: 'mp3',
            uri: 'file://C4.mp3',
            localUri: 'file://C4.mp3',
            downloadAsync: jest.fn(),
        }),
    },
}));

jest.mock('@/constants/trackPlayer', () => ({
    usePianoPlayback: () => ({ playing: false, position: 12, duration: 90 }),
    togglePianoPlayback: jest.fn(async () => undefined),
    seekPianoPlayback: jest.fn(),
    ensurePlaybackAudio: jest.fn(async () => undefined),
    logPlayback: jest.fn(),
}));

jest.mock('@react-native-community/slider', () => {
    const React = require('react');
    const { View } = require('react-native');
    return {
        __esModule: true,
        default: (props: object) => React.createElement(View, { testID: 'piano-slider', ...props }),
    };
});

jest.mock('@expo/ui/community/segmented-control', () => {
    const React = require('react');
    const { View, Text } = require('react-native');
    return {
        SegmentedControl: ({ values }: { values: string[] }) =>
            React.createElement(View, null, values.map((value) => React.createElement(Text, { key: value }, value))),
    };
});

jest.mock('@expo/ui/community/bottom-sheet', () => {
    const React = require('react');
    const { View } = require('react-native');
    const BottomSheetModal = React.forwardRef((props: any, ref: any) => {
        const [open, setOpen] = React.useState(false);
        React.useImperativeHandle(ref, () => ({
            present: () => {
                setOpen(true);
                props.onChange?.(0);
            },
            dismiss: () => {
                setOpen(false);
                props.onChange?.(-1);
            },
        }));
        if (!open) {
            return null;
        }
        return React.createElement(View, null, props.children);
    });
    return {
        BottomSheetModal,
        BottomSheetView: ({ children }: { children?: React.ReactNode }) => React.createElement(View, null, children),
        BottomSheetModalProvider: ({ children }: { children?: React.ReactNode }) =>
            React.createElement(View, null, children),
    };
});

import { DisplayMusicSheet, type DisplayMusicSheetHandle } from '@/components/display/DisplayMusicSheet';
import { togglePianoPlayback } from '@/constants/trackPlayer';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';

async function renderSheet(props: Partial<React.ComponentProps<typeof DisplayMusicSheet>> = {}) {
    const ref = createRef<DisplayMusicSheetHandle>();
    const onOpenChange = jest.fn();
    const onSelectedIndexChange = jest.fn();
    await render(
        <DisplayMusicSheet
            ref={ref}
            theme="light"
            songNotes={['C4']}
            hasPiano={false}
            isHorizontal={false}
            selectedIndex={0}
            onSelectedIndexChange={onSelectedIndexChange}
            onOpenChange={onOpenChange}
            {...props}
        />,
    );
    return { ref, onOpenChange, onSelectedIndexChange };
}

describe('DisplayMusicSheet', () => {
    it('stays closed until present, then shows notes', async () => {
        const { ref, onOpenChange } = await renderSheet();

        expect(screen.queryByText('C4')).toBeNull();
        await act(async () => {
            ref.current?.present();
        });
        expect(screen.getByText('Notes')).toBeTruthy();
        expect(screen.getByText('All')).toBeTruthy();
        expect(screen.getByText('C4')).toBeTruthy();
        expect(onOpenChange).toHaveBeenCalledWith(true);

        await act(async () => {
            ref.current?.dismiss();
        });
        expect(screen.queryByText('C4')).toBeNull();
        expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('shows piano controls when the sheet is open', async () => {
        const { ref } = await renderSheet({ songNotes: [], hasPiano: true });
        await act(async () => {
            ref.current?.present();
        });

        expect(screen.getByText('Piano')).toBeTruthy();
        expect(screen.getByText('0:12')).toBeTruthy();
        expect(screen.getByText('1:30')).toBeTruthy();
        expect(screen.getByTestId('piano-slider')).toBeTruthy();
        await fireEvent(screen.getByText('play'), 'click');
        expect(togglePianoPlayback).toHaveBeenCalledWith('sheet');
    });
});
