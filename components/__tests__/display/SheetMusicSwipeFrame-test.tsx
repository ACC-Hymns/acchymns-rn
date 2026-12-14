jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

jest.mock('expo-haptics', () => ({
    impactAsync: jest.fn(),
    ImpactFeedbackStyle: { Light: 'light' },
}));

jest.mock('react-native-worklets', () => ({
    scheduleOnRN: (fn: (...args: any[]) => void, ...args: any[]) => fn(...args),
}));

jest.mock('react-native-reanimated', () => {
    const { View } = require('react-native');
    function shared(initial: number) {
        const state = {
            value: initial,
            get() { return state.value; },
            set(next: number) { state.value = next; },
        };
        return state;
    }
    return {
        __esModule: true,
        default: { View },
        View,
        useSharedValue: (initial: number) => shared(initial),
        useAnimatedStyle: (updater: () => object) => {
            try {
                return updater();
            } catch {
                return {};
            }
        },
        withSpring: (value: number) => value,
    };
});

jest.mock('react-native-gesture-handler', () => {
    const React = require('react');
    const { View } = require('react-native');
    const gestures: any[] = [];
    function chainable(kind: string) {
        const gesture: any = { kind, handlers: {} };
        const proxy = new Proxy(gesture, {
            get(target, prop) {
                if (prop === 'handlers' || prop === 'kind') return target[prop];
                if (prop === 'onUpdate' || prop === 'onEnd' || prop === 'onBegin') {
                    return (callback: any) => {
                        target.handlers[prop] = callback;
                        return proxy;
                    };
                }
                return () => proxy;
            },
        });
        gestures.push(gesture);
        return proxy;
    }
    return {
        GestureDetector: ({ children }: { children?: React.ReactNode }) => React.createElement(View, null, children),
        Gesture: { Pan: () => chainable('pan') },
        __gestures: gestures,
    };
});

import { SheetMusicSwipeFrame } from '@/components/display/SheetMusicSwipeFrame';
import { act, render, screen } from '@testing-library/react-native';
import * as GestureHandler from 'react-native-gesture-handler';
import { Text } from 'react-native';

const gestures = (GestureHandler as any).__gestures as { handlers: Record<string, (event?: any) => void> }[];

describe('SheetMusicSwipeFrame', () => {
    beforeEach(() => {
        gestures.length = 0;
    });

    it('shows neighboring song numbers and swipes to them', async () => {
        const onSwipeToPrevious = jest.fn();
        const onSwipeToNext = jest.fn();
        await render(
            <SheetMusicSwipeFrame
                theme="light"
                isZoomedOut
                previousSongNumber="11"
                nextSongNumber="13"
                onSwipeToPrevious={onSwipeToPrevious}
                onSwipeToNext={onSwipeToNext}
            >
                <Text>sheet</Text>
            </SheetMusicSwipeFrame>,
        );

        expect(screen.getByText('sheet')).toBeTruthy();
        expect(screen.getByText('11')).toBeTruthy();
        expect(screen.getByText('13')).toBeTruthy();

        const pan = gestures[gestures.length - 1];
        await act(async () => {
            pan.handlers.onUpdate({ translationX: 80 });
            pan.handlers.onEnd();
        });
        expect(onSwipeToPrevious).toHaveBeenCalledTimes(1);

        await act(async () => {
            pan.handlers.onUpdate({ translationX: -80 });
            pan.handlers.onEnd();
        });
        expect(onSwipeToNext).toHaveBeenCalledTimes(1);
    });

    it('renders without peek labels', async () => {
        await render(
            <SheetMusicSwipeFrame
                theme="dark"
                isZoomedOut={false}
                onSwipeToPrevious={jest.fn()}
                onSwipeToNext={jest.fn()}
            >
                <Text>only sheet</Text>
            </SheetMusicSwipeFrame>,
        );

        expect(screen.getByText('only sheet')).toBeTruthy();
        expect(screen.queryByText('11')).toBeNull();
    });
});
