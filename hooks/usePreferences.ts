import { useCallback, useEffect, useMemo, useRef, useState, createContext } from 'react';
import {
    FeatureFlagOverrides,
    INITIAL_PREFERENCES,
    loadPreferences,
    PreferenceKey,
    preferencesAfterReset,
    PreferencesState,
    savePreferences,
} from '@/scripts/preferences';

export function usePreferences() {
    const [preferences, setPreferences] = useState<PreferencesState>(INITIAL_PREFERENCES);
    const [isLoaded, setIsLoaded] = useState(false);
    const preferencesRef = useRef(preferences);
    const saveChainRef = useRef<Promise<void>>(Promise.resolve());

    const enqueueSave = useCallback((task: () => Promise<void>) => {
        const run = saveChainRef.current.then(task, task);
        saveChainRef.current = run.then(() => undefined, () => undefined);
        return run;
    }, []);

    const persistPreferences = useCallback((next: PreferencesState) => {
        preferencesRef.current = next;
        setPreferences(next);
        enqueueSave(() => savePreferences(next)).catch((error) =>
            console.error('Error saving preferences:', error),
        );
    }, [enqueueSave]);

    useEffect(() => {
        let cancelled = false;
        loadPreferences()
            .then((loaded) => {
                if (cancelled) {
                    return;
                }
                preferencesRef.current = loaded;
                setPreferences(loaded);
            })
            .catch((error) => console.error('Error loading preferences:', error))
            .finally(() => {
                if (!cancelled) {
                    setIsLoaded(true);
                }
            });

        return () => {
            cancelled = true;
        };
    }, []);

    const setPreference = useCallback(<K extends PreferenceKey>(key: K, value: PreferencesState[K]) => {
        persistPreferences({ ...preferencesRef.current, [key]: value });
    }, [persistPreferences]);

    const resetPreferences = useCallback(async () => {
        const next = preferencesAfterReset(preferencesRef.current);
        preferencesRef.current = next;
        setPreferences(next);
        try {
            await enqueueSave(() => savePreferences(next));
        } catch (error) {
            console.error('Error resetting preferences:', error);
        }
    }, [enqueueSave]);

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
