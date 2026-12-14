import React from 'react';
import { renderHook } from '@testing-library/react-native';

jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        multiGet: jest.fn(async () => []),
        multiSet: jest.fn(async () => undefined),
        multiRemove: jest.fn(async () => undefined),
        getItem: jest.fn(async () => null),
        setItem: jest.fn(async () => undefined),
        removeItem: jest.fn(async () => undefined),
    },
}));

jest.mock('@/scripts/broadcast', () => ({
    validate_token: jest.fn(async () => ({ status: 200 })),
}));
import { Colors } from '@/constants/Colors';
import { useThemeColor } from '@/hooks/useThemeColor';
import { PreferencesContext } from '@/hooks/usePreferences';

function withTheme(themeOverride: 'light' | 'dark') {
    return function ThemeWrapper({ children }: { children: React.ReactNode }) {
        return React.createElement(
            PreferencesContext.Provider,
            { value: { themeOverride } as never },
            children,
        );
    };
}

describe('useThemeColor', () => {
    it('uses the light prop color when the scheme is light', async () => {
        const rendered = await renderHook(
            () => useThemeColor({ light: '#abcdef', dark: '#111111' }, 'text'),
            { wrapper: withTheme('light') },
        );

        expect(rendered.result.current).toBe('#abcdef');
    });

    it('uses Colors.light when the light prop is missing', async () => {
        const rendered = await renderHook(
            () => useThemeColor({}, 'text'),
            { wrapper: withTheme('light') },
        );

        expect(rendered.result.current).toBe(Colors.light.text);
    });

    it('uses the dark prop color when the scheme is forced dark', async () => {
        const rendered = await renderHook(
            () => useThemeColor({ light: '#abcdef', dark: '#123456' }, 'text'),
            { wrapper: withTheme('dark') },
        );

        expect(rendered.result.current).toBe('#123456');
    });

    it('uses Colors.dark when the dark prop is missing', async () => {
        const rendered = await renderHook(
            () => useThemeColor({ light: '#abcdef' }, 'text'),
            { wrapper: withTheme('dark') },
        );

        expect(rendered.result.current).toBe(Colors.dark.text);
    });
});
