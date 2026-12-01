import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import 'react-native-reanimated';
import { KeyboardProvider } from 'react-native-keyboard-controller'
import process from 'process';
import { useColorScheme } from '@/hooks/useColorScheme';
import { loadHymnals, removeHymnal, setHymnalDownloadProgressUpdater } from '@/scripts/hymnals';
import { buildHymnalUpdatesQueryKey, optimisticallyMarkHymnalUpToDate } from '@/hooks/useHymnalUpdates';
import { invalidateSongCatalog, removeSongCatalog } from '@/hooks/useSongSearchIndex';
import { fetchHymnalReleaseData } from '@/scripts/hymnalUpdates';
import { DownloadProgressContext, HymnalContext, HymnalContextType } from '@/constants/context';
import { BookSummary } from '@/constants/types';
import { QueryClientProvider, QueryClient } from '@tanstack/react-query';
import {
    installedHymnalsQueryKey,
    useInstalledHymnals,
    useStableUserId,
} from '@/hooks/useInstalledHymnals';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { PostHogProvider } from 'posthog-react-native'
import { PostHogIdentity } from '@/components/PostHogIdentity';
import 'react-native-url-polyfill/auto';
import 'react-native-get-random-values';
import { Buffer } from 'buffer';
import { decode, encode } from 'base-64';
import { BottomSheetModalProvider } from '@expo/ui/community/bottom-sheet';
import TrackPlayer, { BackgroundEvent, Event } from '@rntp/player';
import { configureTrackPlayerCommands, registerTrackPlayerMediaSessionRefresh } from '@/constants/trackPlayer';
import { usePreferences, PreferencesContext } from '@/hooks/usePreferences';


global.Buffer = Buffer;
global.process = process;
global.btoa = encode;
global.atob = decode;

export const unstable_settings = {
    anchor: '(main)',
};

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

// Set the animation options. This is optional.
SplashScreen.setOptions({
    duration: 1000,
    fade: true,
});

// Create QueryClient singleton to avoid recreating on every render
// Configure with iOS-friendly settings
const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            retry: 3,
            retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
            refetchOnWindowFocus: false,
            refetchOnMount: true,
            refetchOnReconnect: true,
            staleTime: 5 * 60 * 1000, // 5 minutes
            gcTime: 10 * 60 * 1000, // 10 minutes (formerly cacheTime)
        },
    },
});

export default function RootLayout() {
    return (
        <QueryClientProvider client={queryClient}>
            <RootLayoutContent />
        </QueryClientProvider>
    );
}

function RootLayoutContent() {
    const systemColorScheme = useColorScheme();
    const [loaded] = useFonts({
        LatoRegular: require('@/assets/fonts/latoregular.ttf'),
        LatoBold: require('@/assets/fonts/latobold.ttf'),
        LatoItalic: require('@/assets/fonts/latoitalic.ttf'),
        LatoLight: require('@/assets/fonts/latolight.ttf'),
        LatoLightItalic: require('@/assets/fonts/latolightitalic.ttf'),
        LatoBlack: require('@/assets/fonts/latoblack.ttf'),
        LatoBlackItalic: require('@/assets/fonts/latoblackitalic.ttf'),
    });

    useEffect(() => {
        const setup = async () => {
            try {
                TrackPlayer.registerBackgroundEventHandler(() => async (event: BackgroundEvent) => {
                    switch (event.type) {
                        case Event.RemotePlay: await TrackPlayer.play(); break;
                        case Event.RemotePause: await TrackPlayer.pause(); break;
                        case Event.RemoteSeek: await TrackPlayer.seekTo(event.position); break;
                        case Event.RemoteSkipBackward: await TrackPlayer.seekBy(-10); break;
                        case Event.RemoteSkipForward: await TrackPlayer.seekBy(10); break;
                    }
                });

                TrackPlayer.destroy();
                TrackPlayer.setupPlayer({
                    contentType: 'music',
                    handleAudioBecomingNoisy: true,
                });
                configureTrackPlayerCommands();
            } catch (error) {
                console.error('TrackPlayer setup failed:', error);
            }
        };
        setup();
    }, []);

    useEffect(() => registerTrackPlayerMediaSessionRefresh(), []);

    const installedHymnalsQuery = useInstalledHymnals();
    const stableUserIdQuery = useStableUserId();
    const BOOK_DATA = useMemo(
        () => installedHymnalsQuery.data ?? {},
        [installedHymnalsQuery.data],
    );
    const stableUserId = stableUserIdQuery.data ?? null;
    const hymnalsReady = installedHymnalsQuery.isSuccess || installedHymnalsQuery.isError;

    const SET_BOOK_DATA = useCallback((bookData: Record<string, BookSummary>) => {
        queryClient.setQueryData(installedHymnalsQueryKey, bookData);
    }, []);
    const [downloadProgressValues, setDownloadProgressValues] = useState<Record<string, number>>({});
    const [dismissedHymnalPackages, setDismissedHymnalPackages] = useState<Record<string, true>>({});
    const homeLayoutDoneRef = useRef(false);
    const featureFlagsReadyRef = useRef(false);

    useEffect(() => {
        setHymnalDownloadProgressUpdater((book, progress) => {
            setDownloadProgressValues((prev) => {
                if (progress === 0) {
                    const { [book]: _, ...rest } = prev;
                    return rest;
                }
                return { ...prev, [book]: progress };
            });
        });

        return () => setHymnalDownloadProgressUpdater(null);
    }, []);

    const preferences = usePreferences();
    const {
        featureIntroSeenVersion,
        setFeatureIntroSeenVersion,
        discoverPageVisited,
        setDiscoverPageVisited,
        legacyNumberGrouping,
        setLegacyNumberGrouping,
        languageOverride,
        setLanguageOverride,
        postHogOptedIn,
        setPostHogOptedIn,
        themeOverride,
        setThemeOverride,
        invertSheetMusic,
        setInvertSheetMusic,
        broadcastingToken,
        setBroadcastingToken,
        broadcastingChurch,
        setBroadcastingChurch,
        hymnSignHost,
        setHymnSignHost,
        hymnSignPort,
        setHymnSignPort,
        hymnalReleaseTag,
        setHymnalReleaseTag,
        recommendedHymnBannerEnabled,
        setRecommendedHymnBannerEnabled,
        developerMode,
        setDeveloperMode,
        featureFlagOverrides,
        setFeatureFlagOverride,
        clearFeatureFlagOverrides,
        resetPreferences,
        isPreferencesLoaded,
    } = preferences;

    const effectiveTheme: 'light' | 'dark' =
        themeOverride === 'light' || themeOverride === 'dark'
            ? themeOverride
            : (systemColorScheme ?? 'light');

    const appIsReady =
        loaded
        && hymnalsReady
        && isPreferencesLoaded
        && stableUserIdQuery.isSuccess;

    const dismissHymnalPackage = useCallback((book: string) => {
        setDismissedHymnalPackages((prev) => ({ ...prev, [book]: true }));
    }, []);

    const clearDismissedHymnalPackage = useCallback((book: string) => {
        setDismissedHymnalPackages((prev) => {
            const { [book]: _, ...rest } = prev;
            return rest;
        });
    }, []);

    const clearAllDismissedHymnalPackages = useCallback(() => {
        setDismissedHymnalPackages({});
    }, []);

    const [rememberedReleaseTag, setRememberedReleaseTag] = useState<string | null | undefined>(undefined);
    if (rememberedReleaseTag === undefined) {
        setRememberedReleaseTag(hymnalReleaseTag);
    } else if (rememberedReleaseTag !== hymnalReleaseTag) {
        setDismissedHymnalPackages({});
        setRememberedReleaseTag(hymnalReleaseTag);
    }

    const completeHymnalPackage = useCallback(async (book: string, digest: string) => {
        dismissHymnalPackage(book);
        optimisticallyMarkHymnalUpToDate(
            queryClient,
            buildHymnalUpdatesQueryKey(hymnalReleaseTag),
            book,
            digest,
        );
        const loadedData = await loadHymnals();
        queryClient.setQueryData(installedHymnalsQueryKey, loadedData);
        await invalidateSongCatalog(queryClient, book);
    }, [dismissHymnalPackage, hymnalReleaseTag]);

    const deleteHymnal = useCallback(async (book: string) => {
        try {
            await removeHymnal(book);

            setDownloadProgressValues((prev) => {
                const { [book]: _, ...rest } = prev;
                return rest;
            });
            clearDismissedHymnalPackage(book);

            const updatedBooks = await loadHymnals();
            queryClient.setQueryData(installedHymnalsQueryKey, updatedBooks);
            removeSongCatalog(queryClient, book);
        } catch (error) {
            console.error("Failed to delete hymnal:", error);
        }
    }, [clearDismissedHymnalPackage]);

    const tryHideSplash = useCallback(() => {
        if (
            appIsReady
            && homeLayoutDoneRef.current
            && featureFlagsReadyRef.current
        ) {
            SplashScreen.hideAsync();
        }
    }, [appIsReady]);

    const onLayoutRootView = useCallback(() => {
        homeLayoutDoneRef.current = true;
        tryHideSplash();
    }, [tryHideSplash]);

    const onFeatureFlagsReady = useCallback(() => {
        featureFlagsReadyRef.current = true;
        tryHideSplash();
    }, [tryHideSplash]);

    const context: HymnalContextType = useMemo(() => {
        return {
            BOOK_DATA,
            SET_BOOK_DATA,
            onLayoutHomeView: onLayoutRootView,
            setDownloadProgressValues,
            dismissedHymnalPackages,
            dismissHymnalPackage,
            clearDismissedHymnalPackage,
            clearAllDismissedHymnalPackages,
            completeHymnalPackage,
            featureIntroSeenVersion,
            setFeatureIntroSeenVersion,
            discoverPageVisited,
            setDiscoverPageVisited,
            legacyNumberGrouping,
            setLegacyNumberGrouping,
            languageOverride,
            setLanguageOverride,
            postHogOptedIn,
            setPostHogOptedIn,
            themeOverride,
            setThemeOverride,
            invertSheetMusic,
            setInvertSheetMusic,
            broadcastingToken,
            setBroadcastingToken,
            broadcastingChurch,
            setBroadcastingChurch,
            hymnSignHost,
            setHymnSignHost,
            hymnSignPort,
            setHymnSignPort,
            hymnalReleaseTag,
            setHymnalReleaseTag,
            recommendedHymnBannerEnabled,
            setRecommendedHymnBannerEnabled,
            developerMode,
            setDeveloperMode,
            featureFlagOverrides,
            setFeatureFlagOverride,
            clearFeatureFlagOverrides,
            resetPreferences,
            deleteHymnal
        };
    }, [
        BOOK_DATA,
        SET_BOOK_DATA,
        onLayoutRootView,
        setDownloadProgressValues,
        dismissedHymnalPackages,
        dismissHymnalPackage,
        clearDismissedHymnalPackage,
        clearAllDismissedHymnalPackages,
        completeHymnalPackage,
        featureIntroSeenVersion,
        setFeatureIntroSeenVersion,
        discoverPageVisited,
        setDiscoverPageVisited,
        legacyNumberGrouping,
        setLegacyNumberGrouping,
        languageOverride,
        setLanguageOverride,
        postHogOptedIn,
        setPostHogOptedIn,
        themeOverride,
        setThemeOverride,
        invertSheetMusic,
        setInvertSheetMusic,
        broadcastingToken,
        setBroadcastingToken,
        broadcastingChurch,
        setBroadcastingChurch,
        hymnSignHost,
        setHymnSignHost,
        hymnSignPort,
        setHymnSignPort,
        hymnalReleaseTag,
        setHymnalReleaseTag,
        recommendedHymnBannerEnabled,
        setRecommendedHymnBannerEnabled,
        developerMode,
        setDeveloperMode,
        featureFlagOverrides,
        setFeatureFlagOverride,
        clearFeatureFlagOverrides,
        resetPreferences,
        deleteHymnal,
    ]);

    useEffect(() => {
        if (!appIsReady) {
            return;
        }

        const installedBookIds = Object.values(BOOK_DATA).map((book) => book.name.short);
        queryClient.prefetchQuery({
            queryKey: buildHymnalUpdatesQueryKey(hymnalReleaseTag),
            queryFn: async () => {
                const result = await fetchHymnalReleaseData(installedBookIds, hymnalReleaseTag);
                const { outdatedHymnals: _, ...cache } = result;
                return cache;
            },
        }).catch(() => undefined);
    }, [appIsReady, hymnalReleaseTag, BOOK_DATA]);

    if (!appIsReady || !stableUserId) {
        return null;
    }

    const POSTHOG_API_KEY = process.env.EXPO_PUBLIC_POSTHOG_KEY;
    if (!POSTHOG_API_KEY) {
        console.error('POSTHOG_API_KEY is not set');
    }
    return (
        <PostHogProvider apiKey={POSTHOG_API_KEY} options={{
            host: "https://us.i.posthog.com",
            bootstrap: {
                distinctId: stableUserId,
            },
        }} autocapture={{ captureScreens: false }}>
            <PostHogIdentity stableUserId={stableUserId} onFeatureFlagsReady={onFeatureFlagsReady} />
            <GestureHandlerRootView style={{ flex: 1 }}>
                <PreferencesContext.Provider value={preferences}>
                <HymnalContext.Provider value={context}>
                    <DownloadProgressContext.Provider value={downloadProgressValues}>
                        <KeyboardProvider>
                            <BottomSheetModalProvider>
                                <Stack
                                    screenOptions={{
                                        headerShown: false,
                                        contentStyle: {
                                            backgroundColor: effectiveTheme === 'dark'
                                                ? DarkTheme.colors.background
                                                : DefaultTheme.colors.background,
                                        },
                                    }}
                                >
                                    <Stack.Screen name="(main)" options={{ headerShown: false }} />
                                </Stack>
                            </BottomSheetModalProvider>
                        </KeyboardProvider>
                    </DownloadProgressContext.Provider>
                </HymnalContext.Provider>
                </PreferencesContext.Provider>
            </GestureHandlerRootView>
        </PostHogProvider>
    );
}
