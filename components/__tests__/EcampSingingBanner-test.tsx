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

jest.mock('expo-router', () => {
    const push = jest.fn();
    const dismissTo = jest.fn();
    return {
        router: { push, dismissTo, back: jest.fn(), replace: jest.fn() },
        usePathname: () => '/',
        useRouter: () => ({ push, dismissTo }),
        useLocalSearchParams: () => ({}),
        __router: { push, dismissTo },
    };
});

jest.mock('expo-glass-effect', () => {
    const React = require('react');
    const { View } = require('react-native');
    return {
        GlassView: ({ children }: { children?: React.ReactNode }) => React.createElement(View, null, children),
        isGlassEffectAPIAvailable: () => false,
        isLiquidGlassAvailable: () => false,
    };
});

jest.mock('expo-haptics', () => ({
    impactAsync: jest.fn(),
    ImpactFeedbackStyle: { Light: 'light' },
}));

jest.mock('react-native-worklets', () => ({
    scheduleOnRN: (fn: (...args: any[]) => void, ...args: any[]) => fn(...args),
}));

jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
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
        withTiming: (value: number, _config?: object, callback?: (finished?: boolean) => void) => {
            callback?.(true);
            return value;
        },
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
                if (prop === 'onBegin' || prop === 'onUpdate' || prop === 'onEnd') {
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
        Gesture: {
            Pan: () => chainable('pan'),
            Tap: () => chainable('tap'),
        },
        __gestures: gestures,
    };
});

jest.mock('@/hooks/useTabBarMediaAccessoryVisible', () => ({
    useTabBarMediaAccessoryVisible: () => false,
}));

jest.mock('@/hooks/useEcampDisplayState', () => {
    const bannerState = {
        display: null as null | { songNumber: number },
        displayKey: 'camp',
        songKey: 'song',
        hymnalLabel: null as string | null,
        songRoute: null as null | { bookId: string; number: string },
        hidden: false,
        dismissBanner: jest.fn(),
    };
    return {
        useEcampDisplayState: () => bannerState,
        __bannerState: bannerState,
    };
});

import EcampSingingBanner from '@/components/EcampSingingBanner';
import * as ecampState from '@/hooks/useEcampDisplayState';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as expoRouter from 'expo-router';
import * as GestureHandler from 'react-native-gesture-handler';
import { StyleSheet, View } from 'react-native';

const bannerState = (ecampState as any).__bannerState;
const router = (expoRouter as any).__router as { push: jest.Mock; dismissTo: jest.Mock };
const gestures = (GestureHandler as any).__gestures as { kind: string; handlers: Record<string, (event?: any) => void> }[];

function latestPan() {
    return [...gestures].reverse().find((gesture) => gesture.kind === 'pan');
}

describe('EcampSingingBanner', () => {
    beforeEach(() => {
        bannerState.display = null;
        bannerState.hymnalLabel = null;
        bannerState.songRoute = null;
        bannerState.hidden = false;
        bannerState.dismissBanner.mockClear();
        router.push.mockClear();
        router.dismissTo.mockClear();
        gestures.length = 0;
    });

    it('renders nothing when there is no display', async () => {
        const view = await render(<EcampSingingBanner />);
        expect(view.toJSON()).toBeNull();
    });

    it('keeps a dismissed banner in the tree without accepting touches', async () => {
        bannerState.display = { songNumber: 42 };
        bannerState.hymnalLabel = "Zion's Harp";
        bannerState.songRoute = { bookId: 'ZH', number: '42' };
        bannerState.hidden = true;
        const view = await render(<EcampSingingBanner />);

        expect(screen.getByText('42', { includeHiddenElements: true })).toBeTruthy();
        const hidden = view.container.queryAll((node) => node.type === 'View').find((node) => StyleSheet.flatten(node.props.style)?.opacity === 0);
        expect(hidden?.props.pointerEvents).toBe('none');
    });

    it('opens the song and dismisses from a downward swipe', async () => {
        bannerState.display = { songNumber: 42 };
        bannerState.hymnalLabel = "Zion's Harp";
        bannerState.songRoute = { bookId: 'ZH', number: '42' };
        await render(<EcampSingingBanner />);

        expect(screen.getByText("Zion's Harp")).toBeTruthy();
        await fireEvent(screen.getByText('View'), 'click');
        await fireEvent(screen.getByText('View'), 'click');
        expect(router.dismissTo).toHaveBeenCalledWith('/(main)/(tabs)/(home)');
        expect(router.push).toHaveBeenCalledTimes(1);
        expect(router.push).toHaveBeenCalledWith({
            pathname: '/display/[id]/[number]',
            params: { id: 'ZH', number: '42', ghost: '1' },
        });

        await act(async () => {
            latestPan()?.handlers.onEnd?.({ translationY: 80, velocityY: 0 });
        });
        expect(bannerState.dismissBanner).toHaveBeenCalledTimes(1);
    });
});
