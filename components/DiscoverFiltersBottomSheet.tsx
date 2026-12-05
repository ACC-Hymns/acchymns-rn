import React, { useContext, useMemo, useState } from 'react';
import { Platform, StyleSheet, TouchableHighlight, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomSheetModal, BottomSheetView } from '@expo/ui/community/bottom-sheet';
import Ionicons from '@react-native-vector-icons/ionicons/static'

import { Colors } from '@/constants/Colors';
import { HymnalContext } from '@/constants/context';
import { useI18n } from '@/hooks/useI18n';
import { useColorScheme } from '@/hooks/useColorScheme';
import StyledText from '@/components/StyledText';
import { FlatList } from 'react-native-gesture-handler';
import { reconcileHymnalOrder } from '@/scripts/hymnalSort';
import { loadHymnalSortOrder } from '@/scripts/hymnalSortStorage';

const FILTER_SHEET_CHROME_HEIGHT = 170;
const FILTER_SHEET_MAX_HEIGHT = 560;
// The sheet's drag handle sits outside this layout, so the confirm row still
// overlaps a 3-button navigation bar when only insets.bottom is removed.
const ANDROID_FILTER_NAV_CLEARANCE = 16;
const FILTER_LIST_MAX_HEIGHT_PHONE = 500;
const FILTER_LIST_MAX_HEIGHT_PAD = 380;

interface DiscoverFiltersBottomSheetProps {
    bottomSheetModalRef: React.RefObject<BottomSheetModal | null>;
    hymnalsAvailable: string[];
    selectedHymnals: string[];
    setSelectedHymnals: (hymnals: string[]) => void;
    onSheetChanges?: (index: number) => void;
}

export function DiscoverFiltersBottomSheet({
    bottomSheetModalRef,
    hymnalsAvailable,
    selectedHymnals,
    setSelectedHymnals,
    onSheetChanges,
}: DiscoverFiltersBottomSheetProps) {
    const theme = useColorScheme() ?? 'light';
    const context = useContext(HymnalContext);
    const i18n = useI18n();
    const styles = makeStyles(theme as any);
    const { height: windowHeight } = useWindowDimensions();
    const insets = useSafeAreaInsets();
    const isPad = Platform.OS === 'ios' && Platform.isPad;
    const navigationBarInset = Platform.OS === 'android' ? insets.bottom : 0;

    const snapPoints = useMemo(() => {
        if (Platform.OS === 'android') {
            return ['0%', '50%'];
        }
        const heightRatio = isPad ? 0.4 : 0.55;
        return [Math.min(FILTER_SHEET_MAX_HEIGHT, Math.floor(windowHeight * heightRatio))];
    }, [windowHeight, isPad]);

    const listMaxHeight = useMemo(() => {
        if (Platform.OS === 'android') {
            return Math.min(
                FILTER_LIST_MAX_HEIGHT_PHONE,
                Math.floor(windowHeight * 0.5)
                    - FILTER_SHEET_CHROME_HEIGHT
                    - navigationBarInset
                    - ANDROID_FILTER_NAV_CLEARANCE,
            );
        }
        const heightRatio = isPad ? 0.4 : 0.55;
        const sheetHeight = Math.min(FILTER_SHEET_MAX_HEIGHT, Math.floor(windowHeight * heightRatio));
        const listCap = isPad ? FILTER_LIST_MAX_HEIGHT_PAD : FILTER_LIST_MAX_HEIGHT_PHONE;
        return Math.min(listCap, sheetHeight - FILTER_SHEET_CHROME_HEIGHT);
    }, [windowHeight, isPad, navigationBarInset]);

    /*
    if (selectedHymnals.includes(item)) {
        setSelectedHymnals(selectedHymnals.filter((h) => h !== item));
    } else {
        setSelectedHymnals([...selectedHymnals, item]);
    }
    */

    const [availableHymnalsSorted, setAvailableHymnalsSorted] = useState<string[]>(hymnalsAvailable);


    const [queuedChanges, setQueuedChanges] = useState<string[]>(selectedHymnals);

    const handleApplyChanges = () => {
        setSelectedHymnals(queuedChanges);
        bottomSheetModalRef.current?.dismiss();
    }

    return (
        <BottomSheetModal
            ref={bottomSheetModalRef}
            onChange={async (index) => {
                const { order } = await loadHymnalSortOrder();
                const sortedHymnals = reconcileHymnalOrder(order, hymnalsAvailable);
                setAvailableHymnalsSorted(sortedHymnals);
                setQueuedChanges(selectedHymnals);
                onSheetChanges?.(index);
            }}
            style={styles.bottomSheet}
            backgroundStyle={styles.bottomSheet}
            enableDynamicSizing={false}
            snapPoints={snapPoints}
            contentWindowInsets={
                Platform.OS === 'android' ? { bottom: navigationBarInset } : undefined
            }
        >
            <BottomSheetView style={styles.contentContainer}>
                <View style={{ width: '100%' }}>
                    <View>
                        <StyledText style={styles.bottomSheetHeaderText} accessibilityRole="header">
                            {i18n.t('filters')}
                        </StyledText>
                    </View>
                    <View style={styles.hymnalListContainer}>
                        <View style={[styles.flatListWrapper, { maxHeight: listMaxHeight }]}>
                            <FlatList
                                data={availableHymnalsSorted}
                                showsVerticalScrollIndicator={false}
                                // Add an empty View with a specific width for the header (first item margin)
                                ListHeaderComponent={<View style={{ height: 16 }} />}
                                // Add an empty View with a specific width for the footer (last item margin)
                                ListFooterComponent={<View style={{ height: 16 }} />}
                                renderItem={({ item }) => (
                                    <TouchableHighlight
                                        underlayColor={Colors[theme].divider}
                                        accessibilityRole="checkbox"
                                        accessibilityLabel={context?.BOOK_DATA[item]?.name.medium || item}
                                        accessibilityState={{ checked: queuedChanges.includes(item) }}
                                        testID={`filter-hymnal-${item}`}
                                        onPress={() => {
                                            if (queuedChanges.includes(item)) {
                                                setQueuedChanges(queuedChanges.filter((h) => h !== item));
                                            } else {
                                                setQueuedChanges([...queuedChanges, item]);
                                            }
                                        }}
                                        style={[
                                            styles.hymnalItem,
                                            { backgroundColor: queuedChanges.includes(item) ? Colors[theme].divider : Colors[theme].settingsButton }
                                        ]}>
                                        <View style={styles.hymnalItemContent}>
                                            <View style={styles.hymnalItemIconContainer}>
                                                <Ionicons name={queuedChanges.includes(item) ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={queuedChanges.includes(item) ? Colors[theme].text : Colors[theme].fadedIcon} />
                                            </View>
                                            <StyledText style={[styles.filterText, styles.hymnalItemText, { opacity: queuedChanges.includes(item) ? 1 : 0.75 }]}>{context?.BOOK_DATA[item]?.name.medium || item}</StyledText>

                                        </View>
                                    </TouchableHighlight>
                                )}
                                keyExtractor={(item) => item}
                            />
                        </View>
                        <View
                            style={{
                                flexDirection: 'row',
                                justifyContent: 'space-between',
                                gap: 20,
                                marginVertical: 20,
                            }}
                        >
                            <TouchableOpacity onPress={() => {
                                if (queuedChanges.length > 0) {
                                    setQueuedChanges([]);
                                } else {
                                    bottomSheetModalRef.current?.dismiss();
                                }
                            }}
                            style={styles.resetButton}
                            accessibilityRole="button"
                            testID="filters-reset-button">
                                <StyledText style={styles.resetButtonText}>{queuedChanges.length > 0 ? i18n.t('clear') : i18n.t('cancel')}</StyledText>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={handleApplyChanges}
                                style={[styles.applyButton]}
                                accessibilityRole="button"
                                testID="filters-apply-button"
                            >
                                <StyledText style={styles.applyButtonText}>{i18n.t('confirm')}</StyledText>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </BottomSheetView>
        </BottomSheetModal>
    );
}

function makeStyles(theme: "light" | "dark") {
    return StyleSheet.create({
        handleIndicator: {
            backgroundColor: Colors[theme]['divider'],
            height: 0,
            width: 48,
        },
        contentContainer: {
            padding: 8,
            paddingBottom: 20,
            alignItems: 'center',
        },
        bottomSheet: {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 7 },
            shadowOpacity: 0.43,
            shadowRadius: 9.51,
            elevation: 15,
            backgroundColor: Colors[theme]['settingsButton'],
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
        },
        closeButton: {
            backgroundColor: Colors[theme]['settingsButton'],
            borderRadius: 32,
            padding: 8,
        },
        bottomSheetHeaderText: {
            color: Colors[theme]['text'],
            fontSize: 18,
            fontFamily: 'Lato',
            fontWeight: '500',
            textAlign: 'center',
            marginVertical: 8
        },
        filterText: {
            color: Colors[theme]['text'],
            fontSize: 18,
            marginLeft: 10,
        },
        resetButtonText: {
            color: Colors[theme]['text'],
            fontSize: 18,
            textAlign: 'center',
            fontFamily: 'Lato',
            fontWeight: '400',
        },
        applyButtonText: {
            color: Colors[theme].songBackground,
            fontSize: 18,
            textAlign: 'center',
            fontFamily: 'Lato',
        },
        resetButton: {
            padding: 16,
            minWidth: 100,
        },
        applyButton: {
            backgroundColor: Colors[theme].text,
            borderRadius: 16,
            padding: 16,
            minWidth: 100,
        },
        hymnalListContainer: {
            marginHorizontal: 10,
            marginTop: 10,
        },
        flatListWrapper: {
            position: 'relative',
        },
        hymnalItem: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: 12,
            paddingVertical: 16,
            marginVertical: 4,
            borderRadius: 16,
            borderWidth: 0.5,
            borderColor: Colors[theme]['divider'],
        },
        hymnalItemContent: {
            flexDirection: 'row',
            alignItems: 'center',
        },
        hymnalItemText: {
            flex: 1,
            color: Colors[theme].text,
        },
        hymnalItemIconContainer: {
            marginHorizontal: 8,
        },
    });
}
