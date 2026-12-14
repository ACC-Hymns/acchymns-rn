import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    ECAMP_CHURCH_ID,
    ECAMP_LOCAL_BROADCAST_TOKEN,
} from '@/constants/broadcastAuth';
import { validate_token } from '@/scripts/broadcast';
import {
    INITIAL_PREFERENCES,
    loadPreferences,
    PREFERENCE_KEYS,
    PreferencesState,
    savePreferences,
    clearPreferences,
} from '@/scripts/preferences';

jest.mock('@react-native-async-storage/async-storage', () =>
    require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('@/scripts/broadcast', () => ({
    validate_token: jest.fn(),
}));

describe('loadPreferences', () => {
    beforeEach(async () => {
        await AsyncStorage.clear();
        jest.mocked(validate_token).mockReset();
    });

    it('returns initial preferences when storage is empty', async () => {
        await expect(loadPreferences()).resolves.toEqual(INITIAL_PREFERENCES);
        expect(validate_token).not.toHaveBeenCalled();
    });

    it('parses boolean keys and skips empty strings', async () => {
        await AsyncStorage.multiSet([
            [PREFERENCE_KEYS.discoverPageVisited, 'true'],
            [PREFERENCE_KEYS.legacyNumberGrouping, 'false'],
            [PREFERENCE_KEYS.postHogOptedIn, 'true'],
            [PREFERENCE_KEYS.invertSheetMusic, 'false'],
            [PREFERENCE_KEYS.recommendedHymnBannerEnabled, 'false'],
            [PREFERENCE_KEYS.developerMode, 'true'],
            [PREFERENCE_KEYS.themeOverride, 'dark'],
        ]);

        const loaded = await loadPreferences();

        expect(loaded.discoverPageVisited).toBe(true);
        expect(loaded.legacyNumberGrouping).toBe(false);
        expect(loaded.postHogOptedIn).toBe(true);
        expect(loaded.invertSheetMusic).toBe(false);
        expect(loaded.recommendedHymnBannerEnabled).toBe(false);
        expect(loaded.developerMode).toBe(true);
        expect(loaded.languageOverride).toBeNull();
        expect(loaded.themeOverride).toBe('dark');
    });

    it('skips empty strings and keeps the banner enabled', async () => {
        jest.mocked(AsyncStorage.multiGet).mockImplementationOnce(async (keys) =>
            (keys ?? []).map((key) => [
                key,
                key === PREFERENCE_KEYS.recommendedHymnBannerEnabled
                    || key === PREFERENCE_KEYS.languageOverride
                    ? ''
                    : null,
            ]),
        );

        const loaded = await loadPreferences();

        expect(loaded.recommendedHymnBannerEnabled).toBe(true);
        expect(loaded.languageOverride).toBeNull();
    });

    it('parses a hymn sign port and falls back when it is zero or not a number', async () => {
        await AsyncStorage.setItem(PREFERENCE_KEYS.hymnSignPort, '90');
        await expect(loadPreferences()).resolves.toEqual(expect.objectContaining({ hymnSignPort: 90 }));

        await AsyncStorage.setItem(PREFERENCE_KEYS.hymnSignPort, '0');
        await expect(loadPreferences()).resolves.toEqual(expect.objectContaining({ hymnSignPort: 81 }));

        await AsyncStorage.setItem(PREFERENCE_KEYS.hymnSignPort, 'abc');
        await expect(loadPreferences()).resolves.toEqual(expect.objectContaining({ hymnSignPort: 81 }));
    });

    it('keeps boolean feature flags and drops everything else', async () => {
        await AsyncStorage.setItem(
            PREFERENCE_KEYS.featureFlagOverrides,
            JSON.stringify({ 'discover-page': true, count: 2, off: false }),
        );
        await expect(loadPreferences()).resolves.toEqual(expect.objectContaining({
            featureFlagOverrides: { 'discover-page': true, off: false },
        }));

        await AsyncStorage.setItem(PREFERENCE_KEYS.featureFlagOverrides, '{}');
        await expect(loadPreferences()).resolves.toEqual(expect.objectContaining({
            featureFlagOverrides: null,
        }));

        await AsyncStorage.setItem(PREFERENCE_KEYS.featureFlagOverrides, '{');
        await expect(loadPreferences()).resolves.toEqual(expect.objectContaining({
            featureFlagOverrides: null,
        }));

        await AsyncStorage.setItem(PREFERENCE_KEYS.featureFlagOverrides, '[true]');
        await expect(loadPreferences()).resolves.toEqual(expect.objectContaining({
            featureFlagOverrides: null,
        }));
    });

    it('accepts the local broadcast token without validating it', async () => {
        await AsyncStorage.multiSet([
            [PREFERENCE_KEYS.broadcastingToken, ECAMP_LOCAL_BROADCAST_TOKEN],
            [PREFERENCE_KEYS.broadcastingChurch, 'OTHER'],
        ]);

        const loaded = await loadPreferences();

        expect(loaded.broadcastingToken).toBe(ECAMP_LOCAL_BROADCAST_TOKEN);
        expect(loaded.broadcastingChurch).toBe(ECAMP_CHURCH_ID);
        expect(validate_token).not.toHaveBeenCalled();
    });

    it('keeps a remote token only when validation returns 200', async () => {
        jest.mocked(validate_token).mockResolvedValue({ status: 200 } as Awaited<ReturnType<typeof validate_token>>);
        await AsyncStorage.multiSet([
            [PREFERENCE_KEYS.broadcastingToken, 'remote-token'],
            [PREFERENCE_KEYS.broadcastingChurch, 'CH1'],
        ]);

        const kept = await loadPreferences();
        expect(validate_token).toHaveBeenCalledWith('remote-token');
        expect(kept.broadcastingToken).toBe('remote-token');
        expect(kept.broadcastingChurch).toBe('CH1');

        jest.mocked(validate_token).mockResolvedValue({ status: 401 } as Awaited<ReturnType<typeof validate_token>>);
        const cleared = await loadPreferences();
        expect(cleared.broadcastingToken).toBeNull();
        expect(cleared.broadcastingChurch).toBe('CH1');
    });

    it('clears a remote token when validation throws', async () => {
        const error = new Error('network');
        const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        jest.mocked(validate_token).mockRejectedValue(error);
        await AsyncStorage.setItem(PREFERENCE_KEYS.broadcastingToken, 'remote-token');

        const loaded = await loadPreferences();

        expect(loaded.broadcastingToken).toBeNull();
        expect(consoleError).toHaveBeenCalledWith('Error validating broadcasting token:', error);
        consoleError.mockRestore();
    });
});

describe('savePreferences', () => {
    beforeEach(async () => {
        await AsyncStorage.clear();
    });

    it('writes values, serializes the port and flags, and removes null fields', async () => {
        const preferences: PreferencesState = {
            ...INITIAL_PREFERENCES,
            featureIntroSeenVersion: '5.0.1',
            discoverPageVisited: true,
            legacyNumberGrouping: false,
            languageOverride: 'es',
            postHogOptedIn: null,
            themeOverride: 'dark',
            invertSheetMusic: true,
            broadcastingToken: 'remote-token',
            broadcastingChurch: 'CH1',
            hymnSignHost: '10.0.0.8',
            hymnSignPort: 90,
            hymnalReleaseTag: null,
            recommendedHymnBannerEnabled: false,
            developerMode: null,
            featureFlagOverrides: { 'discover-page': true, off: false },
        };
        const multiSet = jest.spyOn(AsyncStorage, 'multiSet');
        const multiRemove = jest.spyOn(AsyncStorage, 'multiRemove');

        await savePreferences(preferences);

        expect(multiSet).toHaveBeenCalledWith([
            [PREFERENCE_KEYS.featureIntroSeenVersion, '5.0.1'],
            [PREFERENCE_KEYS.discoverPageVisited, 'true'],
            [PREFERENCE_KEYS.legacyNumberGrouping, 'false'],
            [PREFERENCE_KEYS.languageOverride, 'es'],
            [PREFERENCE_KEYS.themeOverride, 'dark'],
            [PREFERENCE_KEYS.invertSheetMusic, 'true'],
            [PREFERENCE_KEYS.broadcastingToken, 'remote-token'],
            [PREFERENCE_KEYS.broadcastingChurch, 'CH1'],
            [PREFERENCE_KEYS.hymnSignHost, '10.0.0.8'],
            [PREFERENCE_KEYS.hymnSignPort, '90'],
            [PREFERENCE_KEYS.recommendedHymnBannerEnabled, 'false'],
            [PREFERENCE_KEYS.featureFlagOverrides, '{"discover-page":true,"off":false}'],
        ]);
        expect(multiRemove).toHaveBeenCalledWith([
            PREFERENCE_KEYS.postHogOptedIn,
            PREFERENCE_KEYS.hymnalReleaseTag,
            PREFERENCE_KEYS.developerMode,
        ]);
        multiSet.mockRestore();
        multiRemove.mockRestore();
    });

    it('removes feature flags when the override object is empty', async () => {
        const multiSet = jest.spyOn(AsyncStorage, 'multiSet');
        const multiRemove = jest.spyOn(AsyncStorage, 'multiRemove');

        await savePreferences({
            ...INITIAL_PREFERENCES,
            featureFlagOverrides: {},
        });

        expect(multiSet).toHaveBeenCalledWith([
            [PREFERENCE_KEYS.hymnSignPort, '81'],
            [PREFERENCE_KEYS.recommendedHymnBannerEnabled, 'true'],
        ]);
        expect(multiRemove).toHaveBeenCalledWith([
            PREFERENCE_KEYS.featureIntroSeenVersion,
            PREFERENCE_KEYS.discoverPageVisited,
            PREFERENCE_KEYS.legacyNumberGrouping,
            PREFERENCE_KEYS.languageOverride,
            PREFERENCE_KEYS.postHogOptedIn,
            PREFERENCE_KEYS.themeOverride,
            PREFERENCE_KEYS.invertSheetMusic,
            PREFERENCE_KEYS.broadcastingToken,
            PREFERENCE_KEYS.broadcastingChurch,
            PREFERENCE_KEYS.hymnSignHost,
            PREFERENCE_KEYS.hymnalReleaseTag,
            PREFERENCE_KEYS.developerMode,
            PREFERENCE_KEYS.featureFlagOverrides,
        ]);
        multiSet.mockRestore();
        multiRemove.mockRestore();
    });
});

describe('clearPreferences', () => {
    it('writes an empty string for every preference key', async () => {
        const multiSet = jest.spyOn(AsyncStorage, 'multiSet');

        await clearPreferences();

        expect(multiSet).toHaveBeenCalledWith(
            Object.values(PREFERENCE_KEYS).map((key) => [key, '']),
        );
        multiSet.mockRestore();
    });
});
