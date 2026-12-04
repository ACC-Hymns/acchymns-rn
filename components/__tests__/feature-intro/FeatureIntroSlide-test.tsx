jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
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

import { FeatureIntroSlide } from '@/components/feature-intro/FeatureIntroSlide';
import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

const slideProps = {
    icon: 'sparkles' as const,
    gradient: ['#007AFF', '#5AC8FA'] as const,
    title: 'A fresh hymnal',
    body: 'Songs are easier to find.',
};

describe('FeatureIntroSlide', () => {
    it('shows the title, body, and icon', async () => {
        await render(<FeatureIntroSlide {...slideProps} />);

        expect(screen.getByText('A fresh hymnal')).toBeTruthy();
        expect(screen.getByText('Songs are easier to find.')).toBeTruthy();
        expect(screen.getByText('sparkles')).toBeTruthy();
        expect(screen.queryByText('extra child')).toBeNull();
    });

    it('renders a children container when children are passed', async () => {
        await render(
            <FeatureIntroSlide {...slideProps}>
                <Text>extra child</Text>
            </FeatureIntroSlide>,
        );

        expect(screen.getByText('extra child')).toBeTruthy();
    });
});
