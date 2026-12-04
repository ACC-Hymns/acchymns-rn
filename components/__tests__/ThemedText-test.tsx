jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

import { ThemedText } from '@/components/ThemedText';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

jest.mock('@/hooks/useColorScheme', () => ({
    useColorScheme: () => 'light',
}));

function flatStyle(label: string) {
    return StyleSheet.flatten(screen.getByText(label).props.style);
}

describe('ThemedText', () => {
    it('renders default text with the theme color', async () => {
        await render(<ThemedText>Default line</ThemedText>);

        expect(screen.getByText('Default line')).toBeTruthy();
        expect(flatStyle('Default line')).toEqual(expect.objectContaining({
            fontSize: 16,
            lineHeight: 24,
        }));
    });

    it('applies title, semibold, subtitle, and link styles', async () => {
        await render(
            <>
                <ThemedText type="title">Title line</ThemedText>
                <ThemedText type="defaultSemiBold">Semibold line</ThemedText>
                <ThemedText type="subtitle">Subtitle line</ThemedText>
                <ThemedText type="link">Link line</ThemedText>
            </>,
        );

        expect(flatStyle('Title line')).toEqual(expect.objectContaining({
            fontSize: 32,
            fontWeight: '700',
            lineHeight: 32,
        }));
        expect(flatStyle('Semibold line')).toEqual(expect.objectContaining({
            fontSize: 16,
            fontWeight: '600',
        }));
        expect(flatStyle('Subtitle line')).toEqual(expect.objectContaining({
            fontSize: 20,
            fontWeight: '700',
        }));
        expect(flatStyle('Link line')).toEqual(expect.objectContaining({
            fontSize: 16,
            lineHeight: 30,
            color: '#0a7ea4',
        }));
    });

    it('uses a custom light color', async () => {
        await render(<ThemedText lightColor="#112233">Tinted</ThemedText>);

        expect(flatStyle('Tinted').color).toBe('#112233');
    });
});
