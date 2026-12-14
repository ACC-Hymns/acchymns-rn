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
import { useFeatureFlagVariantKey } from 'posthog-react-native';
import { isFeatureFlagEnabled, useAppFeatureFlag } from '@/hooks/useAppFeatureFlag';
import { PreferencesContext } from '@/hooks/usePreferences';

jest.mock('posthog-react-native', () => ({
    useFeatureFlagVariantKey: jest.fn(),
}));

const mockedUseFeatureFlag = jest.mocked(useFeatureFlagVariantKey);

function withPreferences(value: {
    developerMode: boolean | null;
    featureFlagOverrides: Record<string, boolean> | null;
}) {
    return function PreferencesWrapper({ children }: { children: React.ReactNode }) {
        return React.createElement(
            PreferencesContext.Provider,
            { value: value as never },
            children,
        );
    };
}

describe('isFeatureFlagEnabled', () => {
    it('treats undefined as disabled and booleans as themselves', () => {
        expect(isFeatureFlagEnabled(undefined)).toBe(false);
        expect(isFeatureFlagEnabled(true)).toBe(true);
        expect(isFeatureFlagEnabled(false)).toBe(false);
    });

    it('parses the strings true and false and coerces other strings', () => {
        expect(isFeatureFlagEnabled('true')).toBe(true);
        expect(isFeatureFlagEnabled('false')).toBe(false);
        expect(isFeatureFlagEnabled('yes')).toBe(true);
        expect(isFeatureFlagEnabled('TRUE')).toBe(true);
        expect(isFeatureFlagEnabled('')).toBe(false);
    });
});

describe('useAppFeatureFlag', () => {
    beforeEach(() => {
        mockedUseFeatureFlag.mockReset();
        mockedUseFeatureFlag.mockReturnValue('remote-value');
        expect(__DEV__).toBe(true);
    });

    it('returns the override when developer settings are enabled', async () => {
        const withNullMode = await renderHook(() => useAppFeatureFlag('discover'), {
            wrapper: withPreferences({
                developerMode: null,
                featureFlagOverrides: { discover: false },
            }),
        });
        expect(withNullMode.result.current).toBe(false);

        const withDeveloperMode = await renderHook(() => useAppFeatureFlag('discover'), {
            wrapper: withPreferences({
                developerMode: true,
                featureFlagOverrides: { discover: true },
            }),
        });
        expect(withDeveloperMode.result.current).toBe(true);
        expect(mockedUseFeatureFlag).toHaveBeenCalledWith('discover');
    });

    it('returns the remote value when no override is set', async () => {
        mockedUseFeatureFlag.mockReturnValue(undefined);
        const missingKey = await renderHook(() => useAppFeatureFlag('bottom-accessory'), {
            wrapper: withPreferences({
                developerMode: null,
                featureFlagOverrides: { discover: true },
            }),
        });
        expect(missingKey.result.current).toBeUndefined();

        mockedUseFeatureFlag.mockReturnValue('remote-on');
        const emptyOverrides = await renderHook(() => useAppFeatureFlag('bottom-accessory'), {
            wrapper: withPreferences({
                developerMode: null,
                featureFlagOverrides: null,
            }),
        });
        expect(emptyOverrides.result.current).toBe('remote-on');
    });

    it('ignores overrides when developer mode is off', async () => {
        mockedUseFeatureFlag.mockReturnValue('remote-value');
        const rendered = await renderHook(() => useAppFeatureFlag('discover'), {
            wrapper: withPreferences({
                developerMode: false,
                featureFlagOverrides: { discover: true },
            }),
        });

        expect(rendered.result.current).toBe('remote-value');
    });
});
