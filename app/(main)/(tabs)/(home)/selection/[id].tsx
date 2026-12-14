import React, { useCallback, useContext, useLayoutEffect, useMemo, useState } from 'react';
import { View, TouchableOpacity, FlatList, Dimensions, Platform, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { HymnalContext } from '@/constants/context';
import { SortMode } from '@/constants/types';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Colors } from '@/constants/Colors';
import { HymnalMoreMenu } from '@/components/HymnalMoreMenu';
import StyledText from '@/components/StyledText';
import { useSongListData } from '@/hooks/useSongListData';
import { useBookData } from '@/hooks/useBookData';
import { useColorScheme } from '@/hooks/useColorScheme';
import Ionicons from '@react-native-vector-icons/ionicons'
import { getKeypadColumns, getKeypadGridWidth } from '@/scripts/keypadGrid';
import { useEcampBannerScrollContentInset } from '@/hooks/useEcampBannerScrollContentInset';
import { logSongLoad } from '@/scripts/songLoadLog';
import { groupSongNumbers } from '@/scripts/songNumberGroups';
import { orderedSongNumbers } from '@/scripts/songOrder';
import { useI18n } from '@/hooks/useI18n';

const SONG_NUMBER_ITEM_SIZE = 60;
const SONG_NUMBER_ITEM_MARGIN = 6;
const SONG_NUMBER_MAX_COLUMNS = 5;
const isPad = Platform.OS === 'ios' && Platform.isPad;

function getSongNumberColumns(screenWidth: number) {
    return getKeypadColumns(screenWidth, {
        itemSize: SONG_NUMBER_ITEM_SIZE,
        itemMargin: SONG_NUMBER_ITEM_MARGIN,
        ...(isPad ? {} : { maxColumns: SONG_NUMBER_MAX_COLUMNS }),
    });
}

export default function SelectionScreen() {
    const { id } = useLocalSearchParams();
    const theme = useColorScheme() ?? 'light';
    const i18n = useI18n();

    // get book data from context
    const context = useContext(HymnalContext);
    const listBottomInset = useEcampBannerScrollContentInset(140);

    const book = useBookData(id as string, context);
    const { songs, topicalIndex } = useSongListData(book);

    const [sortMode, setSortMode] = useState<SortMode>(SortMode.NUMERICAL);
    const [isNavigating, setIsNavigating] = useState(false);
    const navigation = useNavigation();

    const handleSortModeChange = useCallback((mode: SortMode) => {
        setSortMode(mode);
        navigation.setOptions({
            headerShadowVisible: false,
        });
    }, [navigation]);

    useLayoutEffect(() => {
        if (!book) return;

        navigation.setOptions({
            title: book.name.medium,
            headerTitleAlign: 'center',
            headerRight: () => (
                <HymnalMoreMenu
                    bookSummary={book}
                    sortMode={sortMode}
                    onSortModeChange={handleSortModeChange}
                />
            ),
            headerLeft: () => (
                <TouchableOpacity
                    hitSlop={10}
                    onPress={() => router.back()}
                    accessibilityRole="button"
                    accessibilityLabel={i18n.t('back')}
                    testID="selection-back-button"
                >
                    <Ionicons
                        name="chevron-back"
                        size={24}
                        color={theme === 'light' ? Colors.light.icon : Colors.dark.icon}
                    />
                </TouchableOpacity>
            )
        });

    }, [book, id, navigation, context?.languageOverride, theme, sortMode, handleSortModeChange, i18n]);

    const [openDropdowns, setOpenDropdowns] = useState<{ [key: string]: boolean }>({});

    const toggleDropdown = (index: string) => {
        setOpenDropdowns(prev => ({
            ...prev,
            [index]: !prev[index]
        }));
    };

    const { width } = useWindowDimensions();
    const numColumns = getSongNumberColumns(width);
    const songNumberGroups = useMemo(
        () => groupSongNumbers(Object.keys(songs ?? {})),
        [songs],
    );
    const songNumberGridWidth = getKeypadGridWidth(
        numColumns,
        SONG_NUMBER_ITEM_SIZE,
        SONG_NUMBER_ITEM_MARGIN,
    );

    return (
        <GestureHandlerRootView style={{ flex: 1, backgroundColor: Colors[theme].background }}>
            {book && songs && (
                <View style={{ flex: 1 }}>
                    {sortMode === SortMode.NUMERICAL && (
                        <View style={{ flex: 1 }}>
                            {(context?.legacyNumberGrouping) ? (
                                <FlatList // NUMERICAL LIST
                                    data={orderedSongNumbers(Object.keys(songs))}
                                    keyExtractor={(item) => item}
                                    key={`legacy-${numColumns}`}
                                    numColumns={numColumns}
                                    contentContainerStyle={{ paddingBottom: listBottomInset }}
                                    columnWrapperStyle={{ justifyContent: 'center' }}
                                    style={{ flex: 1, width: songNumberGridWidth, alignSelf: 'center', paddingTop: 20 }}
                                    renderItem={({ item }) => (
                                        <TouchableOpacity
                                            accessibilityRole="button"
                                            testID={`song-number-${book.name.short}-${item}`}
                                            style={{
                                                margin: SONG_NUMBER_ITEM_MARGIN,
                                                width: SONG_NUMBER_ITEM_SIZE,
                                                height: SONG_NUMBER_ITEM_SIZE,
                                                borderRadius: 30,
                                                backgroundColor: book.primaryColor,
                                                justifyContent: 'center',
                                                alignItems: 'center',
                                            }}
                                            onPress={() => {
                                                logSongLoad('tap', { bookId: book.name.short, songId: item, list: 'numbers' });
                                                router.navigate({ pathname: '/display/[id]/[number]', params: { id: book.name.short, number: item } });
                                            }}
                                        >
                                            <StyledText style={{ color: '#fff', fontSize: 24, fontWeight: 700, fontFamily: 'Lato' }}>{item}</StyledText>
                                        </TouchableOpacity>
                                    )}
                                    onScroll={(event) => {
                                        if (event.nativeEvent.contentOffset.y > 0) {
                                            navigation.setOptions({
                                                headerShadowVisible: true,
                                            });
                                        } else {
                                            navigation.setOptions({
                                                headerShadowVisible: false,
                                            });
                                        }
                                    }}
                                />
                            ) : (
                                <FlatList
                                    data={songNumberGroups}
                                    key={`new-${numColumns}`}
                                    contentContainerStyle={{ paddingBottom: listBottomInset }}
                                    keyExtractor={(group) => group.id}
                                    renderItem={({ item: group, index }) => {
                                        const songsInRange = group.songIds;

                                        return (
                                            <View key={group.id} style={{ marginTop: index === 0 ? 12 : 0 }}>
                                                <TouchableOpacity
                                                accessibilityRole="button"
                                                accessibilityState={{ expanded: !!openDropdowns[index.toString()] }}
                                                testID={`song-range-${group.id}`}
                                                onPress={() => {
                                                    toggleDropdown(index.toString())
                                                }}
                                                style={{
                                                    backgroundColor: Colors[theme].headerBackground,
                                                    shadowColor: '#000',
                                                    shadowOffset: {
                                                        width: 0,
                                                        height: 2,
                                                    },
                                                    shadowOpacity: 0.05,
                                                    shadowRadius: 5,
                                                    elevation: 3,
                                                    borderRadius: 12,
                                                    height: 60,
                                                    marginVertical: 4,
                                                    marginHorizontal: 15,
                                                }}>
                                                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, height: '100%' }}>
                                                        <StyledText style={{ fontSize: 18, color: Colors[theme].text }}>{group.label}</StyledText>
                                                        <Ionicons
                                                            name={openDropdowns[index.toString()] ? "chevron-up" : "chevron-down"}
                                                            size={18}
                                                            color={Colors[theme].icon}
                                                        />
                                                    </View>
                                                </TouchableOpacity>

                                                {openDropdowns[index.toString()] && (
                                                    <View style={{
                                                        marginHorizontal: 15, marginTop: 5, marginBottom: 15, justifyContent: 'center',
                                                        alignItems: 'center'
                                                    }}>
                                                        <FlatList
                                                            data={songsInRange}
                                                            keyExtractor={(number) => number}
                                                            key={`dropdown-${numColumns}`}
                                                            numColumns={numColumns}
                                                            columnWrapperStyle={{ justifyContent: 'center' }}
                                                            style={{ width: songNumberGridWidth, alignSelf: 'center', paddingTop: 20 }}
                                                            renderItem={({ item: number }) => (
                                                                <TouchableOpacity
                                                                    accessibilityRole="button"
                                                                    testID={`song-number-${book.name.short}-${number}`}
                                                                    style={{
                                                                        margin: SONG_NUMBER_ITEM_MARGIN,
                                                                        width: SONG_NUMBER_ITEM_SIZE,
                                                                        height: SONG_NUMBER_ITEM_SIZE,
                                                                        borderRadius: 30,
                                                                        backgroundColor: book.primaryColor,
                                                                        justifyContent: 'center',
                                                                        alignItems: 'center',
                                                                    }}
                                                                    onPress={() => {
                                                                        logSongLoad('tap', { bookId: book.name.short, songId: number, list: 'range' });
                                                                        router.navigate({ pathname: '/display/[id]/[number]', params: { id: book.name.short, number: number } });
                                                                    }}
                                                                >
                                                                    <StyledText style={{ color: '#fff', fontSize: 24, fontWeight: 700, fontFamily: 'Lato' }}>{number}</StyledText>
                                                                </TouchableOpacity>
                                                            )}
                                                        />
                                                    </View>
                                                )}
                                            </View>
                                        );
                                    }}
                                    onScroll={(event) => {
                                        if (event.nativeEvent.contentOffset.y > 0) {
                                            navigation.setOptions({
                                                headerShadowVisible: true,
                                            });
                                        } else {
                                            navigation.setOptions({
                                                headerShadowVisible: false,
                                            });
                                        }
                                    }}
                                />
                            )}
                        </View>
                    )}
                    {sortMode === SortMode.ALPHABETICAL && (
                        <View style={{ flex: 1 }}>
                            {(context?.legacyNumberGrouping) ? (
                                <FlatList // ALPHABETICAL LIST
                                    data={Object.keys(songs).sort((a, b) => songs[a].title.replace(/[.,/#!$%^&*;:{}=\-_'"`~()]/g, "").localeCompare(songs[b].title.replace(/[.,/#!$%^&*;:{}=\-_'"`~()]/g, "")))}
                                    keyExtractor={(item) => item}
                                    key='legacy'
                                    contentContainerStyle={{
                                        justifyContent: 'center',
                                        alignItems: 'center',
                                        paddingBottom: listBottomInset,
                                    }}
                                    style={{ flex: 1, width: '100%', paddingTop: 20 }}
                                    renderItem={({ item }) => (
                                        <TouchableOpacity
                                            accessibilityRole="button"
                                            accessibilityLabel={`${songs[item].title}, #${item}`}
                                            testID={`song-row-${book.name.short}-${item}`}
                                            style={{
                                                margin: 4,
                                                width: Dimensions.get('window').width - 60,
                                                borderRadius: 12,
                                                backgroundColor: book.primaryColor,
                                                justifyContent: 'center',
                                                alignItems: 'center',
                                                paddingVertical: 10, // Add padding to allow content to grow
                                                // Ensure a minimum height of 60
                                            }}

                                            onPress={() => {
                                                if (isNavigating) return;
                                                logSongLoad('tap', { bookId: book.name.short, songId: item, list: 'alphabetical-legacy' });
                                                router.push({ pathname: '/display/[id]/[number]', params: { id: book.name.short, number: item } });
                                                setIsNavigating(true);
                                                setTimeout(() => setIsNavigating(false), 400); // or after navigation completes
                                            }}

                                            activeOpacity={0.7}
                                        >
                                            <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%', paddingHorizontal: 20 }}>
                                                <View style={{ width: '80%', alignSelf: 'flex-start' }}>
                                                    <StyledText style={{ color: '#fff', fontSize: 20, fontWeight: 500, fontFamily: 'Lato', textAlign: 'left' }}>{songs[item].title}</StyledText>
                                                </View>
                                                <View style={{ width: '20%', alignItems: 'flex-end', justifyContent: 'center' }}>
                                                    <StyledText style={{ color: '#fff', fontSize: 20, fontWeight: 400, fontFamily: 'Lato', textAlign: 'right' }}>#{item}</StyledText>
                                                </View>
                                            </View>

                                        </TouchableOpacity>
                                    )}
                                />
                            ) : (
                                <FlatList // ALPHABETICAL LIST
                                    data={Object.keys(songs).sort((a, b) => songs[a].title.replace(/[.,/#!$%^&*;:{}=\-_'"`~()]/g, "").localeCompare(songs[b].title.replace(/[.,/#!$%^&*;:{}=\-_'"`~()]/g, "")))}
                                    keyExtractor={(number) => number}
                                    key='new'
                                    contentContainerStyle={{
                                        paddingBottom: listBottomInset,
                                    }}
                                    renderItem={({ item: number, index }) => (
                                        <TouchableOpacity
                                            key={number}
                                            accessibilityRole="button"
                                            accessibilityLabel={`${songs[number].title}, #${number}`}
                                            testID={`song-row-${book.name.short}-${number}`}
                                            onPress={() => {
                                                if (isNavigating) return;
                                                logSongLoad('tap', { bookId: book.name.short, songId: number, list: 'alphabetical' });
                                                router.push({
                                                    pathname: '/display/[id]/[number]',
                                                    params: { id: book.name.short, number }
                                                });
                                                setIsNavigating(true);
                                                setTimeout(() => setIsNavigating(false), 400);
                                            }}
                                            style={{
                                                marginTop: index === 0 ? 12 : 0,
                                                padding: 12,
                                                borderRadius: 8,
                                                backgroundColor: Colors[theme].background,
                                                marginHorizontal: 15
                                            }}>
                                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                                <StyledText style={{ color: Colors[theme].fadedText, fontSize: 20, width: 65, lineHeight: 25, fontWeight: 700, fontFamily: 'Lato' }}>
                                                    #{number}
                                                </StyledText>
                                                <StyledText numberOfLines={1} style={{ color: Colors[theme].text, fontSize: 16, flex: 1, textAlign: 'left', lineHeight: 25 }}>
                                                    {songs[number].title}
                                                </StyledText>
                                            </View>
                                        </TouchableOpacity>
                                    )}
                                    onScroll={(event) => {
                                        if (event.nativeEvent.contentOffset.y > 0) {
                                            navigation.setOptions({
                                                headerShadowVisible: true,
                                            });
                                        } else {
                                            navigation.setOptions({
                                                headerShadowVisible: false,
                                            });
                                        }
                                    }}
                                />
                            )}
                        </View>
                    )}
                    {sortMode === SortMode.TOPICAL && (
                        <View style={{ flex: 1 }}>
                            <FlatList
                                data={Object.keys(topicalIndex || {})}
                                contentContainerStyle={{ paddingBottom: listBottomInset }}
                                keyExtractor={(key) => key}
                                renderItem={({ item: key, index }) => {

                                    const songsInTopic = (topicalIndex || {})[key]?.map(song => ({ ...songs[song], number: song })) || [];

                                    return (
                                        <View key={key} style={{ marginTop: index === 0 ? 12 : 0 }}>
                                            <TouchableOpacity
                                                accessibilityRole="button"
                                                accessibilityState={{ expanded: !!openDropdowns[key] }}
                                                testID={`topic-${key}`}
                                                onPress={() => {
                                                    toggleDropdown(key)
                                                }}
                                                style={{
                                                    backgroundColor: Colors[theme].headerBackground,
                                                    shadowColor: '#000',
                                                    shadowOffset: {
                                                        width: 0,
                                                        height: 2,
                                                    },
                                                    shadowOpacity: 0.05,
                                                    shadowRadius: 5,
                                                    elevation: 3,
                                                    borderRadius: 12,
                                                    height: 60,
                                                    marginVertical: 4,
                                                    marginHorizontal: 15,
                                                }}>
                                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, height: '100%' }}>
                                                    <StyledText style={{ fontSize: 18, color: Colors[theme].text }}>{key}</StyledText>
                                                    <Ionicons
                                                        name={openDropdowns[key] ? "chevron-up" : "chevron-down"}
                                                        size={18}
                                                        color={Colors[theme].icon}
                                                    />
                                                </View>
                                            </TouchableOpacity>

                                            {openDropdowns[key] && (
                                                <View style={{ marginHorizontal: 15, marginTop: 5, marginBottom: 15 }}>
                                                    <FlatList
                                                        data={songsInTopic}
                                                        keyExtractor={(song) => song.number || ''}
                                                        renderItem={({ item: song }) => (
                                                            <TouchableOpacity
                                                                key={song.number}
                                                                accessibilityRole="button"
                                                                accessibilityLabel={`${song.title}, #${song.number}`}
                                                                testID={`topic-song-${book.name.short}-${song.number}`}
                                                                onPress={() => {
                                                                    if (isNavigating) return;
                                                                    logSongLoad('tap', { bookId: book.name.short, songId: song.number, list: 'topical' });
                                                                    router.push({
                                                                        pathname: '/display/[id]/[number]',
                                                                        params: { id: book.name.short, number: song.number }
                                                                    });
                                                                    setIsNavigating(true);
                                                                    setTimeout(() => setIsNavigating(false), 400);
                                                                }}
                                                                style={{
                                                                    padding: 12,
                                                                    borderRadius: 8,
                                                                    backgroundColor: Colors[theme].background,
                                                                    marginVertical: 2,
                                                                }}>
                                                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                                                    <StyledText style={{ color: Colors[theme].fadedText, fontSize: 20, width: '18%', lineHeight: 25 }}>
                                                                        #{song.number}
                                                                    </StyledText>
                                                                    <StyledText numberOfLines={1} style={{ color: Colors[theme].text, fontSize: 16, flex: 1, textAlign: 'left', lineHeight: 25 }}>
                                                                        {song.title}
                                                                    </StyledText>
                                                                </View>
                                                            </TouchableOpacity>
                                                        )}
                                                    />
                                                </View>
                                            )}
                                        </View>
                                    );
                                }}
                                onScroll={(event) => {
                                    if (event.nativeEvent.contentOffset.y > 0) {
                                        navigation.setOptions({
                                            headerShadowVisible: true,
                                        });
                                    } else {
                                        navigation.setOptions({
                                            headerShadowVisible: false,
                                        });
                                    }
                                }}
                            />
                        </View>
                    )}
                </View>
            )}
        </GestureHandlerRootView>
    );
}