import React, { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Platform,
    StyleSheet,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Alert from '@blazejkustra/react-native-alert';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { router, Stack, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import * as ScreenOrientation from 'expo-screen-orientation';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useQuery } from '@tanstack/react-query';
import { usePostHog } from 'posthog-react-native';

import { DisplayMoreMenu } from '@/components/DisplayMoreMenu';
import { DisplayBackToTopButton, BACK_TO_TOP_BUTTON_MARGIN_BOTTOM } from '@/components/display/DisplayBackToTopButton';
import { DisplayHeaderToolbar } from '@/components/display/DisplayHeaderToolbar';
import {
    DisplayMusicSheet,
    type DisplayMusicSheetHandle,
} from '@/components/display/DisplayMusicSheet';
import {
    SheetMusicViewer,
    type SheetMusicViewerHandle,
} from '@/components/display/SheetMusicViewer';
import { SheetMusicSwipeFrame } from '@/components/display/SheetMusicSwipeFrame';
import { showReportIssuePrompt } from '@/components/ReportIssuePrompt';
import { Colors } from '@/constants/Colors';
import { HymnalContext } from '@/constants/context';
import {
    getEcampBannerBackToTopBottom,
    getEcampBannerBottomInset,
} from '@/constants/ecampBanner';
import { isIOS26DesignEnabled } from '@/constants/iosDesign';
import { createPianoMediaItem, loadPianoTrack, logPlayback, pianoMediaUrl } from '@/constants/trackPlayer';
import { useBookData } from '@/hooks/useBookData';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useDisplaySongNavigation } from '@/hooks/useDisplaySongNavigation';
import { useEcampDisplayState } from '@/hooks/useEcampDisplayState';
import { useI18n } from '@/hooks/useI18n';
import { useSongDocument } from '@/hooks/useSongDocument';
import { useSongListData } from '@/hooks/useSongListData';
import { useReportAPI } from '@/scripts/report';
import { logSongLoad, nextSongLoadRender } from '@/scripts/songLoadLog';

export default function DisplayScreen() {
    const renderNumber = nextSongLoadRender();
    const params = useLocalSearchParams<{ id: string; number: string; openSheet?: string; openPiano?: string }>();
    logSongLoad('screen: render start', {
        n: renderNumber,
        bookId: params.id,
        songId: params.number ?? '',
    });
    const theme = (useColorScheme() ?? 'light') as 'light' | 'dark';
    const headerHeight = useHeaderHeight();
    const { height: windowHeight, width: windowWidth } = useWindowDimensions();
    logSongLoad('screen: layout', {
        n: renderNumber,
        headerHeight,
        windowWidth,
        windowHeight,
        isPad: Platform.OS === 'ios' && Platform.isPad,
    });
    const headerHeightRatio = headerHeight / windowHeight;
    const isIos26OrNewer = isIOS26DesignEnabled();
    const visibleHeaderBarHeight = Platform.OS === 'android' ? 60 : 48;

    const context = useContext(HymnalContext);
    const book = useBookData(params.id, context);
    logSongLoad('screen: book', {
        n: renderNumber,
        found: Boolean(book),
        fileExtension: book?.fileExtension ?? null,
    });
    const { loading: songsLoading, songs } = useSongListData(book);
    logSongLoad('screen: songs', {
        n: renderNumber,
        songsLoading,
        songCount: songs ? Object.keys(songs).length : 0,
    });
    const invertedPreference = context?.invertSheetMusic ?? false;

    const {
        source,
        songNotes,
        shouldInvert,
    } = useSongDocument({
        book,
        songs,
        songId: params.number,
        invertSheetMusic: invertedPreference,
        theme,
    });
    logSongLoad('screen: document', {
        n: renderNumber,
        hasSource: Boolean(source),
        sourceKind: source?.kind ?? null,
        noteCount: songNotes.length,
    });

    const {
        previousSongNumber,
        nextSongNumber,
        goToPrevious,
        goToNext,
    } = useDisplaySongNavigation({
        bookId: params.id,
        songNumber: params.number,
        songs,
    });

    const navigation = useNavigation();
    const [isDisplayScreenFocused, setIsDisplayScreenFocused] = useState(true);
    const [isHeaderVisible, setIsHeaderVisible] = useState(true);
    const [isZoomedOut, setIsZoomedOut] = useState(true);
    const [showBackToTop, setShowBackToTop] = useState(false);
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [isSubmittingReport, setIsSubmittingReport] = useState(false);

    const musicSheetRef = useRef<DisplayMusicSheetHandle>(null);
    const viewerRef = useRef<SheetMusicViewerHandle>(null);
    const lastHandledOpenSheetTokenRef = useRef<string | null>(null);

    const i18n = useI18n();
    const insets = useSafeAreaInsets();
    const posthog = usePostHog();
    const reportAPI = useReportAPI();
    const { display: ecampDisplay, hidden: ecampBannerHidden } = useEcampDisplayState();
    logSongLoad('screen: hooks ready', {
        n: renderNumber,
        ecampVisible: Boolean(ecampDisplay) && !ecampBannerHidden,
    });
    const ecampBannerVisible = Boolean(ecampDisplay) && !ecampBannerHidden;
    const isHorizontal = windowWidth > windowHeight;
    const isLandscapeLayout = isHorizontal;

    const songIdentity = `${params.id}:${params.number ?? ''}`;
    const [trackedSongIdentity, setTrackedSongIdentity] = useState(songIdentity);
    if (trackedSongIdentity !== songIdentity) {
        setTrackedSongIdentity(songIdentity);
        setIsZoomedOut(true);
        setShowBackToTop(false);
    }

    const hasStartingNotes = songNotes.length > 0;
    const pianoMp3Query = useQuery({
        queryKey: ['display-piano-mp3', params.id, params.number],
        queryFn: async () => {
            const url = pianoMediaUrl(params.id, params.number ?? '');
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 2000);
            logSongLoad('piano: head start', { bookId: params.id, songId: params.number ?? '', url });
            try {
                const response = await fetch(url, { method: 'HEAD', signal: controller.signal });
                logSongLoad('piano: head done', {
                    bookId: params.id,
                    songId: params.number ?? '',
                    ok: response.ok,
                    status: response.status,
                });
                return response.ok;
            } finally {
                clearTimeout(timeoutId);
            }
        },
        enabled: Boolean(params.id && params.number),
        retry: false,
    });
    const hasPiano = pianoMp3Query.data === true;
    const showMusicButton = hasStartingNotes || hasPiano;
    const ecampBannerBottomInset = getEcampBannerBottomInset(insets, {
        isTabRoute: false,
        mediaAccessoryVisible: false,
    });
    const backToTopBottom = ecampBannerVisible && !isLandscapeLayout
        ? getEcampBannerBackToTopBottom(ecampBannerBottomInset, BACK_TO_TOP_BUTTON_MARGIN_BOTTOM)
        : BACK_TO_TOP_BUTTON_MARGIN_BOTTOM + (Platform.OS === 'android' ? insets.bottom : 0);

    const styles = useMemo(() => makeStyles(theme), [theme]);
    const contentInsets = useMemo(() => ({
        top: !isIos26OrNewer ? visibleHeaderBarHeight : 0,
        bottom: 40,
    }), [isIos26OrNewer, visibleHeaderBarHeight]);

    const isDisplayFullyLoaded = isDisplayScreenFocused
        && !songsLoading
        && !!book
        && !!songs
        && !!source;

    useLayoutEffect(() => {
        logSongLoad('screen: layout effect');
        const onFocus = () => setIsDisplayScreenFocused(true);
        const onBlur = () => setIsDisplayScreenFocused(false);
        const subFocus = navigation.addListener('focus', onFocus);
        const subBlur = navigation.addListener('blur', onBlur);
        return () => {
            subFocus();
            subBlur();
        };
    }, [navigation]);

    const submitReportIssue = useCallback(async (description: string) => {
        if (isSubmittingReport) return;
        setIsSubmittingReport(true);
        try {
            const result = await reportAPI.report(
                { book: params.id, number: params.number ?? '' },
                description,
            );
            Alert.alert(result ? i18n.t('reportIssueSuccess') : i18n.t('reportIssueFailure'));
        } finally {
            setIsSubmittingReport(false);
        }
    }, [i18n, isSubmittingReport, params.id, params.number, reportAPI]);

    const openReportIssuePrompt = useCallback(() => {
        showReportIssuePrompt(i18n, submitReportIssue);
    }, [i18n, submitReportIssue]);

    const handleMusicPress = useCallback(() => {
        musicSheetRef.current?.toggle();
    }, []);

    const handleBack = useCallback(() => {
        router.back();
    }, []);

    const broadcastSong = useCallback(() => {
        router.navigate({
            pathname: '/display/[id]/[number]/broadcast',
            params: { id: params.id, number: params.number || '' },
        });
    }, [params.id, params.number]);

    const headerOptions = useMemo(() => {
        const keepsStaticHeaderSlot = !isIos26OrNewer;
        const shouldShowHeaderChrome = isHeaderVisible;
        const options = {
            title: '',
            // Re-assert this whenever header options are applied. A later setOptions
            // must not let a song change fall back to the stack push.
            animation: 'none' as const,
            headerShown: keepsStaticHeaderSlot ? true : isHeaderVisible,
            headerTransparent: keepsStaticHeaderSlot || isIos26OrNewer,
            headerShadowVisible: false,
            headerStyle: keepsStaticHeaderSlot || isIos26OrNewer
                ? { backgroundColor: 'transparent' }
                : { backgroundColor: Colors[theme].background },
        } as const;

        if (isIos26OrNewer) {
            return options;
        }

        return {
            ...options,
            headerLeft: () => shouldShowHeaderChrome ? (
                <TouchableOpacity
                    hitSlop={10}
                    onPress={handleBack}
                    accessibilityRole="button"
                    accessibilityLabel={i18n.t('back')}
                    testID="song-back-button"
                >
                    <Ionicons
                        name="chevron-back"
                        size={24}
                        color={Colors[theme].icon}
                    />
                </TouchableOpacity>
            ) : null,
            headerRight: () => shouldShowHeaderChrome ? (
                <View style={styles.legacyHeaderRight}>
                    {showMusicButton ? (
                        <TouchableOpacity
                            onPress={handleMusicPress}
                            hitSlop={{ top: 14, bottom: 14, left: 18, right: 18 }}
                            accessibilityRole="button"
                            accessibilityLabel={i18n.t('sheetMusic')}
                            testID="song-music-button"
                        >
                            <Ionicons name="musical-notes" size={24} color={Colors[theme].icon} />
                        </TouchableOpacity>
                    ) : null}
                    {context?.broadcastingToken ? (
                        <TouchableOpacity
                            onPress={broadcastSong}
                            hitSlop={{ top: 14, bottom: 14, left: 18, right: 18 }}
                            accessibilityRole="button"
                            accessibilityLabel={i18n.t('broadcast')}
                            testID="song-broadcast-button"
                        >
                            <Ionicons name="radio-outline" size={24} color={Colors[theme].icon} />
                        </TouchableOpacity>
                    ) : null}
                    <DisplayMoreMenu
                        bookId={params.id}
                        songId={params.number}
                        onReportIssuePress={openReportIssuePrompt}
                    />
                </View>
            ) : null,
        };
    }, [
        broadcastSong,
        context?.broadcastingToken,
        handleBack,
        handleMusicPress,
        isHeaderVisible,
        isIos26OrNewer,
        openReportIssuePrompt,
        params.id,
        params.number,
        showMusicButton,
        i18n,
        styles.legacyHeaderRight,
        theme,
    ]);

    useEffect(() => {
        const openSheetToken = typeof params.openSheet === 'string' ? params.openSheet : undefined;
        if (!openSheetToken || !isDisplayFullyLoaded) return;
        const shouldOpenPiano = params.openPiano === '1';
        if (shouldOpenPiano && !hasPiano) return;
        if (lastHandledOpenSheetTokenRef.current === openSheetToken) return;

        let cancelled = false;
        const openSheetWhenReady = async () => {
            await new Promise<void>((resolve) => {
                requestIdleCallback(() => resolve());
            });
            if (cancelled) return;

            lastHandledOpenSheetTokenRef.current = openSheetToken;
            setSelectedIndex(shouldOpenPiano && hasPiano ? 1 : 0);

            for (let i = 0; i < 8; i++) {
                if (cancelled) return;
                if (musicSheetRef.current) {
                    musicSheetRef.current.present();
                    break;
                }
                await new Promise((resolve) => setTimeout(resolve, 80));
            }
        };

        void openSheetWhenReady();
        return () => {
            cancelled = true;
        };
    }, [hasPiano, isDisplayFullyLoaded, params.openPiano, params.openSheet]);

    useFocusEffect(
        useCallback(() => {
            if (songsLoading) return;

            void ScreenOrientation.unlockAsync();

            if (!context || !songs || !book || !params.number) {
                return;
            }

            posthog.capture('hymn_viewed', {
                hymnal_id: params.id,
                hymnal_name: context.BOOK_DATA[params.id]?.name?.medium,
                song_id: params.number,
                song_name: songs[params.number]?.title,
            });
        }, [book, context, params.id, params.number, posthog, songs, songsLoading]),
    );

    useFocusEffect(
        useCallback(() => {
            if (songsLoading || !hasPiano || !songs || !book || !params.number) {
                logPlayback('load: skipped', {
                    bookId: params.id,
                    songNumber: params.number ?? null,
                    songsLoading,
                    hasPiano,
                    hasSongs: Boolean(songs),
                    hasBook: Boolean(book),
                });
                return;
            }
            const song = songs[params.number];
            if (!song) {
                logPlayback('load: skipped, song missing', {
                    bookId: params.id,
                    songNumber: params.number,
                });
                return;
            }

            let cancelled = false;
            const track = createPianoMediaItem(
                params.id,
                params.number,
                song.title,
                book.name.medium,
            );
            void loadPianoTrack(track, () => !cancelled);
            return () => {
                cancelled = true;
            };
        }, [book, hasPiano, params.id, params.number, songs, songsLoading]),
    );

    useEffect(() => {
        const unsubscribe = navigation.addListener('removed', (event) => {
            if (event.data.action.type === 'GO_BACK') {
                void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
            }

            const nextRoute = event.data.action.payload as {
                name?: string;
            } | null | undefined;

            if (!nextRoute) return;

            if (!nextRoute.name?.startsWith('index')) {
                void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
            } else {
                void ScreenOrientation.unlockAsync();
            }
        });

        return () => {
            queueMicrotask(unsubscribe);
        };
    }, [navigation]);

    const shouldShowFauxHeader = !isIos26OrNewer;
    const fauxHeaderOpacity = useSharedValue(
        shouldShowFauxHeader && isHeaderVisible ? 1 : 0,
    );

    useEffect(() => {
        fauxHeaderOpacity.set(withTiming(
            shouldShowFauxHeader && isHeaderVisible ? 1 : 0,
            { duration: 140, easing: Easing.linear },
        ));
    }, [fauxHeaderOpacity, isHeaderVisible, shouldShowFauxHeader]);

    const fauxHeaderAnimatedStyle = useAnimatedStyle(() => ({
        opacity: fauxHeaderOpacity.value,
    }));

    const fauxHeaderBackgroundStyle = useMemo(() => {
        if (!shouldShowFauxHeader) return undefined;
        return {
            position: 'absolute' as const,
            top: 0,
            left: 0,
            right: 0,
            height: headerHeight,
            backgroundColor: Colors[theme].background,
            zIndex: 10,
        };
    }, [headerHeight, shouldShowFauxHeader, theme]);

    const handleScrollToTop = useCallback(() => {
        viewerRef.current?.scrollToTop();
    }, []);

    logSongLoad('screen: render return', {
        n: renderNumber,
        branch: source ? 'viewer' : 'spinner',
        hasPiano,
    });

    return (
        <View style={styles.container} testID={`song-screen-${params.id}-${params.number}`}>
            <Stack.Screen options={headerOptions} />
            {isIos26OrNewer ? (
                <DisplayHeaderToolbar
                    isHeaderVisible={isHeaderVisible}
                    theme={theme}
                    showMusicButton={showMusicButton}
                    hasBroadcasting={!!context?.broadcastingToken}
                    bookId={params.id}
                    songId={params.number ?? ''}
                    onBack={handleBack}
                    onMusicPress={handleMusicPress}
                    onBroadcast={broadcastSong}
                    onReportIssuePress={openReportIssuePrompt}
                />
            ) : null}
            {fauxHeaderBackgroundStyle ? (
                <Animated.View
                    pointerEvents="none"
                    style={[fauxHeaderBackgroundStyle, fauxHeaderAnimatedStyle]}
                />
            ) : null}
            {source ? (
                <SheetMusicSwipeFrame
                    theme={theme}
                    isZoomedOut={isZoomedOut}
                    previousSongNumber={previousSongNumber}
                    nextSongNumber={nextSongNumber}
                    onSwipeToPrevious={goToPrevious}
                    onSwipeToNext={goToNext}
                >
                    <SheetMusicViewer
                        ref={viewerRef}
                        source={source}
                        theme={theme}
                        inverted={shouldInvert}
                        headerHeightRatio={headerHeightRatio}
                        contentInsets={contentInsets}
                        style={styles.container}
                        nestedScrollEnabled={Platform.OS === 'android'}
                        onToggleHeader={() => setIsHeaderVisible((visible) => !visible)}
                        onScrollPosition={({ atTop }) => setShowBackToTop(!atTop)}
                        onZoomChange={({ isZoomedOut: zoomedOut }) => {
                            setIsZoomedOut(zoomedOut);
                        }}
                    />
                </SheetMusicSwipeFrame>
            ) : (
                <View style={styles.loading} testID="song-loading">
                    <ActivityIndicator size="large" />
                </View>
            )}
            <DisplayMusicSheet
                ref={musicSheetRef}
                theme={theme}
                songNotes={songNotes}
                hasPiano={hasPiano}
                isHorizontal={isHorizontal}
                selectedIndex={selectedIndex}
                onSelectedIndexChange={setSelectedIndex}
            />
            <DisplayBackToTopButton
                visible={!!source && showBackToTop}
                theme={theme}
                bottom={backToTopBottom}
                isIOS={Platform.OS === 'ios'}
                onPress={handleScrollToTop}
            />
        </View>
    );
}

function makeStyles(theme: 'light' | 'dark') {
    return StyleSheet.create({
        container: {
            flex: 1,
            backgroundColor: Colors[theme].songBackground,
        },
        loading: {
            flex: 1,
            justifyContent: 'center',
            alignItems: 'center',
        },
        legacyHeaderRight: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: 24,
            marginHorizontal: 8,
        },
    });
}
