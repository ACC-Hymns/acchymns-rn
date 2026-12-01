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
    ActivityIndicator,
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
        const [isLoaded, setIsLoaded] = useState(false);
        const [pdfUri, setPdfUri] = useState<string | undefined>();
        const pdfRef = useRef<PdfViewRef>(null);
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

        useEffect(() => {
            let cancelled = false;
            const started = Date.now();
            const document = { fileUri, fileExtension, kind, mimeType, songId };
            songIdRef.current = songId;
            prepareStartedAtRef.current = started;
            setIsLoaded(false);
            setPdfUri(undefined);
            onScrollPositionRef.current({ atTop: true });
            onZoomChangeRef.current({ isZoomedOut: true });

            (async () => {
                try {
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

        const handleLoadComplete = useCallback(() => {
            const renderMs = Date.now() - renderStartedAtRef.current;
            const totalMs = Date.now() - prepareStartedAtRef.current;
            console.log(
                `[sheet-music] ${songIdRef.current} displayed in ${renderMs}ms (${totalMs}ms total, ${cacheLabelRef.current}, prepare ${prepareMsRef.current}ms)`,
            );
            setIsLoaded(true);
            onScrollPositionRef.current({ atTop: true });
            // expo-pdf does not expose zoom scale; default-fit is treated as zoomed out
            // so iOS song-swipe gestures remain available.
            onZoomChangeRef.current({ isZoomedOut: true });
            // Native reload already pins to top; call again after padding settles.
            requestAnimationFrame(() => {
                void pdfRef.current?.scrollToTop(false);
            });
        }, []);

        const handleScroll = useCallback((event: { atTop: boolean }) => {
            onScrollPositionRef.current({ atTop: event.atTop });
        }, []);

        const handleError = useCallback((event: { code: string; message: string }) => {
            console.error('Failed to load sheet music PDF', event.code, event.message);
            setIsLoaded(false);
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
                <View style={[styles.container, style, { backgroundColor: Colors[theme].songBackground }]}>
                    {!isLoaded ? (
                        <View style={styles.loading} pointerEvents="none">
                            <ActivityIndicator size="large" />
                        </View>
                    ) : null}
                    {pdfUri ? (
                        <PdfView
                            ref={pdfRef}
                            style={[
                                styles.pdf,
                                { backgroundColor: Colors[theme].songBackground },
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
                </View>
            </GestureDetector>
        );
    },
);

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    pdf: {
        flex: 1,
    },
    loading: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 1,
    },
});
