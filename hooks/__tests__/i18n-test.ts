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
import { getLocales } from 'expo-localization';
import { useI18n } from '@/hooks/useI18n';
import { PreferencesContext } from '@/hooks/usePreferences';

jest.mock('expo-localization', () => ({
    getLocales: jest.fn(() => [{ languageCode: 'en' }]),
}));

const mockedGetLocales = jest.mocked(getLocales);

function withLanguage(languageOverride: string | null) {
    return function LanguageWrapper({ children }: { children: React.ReactNode }) {
        return React.createElement(
            PreferencesContext.Provider,
            { value: { languageOverride } as never },
            children,
        );
    };
}

describe('useI18n', () => {
    beforeEach(() => {
        mockedGetLocales.mockReset();
        mockedGetLocales.mockReturnValue([{ languageCode: 'en' }] as never);
    });

    it('uses the language override and a shared i18n instance', async () => {
        mockedGetLocales.mockClear();
        const first = await renderHook(() => useI18n(), {
            wrapper: withLanguage('en'),
        });

        expect(first.result.current.locale).toBe('en');
        expect(first.result.current.enableFallback).toBe(true);
        expect(mockedGetLocales).not.toHaveBeenCalled();
        expect(first.result.current.t('settings')).toBe('Settings');

        mockedGetLocales.mockReturnValue([{ languageCode: 'es' }] as never);
        const second = await renderHook(() => useI18n(), {
            wrapper: withLanguage(null),
        });

        expect(second.result.current).toBe(first.result.current);
        expect(second.result.current.locale).toBe('es');
        expect(typeof second.result.current.t('settings')).toBe('string');
        expect(second.result.current.t('settings')).toBe('Configuración');
    });

    it('falls back to the device language and then to en', async () => {
        mockedGetLocales.mockReturnValue([{ languageCode: 'de' }] as never);
        const device = await renderHook(() => useI18n());
        expect(device.result.current.locale).toBe('de');

        mockedGetLocales.mockReturnValue([]);
        const empty = await renderHook(() => useI18n(), {
            wrapper: withLanguage(null),
        });
        expect(empty.result.current.locale).toBe('en');

        mockedGetLocales.mockReturnValue([{}] as never);
        const missingCode = await renderHook(() => useI18n(), {
            wrapper: withLanguage(null),
        });
        expect(missingCode.result.current.locale).toBe('en');
        expect(missingCode.result.current.t('settings')).toBe('Settings');
    });
});
