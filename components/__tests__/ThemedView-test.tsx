jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

import { ThemedView } from '@/components/ThemedView';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text, View } from 'react-native';

jest.mock('@/hooks/useColorScheme', () => ({
    useColorScheme: () => 'light',
}));

describe('ThemedView', () => {
    it('renders children on a custom light background', async () => {
        const view = await render(
            <ThemedView lightColor="#abcdef">
                <Text>Inside</Text>
            </ThemedView>,
        );

        expect(screen.getByText('Inside')).toBeTruthy();
        expect(StyleSheet.flatten(view.root.props.style).backgroundColor).toBe('#abcdef');
    });
});
