import GradientButton from '@/components/GradientButton';
import { getHymnalCoverUrl } from '@/constants/assets';
import { Colors } from '@/constants/Colors';
import { HymnalContext } from '@/constants/context';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useRouter } from 'expo-router';
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated as RNAnimated, View, StyleSheet, TouchableOpacity } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useI18n } from '@/hooks/useI18n';
import StyledText from '@/components/StyledText';
import type { SortableGridRenderItem } from 'react-native-sortables';
import Sortable from 'react-native-sortables';
import { scheduleOnRN } from 'react-native-worklets';
import Animated, { useAnimatedRef } from 'react-native-reanimated';
import Ionicons from '@react-native-vector-icons/ionicons';
import HymnalUpdateBadge from '@/components/HymnalUpdateBadge';
import { useAppFeatureFlag, isFeatureFlagEnabled } from '@/hooks/useAppFeatureFlag';
import { useEcampBannerScrollContentInset } from '@/hooks/useEcampBannerScrollContentInset';
import { reconcileHymnalOrder } from '@/scripts/hymnalSort';
import { updateHymnalSortOrderCache, useHymnalSortOrder } from '@/hooks/useHymnalSortOrder';
import { useQueryClient } from '@tanstack/react-query';
import { useHymnalUpdates } from '@/hooks/useHymnalUpdates';

export default function HomeScreen() {

    const theme = useColorScheme() ?? 'light';
    const styles = makeStyles(theme);
    const context = useContext(HymnalContext);
    const router = useRouter();

    const i18n = useI18n();
    const hymnalCoverImagesEnabled = isFeatureFlagEnabled(useAppFeatureFlag('hymnal-cover-images'));
    const addHymnalBottomInset = useEcampBannerScrollContentInset(30);
    const { data: hymnalUpdates } = useHymnalUpdates();
    const hymnalUpdateCount = hymnalUpdates?.outdatedHymnals.length ?? 0;
    const addHymnalLabel = hymnalUpdateCount > 0
        ? `${i18n.t('addHymnal')}, ${i18n.t('updatesAvailable')}: ${hymnalUpdateCount}`
        : i18n.t('addHymnal');

    // before rendering, check if the user has any books
    // if not, push the user to the hymnal importer


    const queryClient = useQueryClient();
    const sortOrderQuery = useHymnalSortOrder();
    const isInitialLoad = sortOrderQuery.isLoading;
    const bookKeys = useMemo(() => Object.keys(context?.BOOK_DATA ?? {}), [context?.BOOK_DATA]);
    const displayedOrder = useMemo(
        () => reconcileHymnalOrder(sortOrderQuery.data?.order ?? [], bookKeys),
        [sortOrderQuery.data?.order, bookKeys],
    );
    const persistedInvalidRef = useRef(false);

    useEffect(() => {
        if (
            persistedInvalidRef.current ||
            !sortOrderQuery.data ||
            sortOrderQuery.data.isValid ||
            bookKeys.length === 0
        ) {
            return;
        }
        persistedInvalidRef.current = true;
        const reconciled = reconcileHymnalOrder(sortOrderQuery.data.order, bookKeys);
        void updateHymnalSortOrderCache(queryClient, reconciled);
    }, [sortOrderQuery.data, bookKeys, queryClient]);


    const renderItem = useCallback<SortableGridRenderItem<string>>(
        ({ item }) => {
            if (!context?.BOOK_DATA?.[item]) {
                return null;
            }

            return (
                <View style={{ marginBottom: 15 }}>
                    <GradientButton
                        onPress={() => router.push(`/selection/${item}`)}
                        key={item}
                        testID={`hymnal-card-${item}`}
                        title={context?.BOOK_DATA?.[item].name.medium || ""}
                        primaryColor={context?.BOOK_DATA?.[item].primaryColor || ""}
                        secondaryColor={context?.BOOK_DATA?.[item].secondaryColor || ""}
                        coverImageUrl={hymnalCoverImagesEnabled ? getHymnalCoverUrl(item) : undefined}
                    />
                </View>
            );
        },
        [context?.BOOK_DATA, router, hymnalCoverImagesEnabled]
    );

    // Filter and memoize the data to only include items that exist in BOOK_DATA
    const gridData = useMemo(() => {
        if (!context?.BOOK_DATA || displayedOrder.length === 0) {
            return [];
        }
        return displayedOrder.filter((key) => context?.BOOK_DATA[key]);
    }, [displayedOrder, context?.BOOK_DATA]);

    function haptic() {
        'worklet';
        scheduleOnRN(Haptics.impactAsync, Haptics.ImpactFeedbackStyle.Light);
    }

    const scrollableRef = useAnimatedRef<Animated.ScrollView>();

    // Loading skeleton animation
    const [skeletonOpacity] = useState(() => new RNAnimated.Value(0.3));

    React.useEffect(() => {
        if (isInitialLoad) {
            const pulseAnimation = RNAnimated.loop(
                RNAnimated.sequence([
                    RNAnimated.timing(skeletonOpacity, {
                        toValue: 0.6,
                        duration: 1000,
                        useNativeDriver: true,
                    }),
                    RNAnimated.timing(skeletonOpacity, {
                        toValue: 0.3,
                        duration: 1000,
                        useNativeDriver: true,
                    }),
                ])
            );
            pulseAnimation.start();
            return () => pulseAnimation.stop();
        }
    }, [isInitialLoad, skeletonOpacity]);


    return (
        <View style={{ flex: 1 }} onLayout={() => context?.onLayoutHomeView()}>
            <Animated.ScrollView
                style={styles.scrollView}
                contentInsetAdjustmentBehavior='always'
                ref={scrollableRef}
                testID="home-scroll-view"
            >
                <View style={styles.titleContainer}>
                    <StyledText style={styles.textStyle} accessibilityRole="header" testID="home-title">{i18n.t('home')}</StyledText>
                </View>
                {isInitialLoad ? (
                    <View testID="home-loading-skeleton" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                        {[1, 2, 3, 4].map((index) => (
                            <RNAnimated.View
                                key={index}
                                style={[
                                    styles.skeletonItem,
                                    {
                                        opacity: skeletonOpacity,
                                        backgroundColor: theme === 'light' ? '#E3E3E9' : '#1C1C1E',
                                    }
                                ]}
                            />
                        ))}
                    </View>
                ) : gridData.length === 0 ? (
                    <View testID="home-empty-state" style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingTop: 20 }}>
                        <StyledText style={styles.fadedText}>{i18n.t('noHymnals')}</StyledText>
                        <View style={{ height: 5 }} />
                        <StyledText style={styles.descriptionText}>{i18n.t('addHymnalSubtitle')}</StyledText>
                    </View>
                ) : (
                    <Sortable.Grid
                        columns={1}
                        data={gridData}
                        keyExtractor={(item: string) => item}
                        renderItem={renderItem}
                        activeItemOpacity={1}
                        inactiveItemOpacity={1}
                        scrollableRef={scrollableRef}
                        enableActiveItemSnap={false}
                        onOrderChange={haptic}
                        onDragStart={haptic}
                        onDragEnd={({ data }) => {
                            void updateHymnalSortOrderCache(queryClient, data);
                        }}
                    />
                )}
                <View style={{ alignItems: 'center', marginTop: 20, marginBottom: addHymnalBottomInset }}>
                    <TouchableOpacity
                        onPress={() => router.push('/hymnal_importer')}
                        style={{ position: 'relative' }}
                        accessibilityRole="button"
                        accessibilityLabel={addHymnalLabel}
                        testID="add-hymnal-button"
                    >
                        <Ionicons
                            name="add-circle-outline"
                            size={56}
                            color={theme === 'light' ? Colors.light.icon : Colors.dark.icon}
                        />
                        <View style={{ position: 'absolute', top: -2, right: -4 }}>
                            <HymnalUpdateBadge size="medium" />
                        </View>
                    </TouchableOpacity>
                </View>
            </Animated.ScrollView>


        </View>
    );
}

function makeStyles(theme: "light" | "dark") {
    return StyleSheet.create({
        deleteButtonContainer: {
            position: 'absolute',
            right: 0,
            top: 0,
            bottom: 0,
            width: 100,
            alignItems: 'center',
            justifyContent: 'center',
        },
        deleteButton: {
            backgroundColor: '#fd3b31',
            width: 100,
            height: '100%',
            borderRadius: 16,
            alignItems: 'center',
            justifyContent: 'center',
        },
        rowItem: {
            height: 100,
            width: 100,
            alignItems: "center",
            justifyContent: "center",
        },
        text: {
            color: "white",
            fontSize: 24,
            fontWeight: 700,
            textAlign: "center",
        },
        scrollView: {
            flex: 1,
            width: '100%',
            paddingTop: 15,
            paddingBottom: 15,
            paddingRight: 20,
            paddingLeft: 20,
            backgroundColor: Colors[theme].background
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
            fontWeight: 700,
            fontFamily: 'Lato'
        },
        screenContainer: {
            flex: 1, // Ensures the container takes up the full screen
            backgroundColor: Colors[theme]['background'] // Dynamically set background color using useThemeColor
        },
        titleContainer: {
            marginTop: 18,
            marginBottom: 20,
            marginHorizontal: 10,
            flexDirection: 'row',
            justifyContent: 'space-between'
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
            fontWeight: '700',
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
        skeletonItem: {
            height: 110,
            borderRadius: 16,
            marginBottom: 15,
        }
    });

};