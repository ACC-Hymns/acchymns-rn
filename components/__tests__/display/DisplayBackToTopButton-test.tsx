jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

jest.mock('@expo/ui/swift-ui', () => {
    const React = require('react');
    const { Pressable, Text, View } = require('react-native');
    const Host = ({ children }: { children?: React.ReactNode }) => React.createElement(View, null, children);
    const Button = ({ label, onPress }: { label?: string; onPress?: () => void }) =>
        React.createElement(Pressable, { onPress }, React.createElement(Text, null, label));
    return { Host, Button };
});

jest.mock('@expo/ui/swift-ui/modifiers', () => ({
    accessibilityIdentifier: () => ({}),
    buttonBorderShape: () => ({}),
    buttonStyle: () => ({}),
    controlSize: () => ({}),
    labelStyle: () => ({}),
}));

jest.mock('@react-native-vector-icons/ionicons', () => {
    const React = require('react');
    const { Text } = require('react-native');
    const Icon = ({ name }: { name: string }) => React.createElement(Text, null, name);
    return { __esModule: true, default: Icon };
});

import { DisplayBackToTopButton } from '@/components/display/DisplayBackToTopButton';
import { fireEvent, render, screen } from '@testing-library/react-native';

async function pressText(label: string) {
    await fireEvent(screen.getByText(label), 'click');
}

describe('DisplayBackToTopButton', () => {
    it('renders nothing when hidden', async () => {
        const view = await render(
            <DisplayBackToTopButton visible={false} theme="light" bottom={24} isIOS={false} onPress={jest.fn()} />,
        );
        expect(view.toJSON()).toBeNull();
    });

    it('renders a touchable and fires onPress when not iOS', async () => {
        const onPress = jest.fn();
        await render(
            <DisplayBackToTopButton visible theme="light" bottom={24} isIOS={false} onPress={onPress} />,
        );

        expect(screen.getByText('chevron-up')).toBeTruthy();
        await pressText('chevron-up');
        expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('renders the swift-ui host path and fires onPress on iOS', async () => {
        const onPress = jest.fn();
        await render(
            <DisplayBackToTopButton visible theme="dark" bottom={32} isIOS onPress={onPress} />,
        );

        expect(screen.getByText('Back to top')).toBeTruthy();
        await pressText('Back to top');
        expect(onPress).toHaveBeenCalledTimes(1);
    });
});
