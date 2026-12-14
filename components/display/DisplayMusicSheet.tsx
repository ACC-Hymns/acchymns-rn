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
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import {
    BottomSheetModal,
    BottomSheetModalProvider,
    BottomSheetView,
} from '@expo/ui/community/bottom-sheet';
import { SegmentedControl } from '@expo/ui/community/segmented-control';
import Slider from '@react-native-community/slider';
import { Asset } from 'expo-asset';
import * as Haptics from 'expo-haptics';
import { AudioPlayer, createAudioPlayer } from 'expo-audio';
import Ionicons from '@react-native-vector-icons/ionicons';
import { isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import NoteButton from '@/components/NoteButton';
import StyledText from '@/components/StyledText';
import { getNoteMp3, Note, notePngs } from '@/constants/assets';
import { ensurePlaybackAudio, logPlayback, seekPianoPlayback, togglePianoPlayback, usePianoPlayback } from '@/constants/trackPlayer';
import { Colors } from '@/constants/Colors';
import { isIOS26DesignEnabled } from '@/constants/iosDesign';
import { useI18n } from '@/hooks/useI18n';
import { logSongLoad } from '@/scripts/songLoadLog';

const MUSIC_SHEET_BASE_HEIGHT = 280;
const NOTE_PLAYER_OPTIONS = { keepAudioSessionActive: true } as const;
const NOTE_PLAY_DELAY_MS = 200;

function waitUntilNoteLoaded(player: AudioPlayer): Promise<boolean> {
    if (player.isLoaded) {
        return Promise.resolve(true);
    }
    return new Promise((resolve) => {
        const timeout = setTimeout(() => {
            subscription.remove();
            resolve(player.isLoaded);
        }, 2000);
        const subscription = player.addListener('playbackStatusUpdate', (status) => {
            if (!status.isLoaded) {
                return;
            }
            clearTimeout(timeout);
            subscription.remove();
            resolve(true);
        });
    });
}

async function localNoteUri(assetId: number): Promise<string> {
    const bundled = Asset.fromModule(assetId);
    // AVPlayer on iPad hangs while opening a bundled module whose type it cannot
    // infer. Download a typed mp3 file first, then hand the player that file.
    const asset = bundled.type
        ? bundled
        : new Asset({
            name: bundled.name,
            type: 'mp3',
            uri: bundled.uri,
        });
    if (!asset.localUri) {
        await asset.downloadAsync();
    }
    const uri = asset.localUri ?? asset.uri;
    if (!uri) {
        throw new Error('Note asset has no uri');
    }
    return uri;
}

async function createNotePlayer(note: string): Promise<AudioPlayer | null> {
    const assetId = getNoteMp3(note);
    logSongLoad('notes: create player', { note, hasAsset: assetId != null });
    if (assetId == null) {
        return null;
    }
    await ensurePlaybackAudio();
    const uri = await localNoteUri(assetId);
    logSongLoad('notes: asset ready', { note });
    const player = createAudioPlayer({ uri }, NOTE_PLAYER_OPTIONS);
    logSongLoad('notes: player created', { note });
    return player;
}

export type DisplayMusicSheetHandle = {
    present: () => void;
    dismiss: () => void;
    toggle: () => void;
};

type DisplayMusicSheetProps = {
    theme: 'light' | 'dark';
    songNotes: string[];
    hasPiano: boolean;
    isHorizontal: boolean;
    selectedIndex: number;
    onSelectedIndexChange: (index: number) => void;
    onOpenChange?: (open: boolean) => void;
};

function formatTime(currentTime: number) {
    const minutes = Math.floor(currentTime / 60);
    const seconds = Math.floor(currentTime % 60);
    return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
}

export const DisplayMusicSheet = forwardRef<DisplayMusicSheetHandle, DisplayMusicSheetProps>(
    function DisplayMusicSheet(
        {
            theme,
            songNotes,
            hasPiano,
            isHorizontal,
            selectedIndex,
            onSelectedIndexChange,
            onOpenChange,
        },
        ref,
    ) {
        logSongLoad('notes: render', { count: songNotes.length, hasPiano });
        const i18n = useI18n();
        const { height: windowHeight, width: windowWidth } = useWindowDimensions();
        const isAndroidLandscape = Platform.OS === 'android' && windowWidth > windowHeight;
        const ios26DesignEnabled = isIOS26DesignEnabled();
        const isLiquidGlass = ios26DesignEnabled
            && isLiquidGlassAvailable()
            && isGlassEffectAPIAvailable();
        const useSwiftUIBottomSheetPadding = ios26DesignEnabled;
        const styles = useMemo(
            () => makeStyles(theme, useSwiftUIBottomSheetPadding),
            [theme, useSwiftUIBottomSheetPadding],
        );

        const bottomSheetModalRef = useRef<BottomSheetModal>(null);
        const isModalOpenRef = useRef(false);
        const [musicSheetOpen, setMusicSheetOpen] = useState(false);
        const audioPlayers = useRef<Array<AudioPlayer | undefined>>([]);
        const notePlayerLoads = useRef<Map<number, Promise<AudioPlayer | null>>>(new Map());
        const notePlayerGeneration = useRef(0);

        const piano = usePianoPlayback();
        const isPianoPlaying = piano.playing;
        const [pianoSeekOverride, setPianoSeekOverride] = useState<number | null>(null);
        const [trackedSongNotes, setTrackedSongNotes] = useState(songNotes);
        const pianoSeekReleaseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
        if (trackedSongNotes !== songNotes) {
            setTrackedSongNotes(songNotes);
            if (pianoSeekReleaseTimeoutRef.current) {
                clearTimeout(pianoSeekReleaseTimeoutRef.current);
                pianoSeekReleaseTimeoutRef.current = null;
            }
            setPianoSeekOverride(null);
        }
        const pianoDuration = piano.duration > 0 ? piano.duration : 0;
        const pianoPosition =
            pianoSeekOverride !== null
            && Math.abs(piano.position - pianoSeekOverride) > 1
                ? pianoSeekOverride
                : piano.position;
        const canSeekPiano = pianoDuration > 0;
        const hasStartingNotes = songNotes.length > 0;
        const availableSegments = [
            ...(hasStartingNotes ? [i18n.t('notes')] : []),
            ...(hasPiano ? [i18n.t('piano')] : []),
        ];
        const musicSegments = availableSegments.length > 0 ? availableSegments : [i18n.t('notes')];
        const activeSegmentIndex = Math.min(selectedIndex, musicSegments.length - 1);
        const showingNotes = activeSegmentIndex === 0 && (hasStartingNotes || !hasPiano);
        const showingPiano = hasPiano && activeSegmentIndex === (hasStartingNotes ? 1 : 0);

        const musicSheetSnapPoints = useMemo(() => {
            if (Platform.OS !== 'android') {
                return [Math.min(MUSIC_SHEET_BASE_HEIGHT, Math.floor(windowHeight * 0.25))];
            }
            return isAndroidLandscape ? ['100%'] : ['0%', '50%'];
        }, [windowHeight, isAndroidLandscape]);

        const sheetCloseButtonPosition = useMemo(() => {
            if (!isHorizontal) {
                return { top: 0, right: 16 };
            }
            if (Platform.OS === 'android') {
                return { top: -4, right: 16 };
            }
            return { top: 0, right: 0 };
        }, [isHorizontal]);

        useImperativeHandle(ref, () => ({
            present: () => bottomSheetModalRef.current?.present(),
            dismiss: () => bottomSheetModalRef.current?.dismiss(),
            toggle: () => {
                if (!bottomSheetModalRef.current) return;
                if (isModalOpenRef.current) {
                    bottomSheetModalRef.current.dismiss();
                } else {
                    bottomSheetModalRef.current.present();
                }
            },
        }), []);

        const handleSheetChanges = useCallback((index: number) => {
            const open = index >= 0;
            isModalOpenRef.current = open;
            setMusicSheetOpen(open);
            onOpenChange?.(open);
        }, [onOpenChange]);

        const prevAndroidLandscapeRef = useRef(isAndroidLandscape);
        useEffect(() => {
            const prev = prevAndroidLandscapeRef.current;
            prevAndroidLandscapeRef.current = isAndroidLandscape;
            if (Platform.OS !== 'android' || prev === isAndroidLandscape || !musicSheetOpen) {
                return;
            }
            requestAnimationFrame(() => {
                bottomSheetModalRef.current?.present();
            });
        }, [isAndroidLandscape, musicSheetOpen]);

        useEffect(() => {
            notePlayerGeneration.current += 1;
            return () => {
                notePlayerGeneration.current += 1;
                audioPlayers.current.forEach((player) => player?.release());
                audioPlayers.current = [];
                notePlayerLoads.current.clear();
            };
        }, [songNotes]);

        function loadNotePlayer(note: string, index: number, generation: number): Promise<AudioPlayer | null> {
            const existing = audioPlayers.current[index];
            if (existing) {
                return Promise.resolve(existing);
            }
            const pending = notePlayerLoads.current.get(index);
            if (pending) {
                return pending;
            }
            const creating = createNotePlayer(note).then((player) => {
                if (notePlayerGeneration.current !== generation || !player) {
                    player?.release();
                    return null;
                }
                if (audioPlayers.current[index]) {
                    player.release();
                    return audioPlayers.current[index];
                }
                audioPlayers.current[index] = player;
                return player;
            }).finally(() => {
                if (notePlayerLoads.current.get(index) === creating) {
                    notePlayerLoads.current.delete(index);
                }
            });
            notePlayerLoads.current.set(index, creating);
            return creating;
        }

        useEffect(() => {
            if (!musicSheetOpen || songNotes.length === 0) {
                return;
            }
            const generation = notePlayerGeneration.current;
            let cancelled = false;
            logSongLoad('notes: load', { count: songNotes.length, generation });
            (async () => {
                for (let index = 0; index < songNotes.length; index++) {
                    if (cancelled || notePlayerGeneration.current !== generation) return;
                    await loadNotePlayer(songNotes[index], index, generation);
                }
                if (!cancelled && notePlayerGeneration.current === generation) {
                    logSongLoad('notes: ready', { count: songNotes.length, generation });
                }
            })();
            return () => {
                cancelled = true;
            };
        }, [musicSheetOpen, songNotes]);

        function getClef(note: string) {
            const modifiedNote = note.replace('#', '').replace('b', '');
            if (songNotes.indexOf(note) > 1 || !Object.keys(notePngs).includes(modifiedNote)) {
                return 'treble';
            }
            return 'bass';
        }

        async function playNote(note: string) {
            const id = songNotes.indexOf(note);
            logPlayback('note: pressed', { note, index: id, loadedPlayers: audioPlayers.current.length });
            if (id < 0) {
                logPlayback('note: pitch not in this hymn', { note });
                return;
            }
            const generation = notePlayerGeneration.current;
            const player = await loadNotePlayer(note, id, generation);
            if (!player || notePlayerGeneration.current !== generation) {
                logPlayback('note: player missing', { note, index: id });
                return;
            }
            if (!(await waitUntilNoteLoaded(player)) || notePlayerGeneration.current !== generation) {
                logPlayback('note: not loaded, ignored', { note, index: id });
                return;
            }
            try {
                logPlayback('note: player', {
                    note,
                    index: id,
                    isLoaded: player.isLoaded,
                    playing: player.playing,
                    currentTime: player.currentTime,
                    duration: player.duration,
                });
                player.seekTo(0);
                player.play();
                logPlayback('note: play() returned', { note, index: id, playing: player.playing });
            } catch (error) {
                logPlayback('note: play threw, recreating player', {
                    note,
                    index: id,
                    message: error instanceof Error ? error.message : String(error),
                });
                player.release();
                audioPlayers.current[id] = undefined;
                const replacement = await createNotePlayer(note);
                if (
                    notePlayerGeneration.current !== generation ||
                    !replacement ||
                    !(await waitUntilNoteLoaded(replacement))
                ) {
                    replacement?.release();
                    return;
                }
                audioPlayers.current[id] = replacement;
                replacement.play();
            }
        }

        async function playAllNotes() {
            for (let index = 0; index < songNotes.length; index++) {
                await playNote(songNotes[index]);
                await new Promise((resolve) => setTimeout(resolve, NOTE_PLAY_DELAY_MS));
            }
        }

        return (
            <BottomSheetModalProvider>
                <BottomSheetModal
                    ref={bottomSheetModalRef}
                    key={isAndroidLandscape ? 'landscape' : 'portrait'}
                    onChange={handleSheetChanges}
                    style={isLiquidGlass ? undefined : styles.bottomSheet}
                    backgroundStyle={isLiquidGlass ? undefined : styles.bottomSheet}
                    handleComponent={isAndroidLandscape ? null : undefined}
                    handleIndicatorStyle={styles.handleIndicator}
                    enablePanDownToClose={!isAndroidLandscape}
                    enableContentPanningGesture={false}
                    enableDynamicSizing={false}
                    snapPoints={musicSheetSnapPoints}
                >
                    <BottomSheetView style={styles.contentContainer}>
                        {isHorizontal ? (
                            <View
                                style={[styles.sheetCloseButtonContainer, sheetCloseButtonPosition]}
                                pointerEvents="box-none"
                            >
                                <TouchableOpacity
                                    onPress={() => bottomSheetModalRef.current?.dismiss()}
                                    activeOpacity={0.9}
                                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                                    accessibilityRole="button"
                                    accessibilityLabel={i18n.t('close')}
                                    testID="music-sheet-close-button"
                                >
                                    <Ionicons name="close" size={22} color={Colors[theme].icon} />
                                </TouchableOpacity>
                            </View>
                        ) : null}
                        <View style={styles.sheetContent}>
                            <SegmentedControl
                                style={{
                                    width: musicSegments.length > 1 ? 300 : 100,
                                    height: 32,
                                }}
                                appearance={theme}
                                testID="music-sheet-segmented-control"
                                accessibilityLabel={i18n.t('sheetMusic')}
                                selectedIndex={activeSegmentIndex}
                                values={musicSegments}
                                onChange={(event) => {
                                    onSelectedIndexChange(event.nativeEvent.selectedSegmentIndex);
                                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                                }}
                            />
                            {showingNotes ? (
                                <View style={styles.notesTab}>
                                    <View style={styles.noteButton}>
                                        <NoteButton
                                            note={'' as Note}
                                            clef="none"
                                            onClick={() => playAllNotes()}
                                            accessibilityLabel={i18n.t('playAllNotes')}
                                            testID="music-sheet-play-all-notes"
                                        />
                                        <StyledText style={{ fontSize: 18, color: Colors[theme].text }}>
                                            {i18n.t('all')}
                                        </StyledText>
                                    </View>
                                    {songNotes.map((note, index) => (
                                        <View key={index} style={styles.noteButton}>
                                            <NoteButton
                                                note={note as Note}
                                                clef={getClef(note)}
                                                onClick={() => playNote(note)}
                                                accessibilityLabel={i18n.t('playNote', { note })}
                                                testID={`music-sheet-note-${index}`}
                                            />
                                            <StyledText style={{ fontSize: 18, color: Colors[theme].text }}>
                                                {note}
                                            </StyledText>
                                        </View>
                                    ))}
                                </View>
                            ) : null}
                            {showingPiano ? (
                                <View style={styles.pianoTab}>
                                    <TouchableOpacity
                                        style={{ marginTop: 8 }}
                                        accessibilityRole="button"
                                        accessibilityLabel={isPianoPlaying ? i18n.t('pause') : i18n.t('play')}
                                        testID="music-sheet-piano-play-button"
                                        onPress={() => {
                                            logPlayback('sheet: play button pressed', {
                                                selectedIndex,
                                                hasPiano,
                                                hookIsPlaying: isPianoPlaying,
                                            });
                                            void togglePianoPlayback('sheet').catch((error) => {
                                                logPlayback('sheet: play button failed', {
                                                    message: error instanceof Error ? error.message : String(error),
                                                });
                                            });
                                        }}
                                    >
                                        <Ionicons
                                            name={isPianoPlaying ? 'pause' : 'play'}
                                            size={48}
                                            color={Colors[theme].text}
                                        />
                                    </TouchableOpacity>
                                    <View style={styles.sliderRow}>
                                        <StyledText style={{ width: 32, textAlign: 'left', color: Colors[theme].text }}>
                                            {formatTime(pianoPosition)}
                                        </StyledText>
                                        <Slider
                                            value={pianoPosition}
                                            minimumValue={0}
                                            maximumValue={pianoDuration || 1}
                                            step={1}
                                            disabled={!canSeekPiano}
                                            accessibilityLabel={i18n.t('playbackPosition')}
                                            accessibilityValue={{
                                                min: 0,
                                                max: Math.round(pianoDuration || 1),
                                                now: Math.round(pianoPosition),
                                                text: `${formatTime(pianoPosition)} / ${formatTime(pianoDuration)}`,
                                            }}
                                            testID="piano-slider"
                                            onValueChange={(value: number) => {
                                                setPianoSeekOverride(value);
                                            }}
                                            onSlidingComplete={(value: number) => {
                                                setPianoSeekOverride(value);
                                                void seekPianoPlayback(value);
                                                if (pianoSeekReleaseTimeoutRef.current) {
                                                    clearTimeout(pianoSeekReleaseTimeoutRef.current);
                                                }
                                                pianoSeekReleaseTimeoutRef.current = setTimeout(() => {
                                                    pianoSeekReleaseTimeoutRef.current = null;
                                                    setPianoSeekOverride(null);
                                                }, 1500);
                                            }}
                                            tapToSeek={true}
                                            minimumTrackTintColor={Colors[theme].tint}
                                            maximumTrackTintColor={Colors[theme].border}
                                            thumbTintColor={Colors[theme].tint}
                                            style={{ flex: 1 }}
                                        />
                                        <StyledText style={{ width: 32, textAlign: 'right', color: Colors[theme].text }}>
                                            {formatTime(pianoDuration)}
                                        </StyledText>
                                    </View>
                                </View>
                            ) : null}
                        </View>
                    </BottomSheetView>
                </BottomSheetModal>
            </BottomSheetModalProvider>
        );
    },
);

function makeStyles(theme: 'light' | 'dark', useSwiftUIBottomSheetPadding: boolean) {
    return StyleSheet.create({
        noteButton: {
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 16,
        },
        handleIndicator: {
            backgroundColor: Colors[theme].border,
        },
        contentContainer: {
            paddingBottom: 50,
            overflow: 'visible',
        },
        sheetContent: {
            paddingTop: useSwiftUIBottomSheetPadding ? 24 : 8,
            paddingHorizontal: 8,
            alignItems: 'center',
        },
        sheetCloseButtonContainer: {
            position: 'absolute',
            zIndex: 1,
        },
        bottomSheet: {
            shadowColor: '#000',
            shadowOffset: {
                width: 0,
                height: 7,
            },
            shadowOpacity: 0.43,
            shadowRadius: 9.51,
            elevation: 15,
            backgroundColor: Colors[theme].settingsButton,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
        },
        notesTab: {
            flexDirection: 'row',
            alignItems: 'flex-end',
            justifyContent: 'center',
            gap: 8,
            flexWrap: 'wrap',
            marginVertical: 16,
            minHeight: 110,
        },
        pianoTab: {
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            marginVertical: 16,
            minHeight: 110,
        },
        sliderRow: {
            width: 350,
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 0,
        },
    });
}
