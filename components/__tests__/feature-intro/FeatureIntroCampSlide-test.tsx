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

import { FeatureIntroCampSlide } from '@/components/feature-intro/FeatureIntroCampSlide';
import { HymnalContext } from '@/constants/context';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Switch } from 'react-native';

describe('FeatureIntroCampSlide', () => {
    it('toggles the camp banner switch', async () => {
        const setRecommendedHymnBannerEnabled = jest.fn();
        const view = await render(
            <HymnalContext.Provider
                value={{
                    recommendedHymnBannerEnabled: true,
                    setRecommendedHymnBannerEnabled,
                } as any}
            >
                <FeatureIntroCampSlide
                    icon="musical-notes"
                    gradient={['#6E5A72', '#FFB74D']}
                    title="Camp singing"
                    body="Follow the hymn being sung."
                />
            </HymnalContext.Provider>,
        );

        expect(screen.getByText('Camp singing')).toBeTruthy();
        expect(screen.getByText('Follow the hymn being sung.')).toBeTruthy();
        expect(screen.getByText('142')).toBeTruthy();
        expect(screen.getByText("Zion's Harp")).toBeTruthy();
        expect(screen.getByText('Live Hymn Banner')).toBeTruthy();
        await fireEvent(screen.getByRole('switch'), 'valueChange', false);
        expect(setRecommendedHymnBannerEnabled).toHaveBeenCalledWith(false);
    });
});
