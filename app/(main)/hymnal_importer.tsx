import HymnalPackageRow from '@/components/HymnalPackageRow';
import StyledText from '@/components/StyledText';
import { Colors } from '@/constants/Colors';
import { HymnalContext } from '@/constants/context';
import { BookSummary } from '@/constants/types';
import { useColorScheme } from '@/hooks/useColorScheme';
import {
    getAvailableHymnals,
    sortHymnalsByPreferredOrder,
    useHymnalUpdates,
} from '@/hooks/useHymnalUpdates';
import { useI18n } from '@/hooks/useI18n';
import { RemoteHymnalPackage } from '@/scripts/hymnalUpdates';
import Ionicons from '@react-native-vector-icons/ionicons';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useContext, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import {
    ActivityIndicator,
    AppState,
    Platform,
    SectionList,
    StyleSheet,
    TouchableOpacity,
    View,
} from 'react-native';

type HymnalSection = {
    title: string;
    mode: 'update' | 'download';
    data: RemoteHymnalPackage[];
};

function subscribeAppState(listener: () => void) {
    const subscription = AppState.addEventListener('change', listener);
    return () => subscription.remove();
}

function getAppStateActive() {
    return AppState.currentState === 'active';
}

export default function HymnalImporter() {
    const theme = useColorScheme() ?? 'light';
    const styles = makeStyles(theme as any);
    const isPresented = router.canGoBack();
    const context = useContext(HymnalContext);
    const i18n = useI18n();
    const isAppActive = useSyncExternalStore(subscribeAppState, getAppStateActive, () => true);
    const updatesEnabled = Platform.OS === 'ios' ? isAppActive : true;
    const clearedDismissalsRef = useRef<Set<string>>(new Set());

    const { data, isPending, isError, refetch } = useHymnalUpdates(updatesEnabled);

    useFocusEffect(
        useCallback(() => {
            if (updatesEnabled && isPending && !data) {
                const timer = setTimeout(() => {
                    refetch();
                }, 100);
                return () => clearTimeout(timer);
            }
        }, [data, updatesEnabled, isPending, refetch]),
    );

    const bookSummaryMap = useMemo(() => {
        const map = new Map<string, BookSummary>();
        data?.bookSummaries.forEach((book) => {
            map.set(book.name.short, book);
        });
        return map;
    }, [data?.bookSummaries]);

    const sections = useMemo<HymnalSection[]>(() => {
        if (!data || !context?.BOOK_DATA) {
            return [];
        }

        const dismissed = context.dismissedHymnalPackages;
        const outdated = sortHymnalsByPreferredOrder(
            data.outdatedHymnals.filter((hymnal) => !dismissed[hymnal.id]),
        );
        const available = sortHymnalsByPreferredOrder(
            getAvailableHymnals(data.remoteHymnals, context.BOOK_DATA)
                .filter((hymnal) => !dismissed[hymnal.id]),
        );

        const nextSections: HymnalSection[] = [];
        if (outdated.length > 0) {
            nextSections.push({
                title: i18n.t('updatesAvailable'),
                mode: 'update',
                data: outdated,
            });
        }
        if (available.length > 0) {
            nextSections.push({
                title: outdated.length > 0 ? i18n.t('availableHymnals') : '',
                mode: 'download',
                data: available,
            });
        }

        return nextSections;
    }, [context, data, i18n]);

    useEffect(() => {
        if (!data?.outdatedHymnals.length || !context?.clearDismissedHymnalPackage) {
            return;
        }

        const outdatedIds = new Set(data.outdatedHymnals.map((hymnal) => hymnal.id));
        for (const id of clearedDismissalsRef.current) {
            if (!outdatedIds.has(id)) {
                clearedDismissalsRef.current.delete(id);
            }
        }

        for (const hymnal of data.outdatedHymnals) {
            if (!context.dismissedHymnalPackages?.[hymnal.id]) {
                clearedDismissalsRef.current.delete(hymnal.id);
                continue;
            }
            if (clearedDismissalsRef.current.has(hymnal.id)) {
                continue;
            }
            context.clearDismissedHymnalPackage(hymnal.id);
            clearedDismissalsRef.current.add(hymnal.id);
        }
    }, [
        context,
        context?.clearDismissedHymnalPackage,
        context?.dismissedHymnalPackages,
        data?.outdatedHymnals,
    ]);

    if (isPending && !data) {
        return (
            <View style={styles.screenContainer}>
                <View style={{ alignItems: 'center', justifyContent: 'center', flex: 1 }}>
                    <ActivityIndicator size="large" color={Colors[theme]['text']} />
                </View>
            </View>
        );
    }

    if (isError && !data) {
        return (
            <View style={styles.screenContainer}>
                <View style={{ alignItems: 'center', justifyContent: 'center', flex: 1 }}>
                    <Ionicons name="cloud-offline-outline" size={64} color={Colors[theme]['fadedText']} />
                    <StyledText style={{ color: Colors[theme]['fadedText'], fontSize: 18, marginTop: 16, fontWeight: '500' }}>
                        {i18n.t('failedToLoadHymnals')}
                    </StyledText>
                    <StyledText style={{ color: Colors[theme]['fadedText'], fontSize: 14, marginTop: 8, textAlign: 'center' }}>
                        {i18n.t('failedToLoadHymnalsMessage')}
                    </StyledText>
                    <TouchableOpacity
                        onPress={() => refetch()}
                        accessibilityRole="button"
                        testID="hymnal-importer-retry-button"
                        style={{
                            marginTop: 20,
                            paddingVertical: 10,
                            paddingHorizontal: 20,
                            backgroundColor: Colors[theme]['primary'],
                            borderRadius: 8,
                        }}
                    >
                        <StyledText style={{ color: 'white', fontSize: 16, fontWeight: '500' }}>{i18n.t('retry')}</StyledText>
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    return (
        <View style={styles.screenContainer}>
            {isPresented && (
                <SectionList
                    testID="hymnal-importer-list"
                    sections={sections}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={[styles.scrollView, { flexGrow: 1 }]}
                    stickySectionHeadersEnabled={false}
                    ListHeaderComponent={(
                        <View style={{ alignItems: 'center', marginBottom: 20 }}>
                            <StyledText style={styles.descriptionText}>
                                {sections.length === 0
                                    ? i18n.t('allHymnalsUpToDate')
                                    : i18n.t('addHymnalSubtitle')}
                            </StyledText>
                        </View>
                    )}
                    ListEmptyComponent={(
                        <View style={{ alignItems: 'center', paddingTop: 40 }} testID="hymnal-importer-empty-state">
                            <Ionicons name="checkmark-circle-outline" size={56} color={Colors[theme]['fadedText']} />
                            <StyledText style={[styles.descriptionText, { marginTop: 16 }]}>
                                {i18n.t('allHymnalsUpToDate')}
                            </StyledText>
                        </View>
                    )}
                    renderSectionHeader={({ section: { title } }) => (
                        title ? (
                            <StyledText style={styles.sectionTitle} accessibilityRole="header">{title}</StyledText>
                        ) : null
                    )}
                    renderItem={({ item, section }) => (
                        <HymnalPackageRow
                            item={item}
                            bookSummary={bookSummaryMap.get(item.id) || context?.BOOK_DATA?.[item.id]}
                            mode={section.mode}
                        />
                    )}
                />
            )}
        </View>
    );
}

function makeStyles(theme: 'light' | 'dark') {
    return StyleSheet.create({
        descriptionText: {
            fontSize: 16,
            fontWeight: '400',
            color: Colors[theme]['fadedText'],
            fontFamily: 'Lato',
            textAlign: 'center',
        },
        sectionTitle: {
            fontSize: 14,
            color: Colors[theme]['fadedText'],
            fontFamily: 'Lato',
            marginBottom: 12,
            marginTop: 4,
            textTransform: 'uppercase',
            letterSpacing: 0.5,
        },
        scrollView: {
            width: '100%',
            paddingTop: 15,
            paddingBottom: 15,
            paddingRight: 20,
            paddingLeft: 20,
        },
        screenContainer: {
            flex: 1,
            backgroundColor: Colors[theme]['background'],
        },
    });
}
