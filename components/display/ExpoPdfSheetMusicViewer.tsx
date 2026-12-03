import React, {
    forwardRef,
    useCallback,
    useEffect,
    useImperativeHandle,
    useMemo,
    useRef,
    useState,
} from 'react';
import {
    Platform,
    StyleSheet,
    useWindowDimensions,
    View,
} from 'react-native';
import { PdfView, type PdfViewRef } from '@kishannareshpal/expo-pdf';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { Colors } from '@/constants/Colors';
import { isIOS26DesignEnabled } from '@/constants/iosDesign';
import { resolveSheetMusicPdf } from '@/scripts/sheetMusicPdf';
import { logSongLoad } from '@/scripts/songLoadLog';
import type {
    SheetMusicContentInsets,
    SheetMusicViewerHandle,
    SheetMusicViewerProps,
} from './sheet-music-viewer-types';

const ANDROID_SWIPE_MIN_DX = 64;

export const ExpoPdfSheetMusicViewer = forwardRef<SheetMusicViewerHandle, SheetMusicViewerProps>(
    function ExpoPdfSheetMusicViewer(
        {
            source,
            theme,
            inverted,
            headerHeightRatio,
            contentInsets,
            style,
            onToggleHeader,
            onScrollPosition,
            onZoomChange,
            onHorizontalSongSwipe,
        },
        ref,
    ) {
        const { height: windowHeight } = useWindowDimensions();
        const [insetsOverride, setInsetsOverride] = useState<SheetMusicContentInsets | null>(null);
        const [prevContentInsets, setPrevContentInsets] = useState(contentInsets);
        const [pdfReady, setPdfReady] = useState(false);
        const [pdfUri, setPdfUri] = useState<string | undefined>();
        const pdfRef = useRef<PdfViewRef>(null);
        const revealTokenRef = useRef(0);
        const prepareStartedAtRef = useRef(0);
        const renderStartedAtRef = useRef(0);
        const prepareMsRef = useRef(0);
        const cacheLabelRef = useRef('source');
        const songIdRef = useRef(source.songId);

        const onScrollPositionRef = useRef(onScrollPosition);
        const onZoomChangeRef = useRef(onZoomChange);
        const onToggleHeaderRef = useRef(onToggleHeader);
        const onHorizontalSongSwipeRef = useRef(onHorizontalSongSwipe);
        onScrollPositionRef.current = onScrollPosition;
        onZoomChangeRef.current = onZoomChange;
        onToggleHeaderRef.current = onToggleHeader;
        onHorizontalSongSwipeRef.current = onHorizontalSongSwipe;

        if (contentInsets !== prevContentInsets) {
            setPrevContentInsets(contentInsets);
            setInsetsOverride(null);
        }

        const insets = insetsOverride ?? contentInsets;

        const { fileUri, fileExtension, kind, mimeType, songId } = source;
        logSongLoad('viewer: render', {
            songId,
            kind,
            hasPdfUri: Boolean(pdfUri),
            pdfReady,
            headerHeightRatio,
        });

        useEffect(() => {
            let cancelled = false;
            const started = Date.now();
            const document = { fileUri, fileExtension, kind, mimeType, songId };
            songIdRef.current = songId;
            prepareStartedAtRef.current = started;
            revealTokenRef.current += 1;
            setPdfReady(false);
            setPdfUri(undefined);
            onScrollPositionRef.current({ atTop: true });
            onZoomChangeRef.current({ isZoomedOut: true });

            logSongLoad('viewer: effect start', { songId, kind, fileUri });
            (async () => {
                try {
                    logSongLoad('viewer: resolve await', { songId });
                    const result = await resolveSheetMusicPdf(document);
                    if (cancelled) {
                        return;
                    }
                    prepareMsRef.current = Date.now() - started;
                    cacheLabelRef.current = result.cache;
                    renderStartedAtRef.current = Date.now();
                    console.log(
                        `[sheet-music] ${songId} prepared in ${prepareMsRef.current}ms (${result.cache})`,
                    );
                    logSongLoad('viewer: set pdf uri', {
                        songId,
                        cache: result.cache,
                        uri: result.uri,
                    });
                    setPdfUri(result.uri);
                } catch (error) {
                    console.error('Failed to prepare sheet music PDF', error);
                }
            })();

            return () => {
                cancelled = true;
            };
        }, [fileExtension, fileUri, kind, mimeType, songId]);

        useImperativeHandle(ref, () => ({
            scrollToTop: () => {
                void pdfRef.current?.scrollToTop(true);
                onScrollPositionRef.current({ atTop: true });
            },
            setContentInsets: (next) => {
                setInsetsOverride(next);
            },
        }), []);

        const contentPadding = useMemo(() => {
            const liquidGlassTop = isIOS26DesignEnabled()
                ? Math.ceil(headerHeightRatio * windowHeight * 1.1)
                : 0;
            return {
                top: insets.top + liquidGlassTop,
                bottom: insets.bottom,
                left: 0,
                right: 0,
            };
        }, [headerHeightRatio, insets.bottom, insets.top, windowHeight]);

        // Header height is often 0 on the first frame. Revealing before it settles
        // scales the page, then shifts it down when the real inset arrives.
        const layoutSettled = !isIOS26DesignEnabled() || headerHeightRatio > 0;
        const showSheet = pdfReady && layoutSettled;
        const pageColor = Colors[theme].songBackground;

        const handleLoadComplete = useCallback(() => {
            const token = ++revealTokenRef.current;
            const renderStartedAt = renderStartedAtRef.current;
            const prepareStartedAt = prepareStartedAtRef.current;
            // Let the fitted frame commit before the sheet is shown.
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    if (revealTokenRef.current !== token) {
                        return;
                    }
                    const renderMs = Date.now() - renderStartedAt;
                    const totalMs = Date.now() - prepareStartedAt;
                    console.log(
                        `[sheet-music] ${songIdRef.current} displayed in ${renderMs}ms (${totalMs}ms total, ${cacheLabelRef.current}, prepare ${prepareMsRef.current}ms)`,
                    );
                    logSongLoad('viewer: native load complete', {
                        songId: songIdRef.current,
                        renderMs,
                        totalMs,
                    });
                    setPdfReady(true);
                    onScrollPositionRef.current({ atTop: true });
                    // expo-pdf does not expose zoom scale; default-fit is treated as zoomed out
                    // so iOS song-swipe gestures remain available.
                    onZoomChangeRef.current({ isZoomedOut: true });
                });
            });
        }, []);

        const handleScroll = useCallback((event: { atTop: boolean }) => {
            onScrollPositionRef.current({ atTop: event.atTop });
        }, []);

        const handleError = useCallback((event: { code: string; message: string }) => {
            logSongLoad('viewer: native error', { code: event.code, message: event.message });
            console.error('Failed to load sheet music PDF', event.code, event.message);
            revealTokenRef.current += 1;
            setPdfReady(false);
        }, []);

        const toggleHeader = useCallback(() => {
            onToggleHeaderRef.current();
        }, []);

        const emitHorizontalSwipe = useCallback((direction: 'left' | 'right') => {
            onHorizontalSongSwipeRef.current({ direction });
        }, []);

        const tapGesture = useMemo(() => {
            return Gesture.Tap()
                .maxDuration(300)
                .maxDistance(10)
                .onEnd(() => {
                    'worklet';
                    scheduleOnRN(toggleHeader);
                });
        }, [toggleHeader]);

        const androidSwipeGesture = useMemo(() => {
            if (Platform.OS !== 'android') {
                return undefined;
            }

            return Gesture.Pan()
                .activeOffsetX([-24, 24])
                .failOffsetY([-28, 28])
                .onEnd((event) => {
                    'worklet';
                    const { translationX, translationY } = event;
                    if (Math.abs(translationX) < ANDROID_SWIPE_MIN_DX) return;
                    if (Math.abs(translationX) < Math.abs(translationY) * 1.2) return;
                    scheduleOnRN(
                        emitHorizontalSwipe,
                        translationX > 0 ? 'right' : 'left',
                    );
                });
        }, [emitHorizontalSwipe]);

        const composedGesture = useMemo(() => {
            if (androidSwipeGesture) {
                return Gesture.Simultaneous(tapGesture, androidSwipeGesture);
            }
            return tapGesture;
        }, [androidSwipeGesture, tapGesture]);

        return (
            <GestureDetector gesture={composedGesture}>
                <View style={[styles.container, style, { backgroundColor: pageColor }]}>
                    {pdfUri ? (
                        <PdfView
                            ref={pdfRef}
                            pointerEvents={showSheet ? 'auto' : 'none'}
                            style={[
                                styles.pdf,
                                {
                                    backgroundColor: pageColor,
                                },
                                showSheet ? null : styles.pdfPending,
                            ]}
                            uri={pdfUri}
                            fitMode="width"
                            autoScale
                            doubleTapToZoom
                            pageColorInverted={inverted}
                            contentPadding={contentPadding}
                            onLoadComplete={handleLoadComplete}
                            onScroll={handleScroll}
                            onError={handleError}
                        />
                    ) : null}
                    {showSheet ? null : (
                        <View
                            pointerEvents="none"
                            style={[styles.placeholder, { backgroundColor: pageColor }]}
                        />
                    )}
                </View>
            </GestureDetector>
        );
    },
);

const styles = StyleSheet.create({
    container: {
        flex: 1,
        overflow: 'hidden',
    },
    pdf: {
        flex: 1,
    },
    // Keep the native page mounted so it can finish fitting, but don't use
    // opacity. A native opacity of 0 during the iPad push transition sticks on
    // TouchableOpacity after the song screen has been shown.
    pdfPending: {
        transform: [{ translateX: 8000 }],
    },
    placeholder: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        zIndex: 1,
    },
});
