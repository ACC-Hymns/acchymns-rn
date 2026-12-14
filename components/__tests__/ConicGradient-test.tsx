jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

jest.mock('@shopify/react-native-skia', () => {
    const React = require('react');
    const { View } = require('react-native');
    const Passthrough = ({ children }: { children?: React.ReactNode }) => React.createElement(View, null, children);
    return {
        Canvas: ({ children }: { children?: React.ReactNode }) =>
            React.createElement(View, { testID: 'skia-canvas' }, children),
        RoundedRect: Passthrough,
        SweepGradient: Passthrough,
        Group: Passthrough,
        Rect: Passthrough,
        Mask: Passthrough,
        vec: (x: number, y: number) => ({ x, y }),
        useClock: () => ({ value: 0 }),
    };
});

jest.mock('react-native-reanimated', () => ({
    __esModule: true,
    default: { View: require('react-native').View },
    useDerivedValue: (updater: () => unknown) => ({ value: updater() }),
}));

import { ConicGradientRenderer } from '@/components/ConicGradient';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { View } from 'react-native';

async function layoutChild() {
    await fireEvent(screen.getByTestId('child'), 'layout', {
        nativeEvent: { layout: { x: 2, y: 4, width: 100, height: 40 } },
    });
}

describe('ConicGradientRenderer', () => {
    it('draws the gradient after layout when enabled', async () => {
        const onLayout = jest.fn();
        await render(
            <ConicGradientRenderer enabled colors={['#ffffff', '#000000']}>
                <View testID="child" onLayout={onLayout} />
            </ConicGradientRenderer>,
        );

        expect(screen.queryByTestId('skia-canvas')).toBeNull();
        await layoutChild();
        expect(onLayout).toHaveBeenCalled();
        expect(screen.getByTestId('skia-canvas')).toBeTruthy();
    });

    it('skips the canvas when disabled', async () => {
        await render(
            <ConicGradientRenderer enabled={false} colors={['#ffffff', '#000000']}>
                <View testID="child" />
            </ConicGradientRenderer>,
        );

        await layoutChild();
        expect(screen.queryByTestId('skia-canvas')).toBeNull();
        expect(screen.getByTestId('child')).toBeTruthy();
    });
});
