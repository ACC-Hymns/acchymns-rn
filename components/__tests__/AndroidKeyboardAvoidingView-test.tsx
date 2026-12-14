jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

jest.mock('react-native-keyboard-controller', () => {
    const React = require('react');
    const { View } = require('react-native');
    const KeyboardAvoidingView = ({ children, behavior }: { children: React.ReactNode; behavior?: string }) =>
        React.createElement(View, { testID: 'android-kav', accessibilityHint: behavior }, children);
    return { KeyboardAvoidingView };
});

import AndroidKeyboardAvoidingView from '@/components/AndroidKeyboardAvoidingView';
import { render, screen } from '@testing-library/react-native';
import { Platform, Text } from 'react-native';

const originalOS = Platform.OS;

afterEach(() => {
    Platform.OS = originalOS;
});

describe('AndroidKeyboardAvoidingView', () => {
    it('returns children directly when the platform is not android', async () => {
        Platform.OS = 'ios';
        await render(
            <AndroidKeyboardAvoidingView>
                <Text>ios child</Text>
            </AndroidKeyboardAvoidingView>,
        );

        expect(screen.getByText('ios child')).toBeTruthy();
        expect(screen.queryByTestId('android-kav')).toBeNull();
    });

    it('wraps children on android', async () => {
        Platform.OS = 'android';
        await render(
            <AndroidKeyboardAvoidingView>
                <Text>android child</Text>
            </AndroidKeyboardAvoidingView>,
        );

        expect(screen.getByText('android child')).toBeTruthy();
        expect(screen.getByTestId('android-kav').props.accessibilityHint).toBe('padding');
    });
});
