import { isDeveloperSettingsEnabled } from '@/constants/build';
import {
    INITIAL_PREFERENCES,
    preferencesAfterReset,
    PreferencesState,
} from '@/scripts/preferences';

jest.mock('@react-native-async-storage/async-storage', () =>
    require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('@/scripts/broadcast', () => ({
    validate_token: jest.fn(),
}));

const storedPreferences: PreferencesState = {
    ...INITIAL_PREFERENCES,
    featureIntroSeenVersion: '5.0.1',
    discoverPageVisited: true,
    languageOverride: 'es',
    developerMode: true,
    featureFlagOverrides: { 'discover-page': true },
    hymnalReleaseTag: 'beta',
};

describe('preferencesAfterReset', () => {
    it('clears stored settings and turns developer mode off', () => {
        expect(preferencesAfterReset(storedPreferences)).toEqual({
            ...INITIAL_PREFERENCES,
            featureIntroSeenVersion: '5.0.1',
            developerMode: false,
        });
    });

    it('keeps a completed feature intro from playing again', () => {
        const reset = preferencesAfterReset(storedPreferences);

        expect(reset.featureIntroSeenVersion).toBe('5.0.1');
        expect(reset.featureFlagOverrides).toBeNull();
        expect(reset.developerMode).toBe(false);
    });
});

describe('isDeveloperSettingsEnabled', () => {
    it('honors an explicit choice over the dev-build default', () => {
        expect(isDeveloperSettingsEnabled(false)).toBe(false);
        expect(isDeveloperSettingsEnabled(true)).toBe(true);
    });

    it('uses the build default only when developer mode has never been set', () => {
        expect(isDeveloperSettingsEnabled(null)).toBe(__DEV__);
        expect(isDeveloperSettingsEnabled(undefined)).toBe(__DEV__);
    });
});
