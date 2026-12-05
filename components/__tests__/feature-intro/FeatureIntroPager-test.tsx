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
        cancelAnimation: jest.fn(),
        runOnJS: (fn: (...args: any[]) => any) => fn,
        interpolate: () => 8,
        Extrapolation: { CLAMP: 'clamp' },
    };
});

jest.mock('react-native-gesture-handler', () => {
    const React = require('react');
    const { View } = require('react-native');
    function chainable() {
        const proxy: any = new Proxy({}, {
            get: () => () => proxy,
        });
        return proxy;
    }
    return {
        GestureDetector: ({ children }: { children?: React.ReactNode }) => React.createElement(View, null, children),
        Gesture: { Pan: () => chainable() },
    };
});

import { FeatureIntroPager } from '@/components/feature-intro/FeatureIntroPager';
import { FEATURE_INTRO_SLIDES } from '@/constants/featureIntro';
import { fireEvent, render, screen } from '@testing-library/react-native';

const slides = FEATURE_INTRO_SLIDES.filter((slide) =>
    slide.id === 'rewrite' || slide.id === 'languages' || slide.id === 'swipe',
);

async function pressText(label: string) {
    await fireEvent(screen.getByText(label), 'click');
}

describe('FeatureIntroPager', () => {
    it('renders slides and skips', async () => {
        const onSkip = jest.fn();
        const onComplete = jest.fn();
        await render(<FeatureIntroPager slides={slides} onSkip={onSkip} onComplete={onComplete} />);

        expect(screen.getByText('A Fresh New Hymnal')).toBeTruthy();
        expect(screen.getByText('English')).toBeTruthy();
        expect(screen.getByText('142')).toBeTruthy();
        await pressText('Skip');
        expect(onSkip).toHaveBeenCalledTimes(1);
        expect(onComplete).not.toHaveBeenCalled();
    });

    it('pages forward until complete', async () => {
        const onComplete = jest.fn();
        await render(<FeatureIntroPager slides={slides} onSkip={jest.fn()} onComplete={onComplete} />);

        await pressText('Next');
        await pressText('Next');
        expect(screen.getByText('Get Started')).toBeTruthy();
        await pressText('Get Started');
        expect(onComplete).toHaveBeenCalledTimes(1);
    });
});
