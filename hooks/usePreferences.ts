import { useCallback, useEffect, useMemo, useRef, useState, createContext } from 'react';
import {
    clearPreferences,
    FeatureFlagOverrides,
    INITIAL_PREFERENCES,
    loadPreferences,
    PreferenceKey,
    PreferencesState,
    savePreferences,
} from '@/scripts/preferences';

export function usePreferences() {
    const [preferences, setPreferences] = useState<PreferencesState>(INITIAL_PREFERENCES);
    const [isLoaded, setIsLoaded] = useState(false);
    const preferencesRef = useRef(preferences);

    const persistPreferences = useCallback((next: PreferencesState) => {
        preferencesRef.current = next;
        setPreferences(next);
        savePreferences(next).catch((error) =>
            console.error('Error saving preferences:', error),
        );
    }, []);

    useEffect(() => {
        loadPreferences()
            .then(setPreferences)
            .catch((error) => console.error('Error loading preferences:', error))
            .finally(() => setIsLoaded(true));
    }, []);

    const setPreference = useCallback(<K extends PreferenceKey>(key: K, value: PreferencesState[K]) => {
        persistPreferences({ ...preferencesRef.current, [key]: value });
    }, [persistPreferences]);

    const resetPreferences = useCallback(async () => {
        try {
            await clearPreferences();
            preferencesRef.current = INITIAL_PREFERENCES;
            setPreferences(INITIAL_PREFERENCES);
        } catch (error) {
            console.error('Error resetting preferences:', error);
        }
    }, []);

    const setFeatureIntroSeenVersion = useCallback(
        (value: string | null) => setPreference('featureIntroSeenVersion', value),
        [setPreference],
    );
    const setDiscoverPageVisited = useCallback(
        (value: boolean | null) => setPreference('discoverPageVisited', value),
        [setPreference],
    );
    const setLegacyNumberGrouping = useCallback(
        (value: boolean | null) => setPreference('legacyNumberGrouping', value),
        [setPreference],
    );
    const setLanguageOverride = useCallback(
        (value: string | null) => setPreference('languageOverride', value),
        [setPreference],
    );
    const setPostHogOptedIn = useCallback(
        (value: boolean | null) => setPreference('postHogOptedIn', value),
        [setPreference],
    );
    const setThemeOverride = useCallback(
        (value: string | null) => setPreference('themeOverride', value),
        [setPreference],
    );
    const setInvertSheetMusic = useCallback(
        (value: boolean | null) => setPreference('invertSheetMusic', value),
        [setPreference],
    );
    const setBroadcastingToken = useCallback(
        (value: string | null) => setPreference('broadcastingToken', value),
        [setPreference],
    );
    const setBroadcastingChurch = useCallback(
        (value: string | null) => setPreference('broadcastingChurch', value),
        [setPreference],
    );
    const setHymnSignHost = useCallback(
        (value: string | null) => setPreference('hymnSignHost', value),
        [setPreference],
    );
    const setHymnSignPort = useCallback(
        (value: number) => setPreference('hymnSignPort', value),
        [setPreference],
    );
    const setHymnalReleaseTag = useCallback(
        (value: string | null) => setPreference('hymnalReleaseTag', value),
        [setPreference],
    );
    const setRecommendedHymnBannerEnabled = useCallback(
        (value: boolean | null) => setPreference('recommendedHymnBannerEnabled', value),
        [setPreference],
    );
    const setDeveloperMode = useCallback(
        (value: boolean | null) => setPreference('developerMode', value),
        [setPreference],
    );
    const setFeatureFlagOverride = useCallback((flagKey: string, value: boolean | null) => {
        const nextOverrides: FeatureFlagOverrides = { ...(preferencesRef.current.featureFlagOverrides ?? {}) };
        if (value === null) {
            delete nextOverrides[flagKey];
        } else {
            nextOverrides[flagKey] = value;
        }

        persistPreferences({
            ...preferencesRef.current,
            featureFlagOverrides: Object.keys(nextOverrides).length > 0 ? nextOverrides : null,
        });
    }, [persistPreferences]);
    const clearFeatureFlagOverrides = useCallback(() => {
        setPreference('featureFlagOverrides', null);
    }, [setPreference]);

    return useMemo(() => ({
        ...preferences,
        isPreferencesLoaded: isLoaded,
        setFeatureIntroSeenVersion,
        setDiscoverPageVisited,
        setLegacyNumberGrouping,
        setLanguageOverride,
        setPostHogOptedIn,
        setThemeOverride,
        setInvertSheetMusic,
        setBroadcastingToken,
        setBroadcastingChurch,
        setHymnSignHost,
        setHymnSignPort,
        setHymnalReleaseTag,
        setRecommendedHymnBannerEnabled,
        setDeveloperMode,
        setFeatureFlagOverride,
        clearFeatureFlagOverrides,
        resetPreferences,
    }), [
        preferences,
        isLoaded,
        setFeatureIntroSeenVersion,
        setDiscoverPageVisited,
        setLegacyNumberGrouping,
        setLanguageOverride,
        setPostHogOptedIn,
        setThemeOverride,
        setInvertSheetMusic,
        setBroadcastingToken,
        setBroadcastingChurch,
        setHymnSignHost,
        setHymnSignPort,
        setHymnalReleaseTag,
        setRecommendedHymnBannerEnabled,
        setDeveloperMode,
        setFeatureFlagOverride,
        clearFeatureFlagOverrides,
        resetPreferences,
    ]);
}

export const PreferencesContext = createContext<ReturnType<typeof usePreferences> | undefined>(undefined);
