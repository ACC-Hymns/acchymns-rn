import { Colors } from '@/constants/Colors';
import { HymnalContext } from '@/constants/context';
import { SongSearchInfo } from '@/constants/types';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useContext, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ActivityIndicator, Alert, Keyboard, Platform, Pressable, StyleSheet, TextInput, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native';
import { FlatList } from 'react-native-gesture-handler';
import AndroidKeyboardAvoidingView from '@/components/AndroidKeyboardAvoidingView';
import { SearchHistoryItem } from '@/components/SearchHistoryItem';
import { useI18n } from '@/hooks/useI18n';
import { useColorScheme } from '@/hooks/useColorScheme';
import StyledText from '@/components/StyledText';
import GenericGradientButton from '@/components/GenericGradientButton';
import { fontFamily } from '@/constants/assets';
import * as ContextMenu from 'zeego/context-menu'
import { BottomSheetModal } from '@expo/ui/community/bottom-sheet';
import Ionicons from '@react-native-vector-icons/ionicons'
import { DiscoverFiltersBottomSheet } from '@/components/DiscoverFiltersBottomSheet';
import { useSongSearchIndex } from '@/hooks/useSongSearchIndex';
import { filterSongSearch, sortSongsByTitle } from '@/scripts/songSearch';
import { hasBookmark, toggleBookmark } from '@/scripts/bookmarks';
import { addRecentSearch } from '@/scripts/recentSearches';
import { updateStoredBookmarks, useStoredBookmarks } from '@/hooks/useStoredBookmarks';
import { recentSearchesQueryKey, updateRecentSearchesCache, useRecentSearches } from '@/hooks/useRecentSearches';

interface SongItemWithMenuProps {
    item: SongSearchInfo;
    isBookmarked: boolean;
    onBookmarkToggle: () => void;
    theme: 'light' | 'dark';
}

const SongItemWithMenu = ({ item, isBookmarked, onBookmarkToggle, theme }: SongItemWithMenuProps) => {
    return (
        <ContextMenu.Root>
            <ContextMenu.Trigger>
                <GenericGradientButton
                    primaryColor={item.book.primaryColor}
                    secondaryColor={item.book.secondaryColor}
                    testID={`song-result-${item.book.name.short}-${item.number}`}
                    accessibilityLabel={`${item.title}, ${item.book.name.medium}, #${item.number}`}
                    onLongPress={() => {

                    }}
                    onPress={() => {
                        if (item.book.name.short && item.number) {
                            router.navigate({ pathname: '/display/[id]/[number]', params: { id: item.book.name.short, number: item.number } });
                        } else {
                            console.error("Invalid item data: ", item);
                        }
                    }}
                    style={{
                        borderRadius: 12,
                        justifyContent: 'center',
                        alignItems: 'center',
                        minHeight: 84 // Ensure a minimum height of 60
                    }}
                >
                    <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%', paddingHorizontal: 20 }}>
                        <View style={{ width: '80%', alignSelf: 'flex-start', gap: 4 }}>
                            <StyledText numberOfLines={1} style={{ color: '#fff', fontSize: 20, fontFamily: 'Lato', fontWeight: 400, textAlign: 'left' }}>{item.title}</StyledText>
                            <StyledText style={{ color: '#fff', fontSize: 20, fontFamily: 'Lato', fontWeight: 700, textAlign: 'left' }}>{item.book.name.medium}</StyledText>
                        </View>
                        <View style={{ width: '20%', alignItems: 'flex-end', justifyContent: 'center' }}>
                            <StyledText style={{ color: '#fff', fontSize: 20, fontFamily: 'Lato', fontWeight: 700, textAlign: 'right' }}>#{item.number}</StyledText>
                        </View>
                    </View>
                </GenericGradientButton>
            </ContextMenu.Trigger>
            <ContextMenu.Content>
                <ContextMenu.Item
                    key={`bookmark-${item.book.name.short}-${item.number}-${isBookmarked}`}
                    destructive={isBookmarked}
                    onSelect={onBookmarkToggle}
                >
                    <ContextMenu.ItemTitle>{isBookmarked ? 'Remove Bookmark' : 'Add Bookmark'}</ContextMenu.ItemTitle>
                    <ContextMenu.ItemIcon ios={{ name: 'bookmark' }}>
                        <Ionicons name='bookmark-outline' size={16} color={theme === 'light' ? Colors.light.icon : Colors.dark.icon} />
                    </ContextMenu.ItemIcon>
                </ContextMenu.Item>
            </ContextMenu.Content>
        </ContextMenu.Root>
    );
};

export default function SearchScreen() {

    const theme = useColorScheme() ?? 'light';
    const styles = makeStyles(theme as any);

    const [search, setSearch] = useState("");
    const context = useContext(HymnalContext);
    const songIndex = useSongSearchIndex(context?.BOOK_DATA);
    const songList = useMemo(() => songIndex.data ?? [], [songIndex.data]);
    const loading = songIndex.isLoading;
    const [, setIsNavigating] = useState(false);
    const i18n = useI18n();
    const queryClient = useQueryClient();
    const recentSearchesQuery = useRecentSearches();
    const searchHistory = recentSearchesQuery.data ?? [];
    const bookmarksQuery = useStoredBookmarks();
    const existingBookmarks = useMemo(() => bookmarksQuery.data ?? [], [bookmarksQuery.data]);

    const [selectedHymnals, setSelectedHymnals] = useState<string[]>([]);

    const hymnalsAvailable = useMemo(() => {
        if (!context?.BOOK_DATA) return [];

        return Object.keys(context.BOOK_DATA).filter((hymnal) => context.BOOK_DATA[hymnal] !== undefined);
    }, [context]);

    const activeHymnals = selectedHymnals.filter((hymnal) =>
        hymnalsAvailable.includes(hymnal)
    );

    useFocusEffect(
        useCallback(() => {
            return () => {
                setIsNavigating(false);
            };
        }, [])
    );

    const addToSearchHistory = useCallback((nextSearch: string) => {
        const prevHistory = queryClient.getQueryData<string[]>(recentSearchesQueryKey) ?? [];
        const newHistory = addRecentSearch(prevHistory, nextSearch);
        void updateRecentSearchesCache(queryClient, newHistory);
    }, [queryClient]);

    const scrollViewRef = useRef<FlatList>(null);
    const [scrollEnabled, setScrollEnabled] = useState(true);
    const dataSource = useMemo(() => {
        if (!search.trim()) return [];
        return sortSongsByTitle(filterSongSearch(songList, search, activeHymnals));
    }, [search, songList, activeHymnals]);

    const handleBookmarkToggle = useCallback(async (item: SongSearchInfo) => {
        const bookmark = {
            book: item.book.name.short,
            number: item.number ?? '',
        };
        await updateStoredBookmarks(queryClient, (prev) => toggleBookmark(prev, bookmark));
    }, [queryClient]);

    const [clearPressed, setClearPressed] = useState<boolean>(false);

    const keyExtractor = useCallback((item: SongSearchInfo) => {
        return `${item.book.name.short}-${item.number}`;
    }, []);

    const renderItem = useCallback(({ item, index }: { item: SongSearchInfo; index: number }) => {
        const isBookmarked = hasBookmark(existingBookmarks, {
            book: item.book.name.short,
            number: item.number ?? '',
        });

        return (
            <SongItemWithMenu
                item={item}
                isBookmarked={isBookmarked}
                onBookmarkToggle={() => handleBookmarkToggle(item)}
                theme={theme}
            />
        );
    }, [existingBookmarks, handleBookmarkToggle, theme]);

    const bottomSheetModalRef = useRef<BottomSheetModal>(null);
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

    return (
        <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
            {songIndex.isError ? (
                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 }}>
                    <StyledText style={styles.textStyle}>{i18n.t('oops')}</StyledText>
                    <Pressable
                        onPress={() => { void songIndex.refetch(); }}
                        accessibilityRole="button"
                        testID="search-retry-button"
                    >
                        <StyledText style={styles.textStyle}>{i18n.t('retry')}</StyledText>
                    </Pressable>
                </View>
            ) : loading ? (
                <ActivityIndicator size="large" color={Colors[theme]['text']} />
            ) : (
                <View style={{ flex: 1 }}>
                    <AndroidKeyboardAvoidingView style={styles.screenContainer}>
                    <FlatList
                        ref={scrollViewRef}
                        testID="search-results-list"
                        scrollEnabled={scrollEnabled}
                        data={dataSource}
                        extraData={existingBookmarks}
                        keyExtractor={keyExtractor}
                        contentInsetAdjustmentBehavior='always'
                        automaticallyAdjustContentInsets={true}
                        automaticallyAdjustKeyboardInsets
                        keyboardShouldPersistTaps='always'
                        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
                        renderItem={renderItem}
                        style={[styles.scrollView, { flex: 1 }]}
                        ListFooterComponent={() => <View style={{ height: 100 }} />}
                        ListHeaderComponent={
                            <>
                                <View style={styles.titleContainer}>
                                    <StyledText style={styles.textStyle} accessibilityRole="header">{i18n.t('search')}</StyledText>
                                </View>
                                <View style={styles.searchBarContainer}>
                                    <View style={styles.searchBarInnerContainer}>
                                        <Ionicons
                                            name="search"
                                            size={18}
                                            color={Colors[theme].fadedText}
                                        />
                                        <TextInput
                                            value={search}
                                            onChangeText={setSearch}
                                            onEndEditing={() => {
                                                if (search.trim().length > 0) {
                                                    addToSearchHistory(search);
                                                } else {
                                                    Keyboard.dismiss();
                                                }
                                            }}
                                            style={styles.searchBarInput}
                                            placeholder={i18n.t('search')}
                                            testID="search-input"
                                            placeholderTextColor={Colors[theme].fadedText}
                                            returnKeyType="search"
                                            clearButtonMode="never"
                                        />
                                        {search.length > 0 && (
                                            <Pressable
                                                hitSlop={8}
                                                onPress={() => setSearch('')}
                                                accessibilityRole="button"
                                                accessibilityLabel={i18n.t('clear')}
                                                testID="search-clear-button"
                                            >
                                                <Ionicons
                                                    name="close-circle"
                                                    size={18}
                                                    color={Colors[theme].fadedText}
                                                />
                                            </Pressable>
                                        )}
                                    </View>
                                </View>
                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>

                                    <TouchableOpacity
                                        disabled={hymnalsAvailable.length === 0}
                                        accessibilityRole="button"
                                        accessibilityState={{ disabled: hymnalsAvailable.length === 0 }}
                                        testID="search-filters-button"
                                        style={[styles.filterButton, { flexDirection: 'row', alignItems: 'center', opacity: hymnalsAvailable.length === 0 ? 0.5 : 1 }]}
                                        onPress={() => {
                                            Keyboard.dismiss();
                                            handlePress();
                                        }}
                                    >
                                        <StyledText style={[styles.filterText, { marginRight: 8 }]}>{i18n.t('filters') + (activeHymnals.length > 0 ? ` (${activeHymnals.length})` : '')}</StyledText>
                                        <Ionicons
                                            name="filter"
                                            size={18}
                                            color={Colors[theme]['text']}
                                        />
                                    </TouchableOpacity>
                                </View>
                                {hymnalsAvailable.length === 0 && (
                                    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingTop: 20 }}>
                                        <StyledText style={styles.fadedText}>{i18n.t('noHymnals')}</StyledText>
                                        <View style={{ height: 5 }} />
                                        <StyledText style={styles.descriptionText}>{i18n.t('addHymnalSubtitle')}</StyledText>
                                    </View>
                                )}
                                {
                                    (hymnalsAvailable.length > 0 && searchHistory.length > 0 && search.trim().length === 0) && (
                                        <View style={styles.searchHistoryContainer}>
                                            <View style={styles.searchHistoryHeader}>
                                                <StyledText style={styles.searchHistoryTitle} accessibilityRole="header">{i18n.t('recent')}</StyledText>
                                                <Pressable
                                                    hitSlop={8}
                                                    accessibilityRole="button"
                                                    accessibilityLabel={i18n.t('clearHistory')}
                                                    testID="search-history-clear-button"
                                                    onPress={() => {
                                                        Alert.alert(i18n.t('clearHistory'), i18n.t('clearHistoryMessage'), [
                                                            {
                                                                text: i18n.t('cancel'),
                                                                onPress: () => {

                                                                },
                                                                style: 'cancel',
                                                                isPreferred: true
                                                            },
                                                            {
                                                                text: i18n.t('clearAll'),
                                                                onPress: () => {
                                                                    void updateRecentSearchesCache(queryClient, []);
                                                                },
                                                                style: 'destructive'
                                                            },
                                                        ]);
                                                    }}
                                                    onPressIn={() => {
                                                        setClearPressed(true);
                                                    }}
                                                    onPressOut={() => {
                                                        setClearPressed(false);
                                                    }}
                                                >
                                                    <StyledText style={[styles.clearButton, { color: clearPressed ? Colors[theme].primaryFaded : Colors[theme].primary }]}>{i18n.t('clear')}</StyledText>
                                                </Pressable>
                                            </View>
                                            <View style={styles.searchHistoryDivider} />
                                            <FlatList
                                                style={{ maxHeight: 300 }}
                                                scrollEnabled={scrollEnabled}
                                                data={searchHistory}
                                                keyboardShouldPersistTaps='handled'
                                                renderItem={({ item }) => (
                                                    <SearchHistoryItem
                                                        item={item}
                                                        onPress={() => {
                                                            setSearch(item);
                                                            addToSearchHistory(item);
                                                        }}
                                                        onGestureStart={() => {
                                                            // disable scrolling when user is dragging
                                                            setScrollEnabled(false);
                                                        }}
                                                        onGestureEnd={() => {
                                                            // enable scrolling when user is done dragging
                                                            setScrollEnabled(true);
                                                        }}
                                                        onDelete={() => {
                                                            const prevHistory = queryClient.getQueryData<string[]>(recentSearchesQueryKey) ?? [];
                                                            const newHistory = [...prevHistory];
                                                            newHistory.splice(newHistory.indexOf(item), 1);
                                                            void updateRecentSearchesCache(queryClient, newHistory);
                                                        }}
                                                        isLastItem={item === searchHistory[searchHistory.length - 1]}
                                                    />
                                                )}
                                            >
                                            </FlatList>
                                        </View>
                                    )
                                }
                            </>
                        }
                    />
                    </AndroidKeyboardAvoidingView>

                    <DiscoverFiltersBottomSheet
                        bottomSheetModalRef={bottomSheetModalRef}
                        hymnalsAvailable={hymnalsAvailable}
                        selectedHymnals={activeHymnals}
                        setSelectedHymnals={setSelectedHymnals}
                        onSheetChanges={handleSheetChanges}
                    />
                </View>
            )}
        </TouchableWithoutFeedback>
    );
}

function makeStyles(theme: "light" | "dark") {
    return StyleSheet.create({
        searchHistoryTitle: {
            fontSize: 18,
            fontWeight: 'medium',
            color: Colors[theme]['fadedText'],
        },
        clearButton: {
            marginBottom: 8,
            marginRight: 8,
            fontSize: 18,
            fontWeight: 'medium',
        },
        searchHistoryHeader: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
        },
        searchHistoryContainer: {
            backgroundColor: Colors[theme]['background'],
            borderRadius: 16,
        },
        searchBarContainer: {
            marginBottom: 8,
        },
        searchBarInnerContainer: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: Colors[theme].searchBarBackground,
            height: 38,
            borderRadius: 19,
            paddingHorizontal: 10,
            paddingVertical: Platform.OS === 'ios' ? 2 : 0,
        },
        searchBarInput: {
            flex: 1,
            color: Colors[theme].text,
            fontFamily: fontFamily.regular,
            fontSize: 18,
            minHeight: 38,
            padding: 0,
            margin: 0,
        },
        searchHistoryDivider: {
            height: StyleSheet.hairlineWidth,
            backgroundColor: Colors[theme].divider,
            marginVertical: 4,
        },
        rowItem: {
            height: 100,
            width: 100,
            alignItems: "center",
            justifyContent: "center",
        },
        headerText: {
            color: Colors[theme]['text'],
            fontWeight: "bold",
            fontSize: 24,
        },
        text: {
            color: "black",
            fontSize: 24,
            fontWeight: "bold",
            textAlign: "center",
        },
        scrollView: {
            paddingTop: 15,
            paddingBottom: 15,
            backgroundColor: Colors[theme].background,

            paddingHorizontal: 20,
        },
        button: {
            paddingVertical: 20,
            borderRadius: 16,
            marginBottom: 15,
            paddingHorizontal: 20,
            justifyContent: 'center',
        },
        buttonText: {
            color: 'white',
            fontSize: 24,
            fontWeight: '700',
            fontFamily: 'Lato'
        },
        screenContainer: {
            flex: 1, // Ensures the container takes up the full screen
            backgroundColor: Colors[theme].background // Dynamically set background color using useThemeColor
        },
        titleContainer: {
            marginTop: 18,
            marginBottom: 15,
            marginLeft: 10,
        },
        stepContainer: {
            gap: 8,
            marginBottom: 8
        },
        reactLogo: {
            height: 178,
            width: 290,
            bottom: 0,
            left: 0,
            position: 'absolute'
        },
        textStyle: {
            fontSize: 32,
            fontWeight: '500',
            color: Colors[theme]['text'], // Dynamically set text color using useThemeColor
            fontFamily: 'Lato'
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
        filterText: {
            color: Colors[theme]['text'],
            fontSize: 18,
            marginRight: 8,
        },
        filterButton: {
            backgroundColor: Colors[theme]['settingsButton'],
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: 15,
            paddingHorizontal: 20,
            marginVertical: 8,
            borderRadius: 32,
            borderWidth: 0.5,
            borderColor: Colors[theme]['divider'],
        }
    });

};