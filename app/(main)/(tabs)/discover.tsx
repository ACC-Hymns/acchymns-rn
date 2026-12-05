import { Colors } from '@/constants/Colors';
import { HymnalContext } from '@/constants/context';
import {
    DiscoverMatch,
    DiscoverResult,
    DiscoverSongInfo,
} from '@/constants/types';
import { router, useFocusEffect } from 'expo-router';
import {
    useCallback,
    useContext,
    useMemo,
    useRef,
    useState,
} from 'react';
import {
    StyleSheet,
    View,
    Platform,
    TouchableOpacity,
    FlatList,
    TextInput,
    type TextInputInstance,
} from 'react-native';
import { Pressable } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '@/hooks/useI18n';
import { useColorScheme } from '@/hooks/useColorScheme';
import Ionicons from '@react-native-vector-icons/ionicons'
import { DiscoverFiltersBottomSheet } from '@/components/DiscoverFiltersBottomSheet';
import { BottomSheetModal } from '@expo/ui/community/bottom-sheet';
import StyledText from '@/components/StyledText';
import { fontFamily } from '@/constants/assets';
import GenericGradientButton from '@/components/GenericGradientButton';
import { ConicGradientRenderer } from '@/components/ConicGradient';
import { KeyboardController, KeyboardStickyView } from 'react-native-keyboard-controller';
import AndroidKeyboardAvoidingView from '@/components/AndroidKeyboardAvoidingView';
import { useSongSearchIndex } from '@/hooks/useSongSearchIndex';

const DISCOVER_HYMNALS = ["ZH", "GH", "JH", "CH"];

export default function DiscoverScreen() {
    const theme = useColorScheme() ?? 'light';
    const styles = makeStyles(theme as any);

    const [loading, setLoading] = useState(false);
    const [promptError, setPromptError] = useState(false);
    const context = useContext(HymnalContext);
    const songIndex = useSongSearchIndex(context?.BOOK_DATA);
    const songList = songIndex.data ?? [];
    const [isNavigating, setIsNavigating] = useState(false);

    const i18n = useI18n();
    const selectedLanguageCode = (i18n.locale ?? 'en').split('-')[0].toLowerCase();
    const showEnglishOnlyNotice = selectedLanguageCode !== 'en';

    const hymnalsAvailable = useMemo(
        () => DISCOVER_HYMNALS.filter((hymnal) => context?.BOOK_DATA?.[hymnal] !== undefined),
        [context?.BOOK_DATA],
    );

    useFocusEffect(
        useCallback(() => {
            return () => {
                bottomSheetModalRef.current?.dismiss();
            }
        }, [])
    );

    const scrollViewRef = useRef<FlatList>(null);
    const [dataSource, setDataSource] = useState<DiscoverSongInfo[]>([]);

    const promptSuggestions = [
        "God's Faithfulness",
        "Forgiveness and Grace",
        "The Holy Trinity",
        "Victory over Death",
    ];
    const [prompt, setPrompt] = useState("");
    const [latestPrompt, setLatestPrompt] = useState("");

    // Reanimated Keyboard Logic
    const bottomSheetModalRef = useRef<BottomSheetModal>(null);
    const promptInputRef = useRef<TextInputInstance>(null);
    const isModalOpenRef = useRef(false);

    const handlePress = useCallback(() => {
        if (!bottomSheetModalRef.current) return;
        if (isModalOpenRef.current) {
            bottomSheetModalRef.current.dismiss();
        } else {
            bottomSheetModalRef.current.present();
        }
    }, []);

    const handleSheetChanges = useCallback((index: number) => {
        isModalOpenRef.current = index === 0;
    }, []);

    const handleSuggestionPress = useCallback((item: string) => {
        promptInputRef.current?.blur();
        void KeyboardController.dismiss().then(() => {
            setPrompt(item);
        });
    }, []);

    const [selectedHymnals, setSelectedHymnals] = useState<string[]>([]);

    const ACCHYMNS_KEY = process.env.EXPO_PUBLIC_ACCHYMNS_KEY;
    async function sendPrompt(input: string) {
        if (input.trim().length === 0) return;
        setLoading(true);
        setPromptError(false);
        try {
            const data = await fetch('https://api.acchymns.app/discover', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-API-Key': ACCHYMNS_KEY ?? '',
                },
                body: JSON.stringify({
                    prompt: input,
                    hymnals:
                        selectedHymnals.length > 0 ? selectedHymnals : hymnalsAvailable,
                    search_type: 'both',
                    top_k: 10,
                }),
            });
            setPrompt('');
            setLatestPrompt(input);

            if (!data.ok) {
                console.error("Error sending prompt:", data.statusText);
                setPromptError(true);
                return;
            }

            const response = (await data.json()) as DiscoverResult;
            if (
                !response ||
                !response.top_matches ||
                response.top_matches.length === 0
            ) {
                console.warn("No matches found for the prompt:", input);
                setDataSource([]);
                return;
            }

            if (context?.BOOK_DATA === undefined) return;
            let results = response.top_matches.filter(
                (r) => context.BOOK_DATA[r.hymnal_id] !== undefined
            );
            const nextResults: DiscoverSongInfo[] = results.map((item: DiscoverMatch) => {
                const normalizedIncomingNumber = String(item.hymn_number ?? '').trim();
                const song = songList.find(
                    (s) =>
                        s.book.name.short === item.hymnal_id &&
                        String(s.number ?? '').trim() === normalizedIncomingNumber
                );
                return {
                    title: song?.title ?? item.hymn_title,
                    number: song?.number ?? normalizedIncomingNumber,
                    book: context?.BOOK_DATA[item.hymnal_id],
                    type: item.type,
                    verses: item.verses?.sort((a, b) => a.verse_number - b.verse_number),
                } as DiscoverSongInfo;
            });

            setDataSource(nextResults);
        } catch (error) {
            console.error("Error sending prompt:", error);
            setPromptError(true);
        } finally {
            setLoading(false);
        }
    }

    useFocusEffect(
        useCallback(() => {
            context?.setDiscoverPageVisited(true);
        }, [context])
    );

    const insets = useSafeAreaInsets();
    const showSuggestions = prompt.trim().length === 0 && dataSource.length === 0;
    const footerOffset = useMemo(
        () => ({
            closed: 0,
            opened: Platform.OS === 'ios' ? 80 : insets.bottom + 80,
        }),
        [insets.bottom],
    );

    const promptFooter = (
        <>
            {(promptError || songIndex.isError) && (
                <Pressable
                    onPress={() => {
                        if (songIndex.isError) {
                            void songIndex.refetch();
                        }
                        if (promptError && latestPrompt) {
                            void sendPrompt(latestPrompt);
                        }
                    }}
                    style={styles.suggestionsSlot}
                    accessibilityRole="button"
                    testID="discover-retry-button"
                >
                    <StyledText style={styles.suggestionButtonText}>
                        {i18n.t('oops')} {i18n.t('retry')}
                    </StyledText>
                </Pressable>
            )}
            {showSuggestions && (
                <View style={styles.suggestionsSlot}>
                    <FlatList
                        data={promptSuggestions}
                        horizontal={true}
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.suggestionsListContent}
                        renderItem={({ item, index }) => (
                            <Pressable
                                style={styles.suggestionButton}
                                onPress={() => handleSuggestionPress(item)}
                                accessibilityRole="button"
                                testID={`discover-suggestion-${index}`}
                            >
                                <StyledText style={styles.suggestionButtonText}>
                                    {item}
                                </StyledText>
                            </Pressable>
                        )}
                        keyExtractor={(item, index) => index.toString()}
                    />
                </View>
            )}
            <ConicGradientRenderer
                borderRadius={18}
                poke={3}
                colors={[
                    Colors[theme]['settingsButton'],
                    "#C95EFF",
                    "#94ABFF",
                    Colors[theme]['settingsButton'],
                ]}
                spinRate={loading ? 450 : 15}
                enabled={prompt.trim().length > 0 || loading}
            >
                <View style={styles.promptBox}>
                    {showEnglishOnlyNotice && (
                        <StyledText style={styles.discoverEnglishNotice}>
                            {i18n.t('discoverEnglishOnlyNotice')}
                        </StyledText>
                    )}
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <TextInput
                            ref={promptInputRef}
                            testID="discover-prompt-input"
                            style={styles.promptInput}
                            placeholderTextColor={Colors[theme].fadedText}
                            onChangeText={setPrompt}
                            value={prompt}
                            placeholder={`${i18n.t('promptPlaceholder')}`}
                            keyboardType="default"
                        />
                    </View>
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                        }}
                    >
                        <TouchableOpacity
                            style={[styles.filterButton, { flexDirection: 'row', alignItems: 'center' }]}
                            accessibilityRole="button"
                            testID="discover-filters-button"
                            onPress={() => {
                                void KeyboardController.dismiss();
                                handlePress();
                            }}
                        >
                            <StyledText style={[styles.filterText, { marginRight: 8 }]}>{i18n.t('filters')}</StyledText>
                            <Ionicons
                                name="filter"
                                size={18}
                                color={Colors[theme]['text']}
                            />
                        </TouchableOpacity>
                        <View style={styles.sendButtonSlot}>
                            {prompt.trim().length > 0 && !loading && (
                                <TouchableOpacity
                                    style={styles.promptButton}
                                    accessibilityRole="button"
                                    accessibilityLabel={i18n.t('send')}
                                    testID="discover-send-button"
                                    onPress={() => {
                                        void KeyboardController.dismiss().then(() => {
                                            sendPrompt(prompt);
                                        });
                                    }}
                                >
                                    <Ionicons
                                        name="arrow-up"
                                        size={24}
                                        color={Colors[theme]['fadedText']}
                                    />
                                </TouchableOpacity>
                            )}
                        </View>
                    </View>
                </View>
            </ConicGradientRenderer>
        </>
    );

    return (
            <View style={{ flex: 1 }}>
                <View style={{ flex: 1 }}>
                    {hymnalsAvailable.length > 0 && (
                        <KeyboardStickyView
                            style={styles.footerContainer}
                            offset={footerOffset}
                        >
                            {promptFooter}
                        </KeyboardStickyView>
                    )}

                    <AndroidKeyboardAvoidingView style={styles.listAvoidingView}>
                    <FlatList
                        ref={scrollViewRef}
                        testID="discover-results-list"
                        data={dataSource}
                        contentInsetAdjustmentBehavior="always"
                        automaticallyAdjustKeyboardInsets
                        keyExtractor={(item, index) =>
                            [
                                item.book?.name?.short ?? 'unknown-book',
                                item.number ?? 'unknown-number',
                                item.type ?? 'unknown-type',
                                index,
                            ].join(':')
                        }
                        keyboardShouldPersistTaps="always"
                        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
                        renderItem={({ item, index }: { item: DiscoverSongInfo; index: number }) => (
                            <View>
                                <GenericGradientButton
                                    primaryColor={item.book.primaryColor}
                                    secondaryColor={item.book.secondaryColor}
                                    testID={`discover-result-${index}-${item.book.name.short}-${item.number}`}
                                    accessibilityLabel={`${item.title}, ${item.book.name.medium}, #${item.number}`}
                                    onPress={() => {
                                        if (isNavigating) return;
                                        if (item.book.name.short && item.number) {
                                            router.push({
                                                pathname: '/display/[id]/[number]',
                                                params: {
                                                    id: item.book.name.short,
                                                    number: item.number,
                                                },
                                            });
                                        }
                                        setIsNavigating(true);
                                        setTimeout(() => setIsNavigating(false), 400);
                                    }}
                                    style={{
                                        borderRadius: 12,
                                        justifyContent: 'center',
                                        alignItems: 'center',
                                        minHeight: 84,
                                    }}
                                >
                                    <View
                                        style={{
                                            flexDirection: 'row',
                                            alignItems: 'center',
                                            width: '100%',
                                            paddingHorizontal: 20,
                                        }}
                                    >
                                        <View style={{ width: '80%', alignSelf: 'flex-start', gap: 4 }}>
                                            <StyledText
                                                numberOfLines={1}
                                                style={{ color: '#fff', fontSize: 20, fontWeight: 400, fontFamily: 'Lato' }}
                                            >
                                                {item.title}
                                            </StyledText>
                                            <StyledText
                                                style={{ color: '#fff', fontSize: 20, fontWeight: 700, fontFamily: 'Lato' }}
                                            >
                                                {item.book.name.medium}
                                            </StyledText>
                                        </View>
                                        <View style={{ width: '20%', alignItems: 'flex-end' }}>
                                            <StyledText
                                                style={{ color: '#fff', fontSize: 20, fontWeight: 700, fontFamily: 'Lato' }}
                                            >
                                                #{item.number}
                                            </StyledText>
                                        </View>
                                    </View>
                                </GenericGradientButton>
                                {item.type === "VERSE" && (
                                    <>
                                        {item.verses?.map((verse, id) => (
                                            <View key={id}>
                                                <View style={{ flexDirection: 'row' }}>
                                                    <View>
                                                        {id > 0 && (
                                                            <View style={[styles.verseStraightRect, { height: 80 }]} />
                                                        )}
                                                        <View style={styles.verseArrowRect} />
                                                    </View>
                                                    <StyledText style={[styles.verseText, { fontWeight: 700, fontFamily: 'Lato' }]}>
                                                        {`${verse.verse_number}    `}
                                                        <StyledText style={[styles.verseText, { fontWeight: 400, fontFamily: 'Lato' }]}>
                                                            {verse.verse_text}
                                                        </StyledText>
                                                    </StyledText>
                                                </View>
                                            </View>
                                        ))}
                                    </>
                                )}
                            </View>
                        )}
                        style={[styles.scrollView, { flex: 1 }]}
                        ListFooterComponent={() => <View style={{ height: 250 }} />}
                        ListHeaderComponent={
                            <>
                                <View style={styles.titleContainer}>
                                    <StyledText style={styles.textStyle} accessibilityRole="header">{i18n.t('discover')}</StyledText>
                                    {dataSource.length > 0 && (
                                        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
                                            <StyledText style={styles.subtitleTextStyle}>
                                                {i18n.t('discoverSubtitle')}
                                            </StyledText>
                                            <StyledText style={styles.subtitleTextStyleBold} numberOfLines={1}>
                                                {` "${latestPrompt}"`}
                                            </StyledText>
                                        </View>
                                    )}
                                </View>
                                {hymnalsAvailable.length === 0 && (
                                    <View style={{
                                        flex: 1,
                                        justifyContent: 'center',
                                        alignItems: 'center',
                                        minHeight: 250
                                    }}>
                                        <StyledText style={styles.fadedText}>{i18n.t('noHymnals')}</StyledText>
                                        <View style={{ height: 5 }} />
                                        <StyledText style={styles.descriptionText}>{i18n.t('addHymnalSubtitle')}</StyledText>
                                    </View>
                                )}
                            </>
                        }
                    />
                    </AndroidKeyboardAvoidingView>
                </View>

                <DiscoverFiltersBottomSheet
                    bottomSheetModalRef={bottomSheetModalRef}
                    hymnalsAvailable={hymnalsAvailable}
                    selectedHymnals={selectedHymnals}
                    setSelectedHymnals={setSelectedHymnals}
                    onSheetChanges={handleSheetChanges}
                />
            </View>
    )
}

function makeStyles(theme: "light" | "dark") {
    return StyleSheet.create({
        filterText: {
            color: Colors[theme]['text'],
            fontSize: 18,
            marginRight: 8,
        },
        verseStraightRect: {
            position: 'absolute',
            marginLeft: 45,
            marginRight: 15,
            width: 30,
            transform: [{ translateY: -80 }],
            borderLeftWidth: 1,
            borderColor: Colors[theme]['fadedIcon'],
            zIndex: -1,
        },
        verseArrowRect: {
            marginLeft: 45,
            marginRight: 15,
            width: 30,
            height: 30,
            borderLeftWidth: 1,
            borderBottomWidth: 1,
            borderBottomLeftRadius: 12,
            borderColor: Colors[theme]['fadedIcon'],
        },
        footerContainer: {
            position: 'absolute',
            zIndex: 10,
            width: '100%',
            bottom: Platform.OS === 'ios' ? 80 : 0,
        },
        suggestionsSlot: {
            minHeight: 60,
            justifyContent: 'center',
        },
        suggestionsListContent: {
            paddingHorizontal: 10,
            paddingVertical: 5,
        },
        sendButtonSlot: {
            width: 54,
            height: 54,
            alignItems: 'center',
            justifyContent: 'center',
        },
        promptButton: {
            backgroundColor: Colors[theme]['settingsButton'],
            borderRadius: 32,
            padding: 15,
            shadowColor: Colors[theme]['text'],
            shadowRadius: 2,
            shadowOpacity: 0.3,
            shadowOffset: { width: 0, height: 0 },
            elevation: 1,
        },
        fadedText: {
            fontSize: 24,
            fontWeight: '500',
            color: Colors[theme]['fadedText'], // Dynamically set text color using useThemeColor
            fontFamily: 'Lato'
        },
        descriptionText: {
            fontSize: 16,
            fontWeight: '400',
            color: Colors[theme]['fadedText'], // Dynamically set text color using useThemeColor
            fontFamily: 'Lato',
            textAlign: 'center'
        },
        discoverEnglishNotice: {
            fontSize: 13,
            color: Colors[theme]['fadedText'],
            textAlign: 'center',
            marginTop: 10,
            marginBottom: 2,
            opacity: 0.85,
            fontFamily: fontFamily.regular,
            width: '80%',
            alignSelf: 'center',
        },
        promptBox: {
            backgroundColor: Colors[theme]['settingsButton'],
            borderRadius: 16,
            paddingHorizontal: 20,
            paddingBottom: 20,
            marginHorizontal: 15,
            marginTop: 3,
            marginBottom: 20,
            shadowColor: Colors[theme]['text'],
            shadowRadius: 4,
            shadowOpacity: 0.1,
            shadowOffset: { width: 0, height: 0 },
            elevation: 2,
        },
        suggestionButtonText: {
            color: Colors[theme]['fadedText'],
            fontSize: 16,
            textAlign: 'center',
        },
        suggestionButton: {
            backgroundColor: Colors[theme]['settingsButton'],
            padding: 10,
            borderRadius: 8,
            margin: 5,
            height: 40,
            justifyContent: 'center',
            shadowColor: Colors[theme]['text'],
            shadowRadius: 2,
            shadowOpacity: 0.1,
            shadowOffset: { width: 0, height: 0 },
            elevation: 1,
        },
        filterButton: {
            backgroundColor: Colors[theme]['settingsButton'],
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: 15,
            paddingHorizontal: 20,
            marginVertical: 4,
            borderRadius: 32,
            borderWidth: 0.5,
            borderColor: Colors[theme]['divider'],
        },
        promptInput: {
            height: 40,
            borderColor: Colors[theme]['text'],
            marginVertical: 12,
            color: Colors[theme]['text'],
            width: '100%',
            fontSize: 16,
            fontFamily: fontFamily.regular,
            maxWidth: '90%',
        },
        listAvoidingView: {
            flex: 1,
            backgroundColor: Colors[theme].background,
        },
        scrollView: {
            paddingTop: 15,
            paddingBottom: 15,
            paddingHorizontal: 20,
            backgroundColor: Colors[theme].background,
        },
        titleContainer: {
            marginTop: 18,
            marginBottom: 15,
            marginLeft: 10,
        },
        textStyle: {
            fontSize: 32,
            fontWeight: 500,
            fontFamily: 'Lato',
            color: Colors[theme]['text'],
        },
        subtitleTextStyle: {
            fontSize: 18,
            color: Colors[theme]['text'],
        },
        subtitleTextStyleBold: {
            fontSize: 18,
            fontWeight: 500,
            fontFamily: 'Lato',
            color: Colors[theme]['text'],
            maxWidth: '60%',
        },
        verseText: {
            marginTop: 8,
            maxWidth: '70%',
            fontSize: 12,
            color: Colors[theme]['fadedText'],
        },
    });
}