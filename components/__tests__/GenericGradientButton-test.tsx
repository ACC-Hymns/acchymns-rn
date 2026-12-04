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

import GenericGradientButton from '@/components/GenericGradientButton';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

describe('GenericGradientButton', () => {
    it('renders children and fires press and long press', async () => {
        const onPress = jest.fn();
        const onLongPress = jest.fn();
        await render(
            <GenericGradientButton
                primaryColor="#111111"
                secondaryColor="#222222"
                onPress={onPress}
                onLongPress={onLongPress}
            >
                <Text>Play all</Text>
            </GenericGradientButton>,
        );

        await fireEvent(screen.getByText('Play all'), 'click');
        await fireEvent(screen.getByText('Play all'), 'longPress');
        expect(onPress).toHaveBeenCalledTimes(1);
        expect(onLongPress).toHaveBeenCalledTimes(1);
    });
});
