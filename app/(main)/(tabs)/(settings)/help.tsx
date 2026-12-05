import { Colors } from '@/constants/Colors';
import { StyleSheet, ScrollView, View, TouchableHighlight, Linking, Alert } from 'react-native';
import { useNavigation, useRouter } from 'expo-router';
import React, { useContext, useLayoutEffect } from 'react';
import { SettingsDivider as Divider } from '@/components/SettingsDivider';
import { HymnalContext } from '@/constants/context';
import { clearCache, deleteAllHymnals, loadHymnals } from '@/scripts/hymnals';
import { usePostHog } from 'posthog-react-native';
import { useI18n } from '@/hooks/useI18n';
import { useColorScheme } from '@/hooks/useColorScheme';
import StyledText from '@/components/StyledText';
import { clearRecentSearches } from '@/scripts/recentSearchStorage';
import { removeSongCatalog } from '@/hooks/useSongSearchIndex';
import { useQueryClient } from '@tanstack/react-query';
import { isIOS26DesignDisabled } from '@/constants/iosDesign';
import Ionicons from '@react-native-vector-icons/ionicons';

export default function HelpScreen() {

    const queryClient = useQueryClient();
    const theme = useColorScheme() ?? 'light';
    const styles = makeStyles(theme as any);
    const router = useRouter();
    const context = useContext(HymnalContext);const navigation = useNavigation();
    const i18n = useI18n();
    useLayoutEffect(() => {
        if (isIOS26DesignDisabled()) {

            navigation.setOptions({
                unstable_headerLeftItems: () => [
                    {
                        type: 'button',
                        label: i18n.t('back'),
                        icon: {
                            type: 'sfSymbol',
                            name: 'chevron.left'
                        },
                        tintColor: Colors[theme].icon,
                        onPress: () => {
                            router.back();
                        }
                    }
                ]
            });
        }
    }, [navigation, router, theme, i18n]);

    useLayoutEffect(() => {
        navigation.setOptions({
            title: i18n.t('help'),
        });
    }, [navigation, i18n]);

    const posthog = usePostHog()
    return (
        <>
            <View style={{ flex: 1, backgroundColor: Colors[theme]['background'] }}>
                <ScrollView style={styles.scrollView}>
                    <View style={{}}>
                        <StyledText style={styles.settingsLabel} accessibilityRole="header">{i18n.t('general')}</StyledText>
                    </View>
                    <View style={[styles.settingsContainer]}>
                        <TouchableHighlight
                            onPress={() => {
                                Linking.openURL('https://forms.gle/Ezh7d8LFsN5eKdo87');
                            }}
                            underlayColor={Colors[theme].divider}
                            accessibilityRole="link"
                            testID="help-report-bug"
                        >
                            <View style={styles.settingsItem}>
                                <StyledText style={styles.settingsText}>{i18n.t('reportBug')}</StyledText>
                                <Ionicons name="link" size={14} color={Colors[theme].fadedIcon} />
                            </View>
                        </TouchableHighlight>
                        <Divider width={1} color={Colors[theme].divider} style={{ width: '95%', marginLeft: 'auto' }} />
                        <TouchableHighlight
                            onPress={() => {
                                Linking.openURL('https://forms.gle/1t7rtUkNaksEUtPEA');
                            }}
                            underlayColor={Colors[theme].divider}
                            accessibilityRole="link"
                            testID="help-request-book"
                        >
                            <View style={styles.settingsItem}>
                                <StyledText style={styles.settingsText}>{i18n.t('requestBook')}</StyledText>
                                <Ionicons name="link" size={14} color={Colors[theme].fadedIcon} />
                            </View>
                        </TouchableHighlight>
                        <Divider width={1} color={Colors[theme].divider} style={{ width: '95%', marginLeft: 'auto' }} />
                        <TouchableHighlight
                            onPress={() => {
                                Linking.openURL('https://docs.google.com/document/d/1zWztUrFOr_6ksqDDm4EbQ0jk7trwofaVeeSybcD5PcA');
                            }}
                            underlayColor={Colors[theme].divider}
                            accessibilityRole="link"
                            testID="help-privacy-policy"
                        >
                            <View style={styles.settingsItem}>
                                <StyledText style={styles.settingsText}>{i18n.t('privacyPolicy')}</StyledText>
                                <Ionicons name="link" size={14} color={Colors[theme].fadedIcon} />
                            </View>
                        </TouchableHighlight>
                        <Divider width={1} color={Colors[theme].divider} style={{ width: '95%', marginLeft: 'auto' }} />
                        <TouchableHighlight
                            onPress={async () => {
                                if (context?.postHogOptedIn) {
                                    context?.setPostHogOptedIn(false);
                                    await posthog.optIn();
                                } else {
                                    Alert.alert(i18n.t('posthogOptOutConfirmation'), i18n.t('posthogOptOutConfirmationMessage'), [
                                        {
                                            text: i18n.t('cancel'),
                                            onPress: () => {
                                                context?.setPostHogOptedIn(false);
                                            },
                                            style: 'cancel',
                                            isPreferred: true
                                        },
                                        {
                                            text: i18n.t('confirm'),
                                            onPress: async () => {
                                                // opt out of posthog
                                                context?.setPostHogOptedIn(true);
                                                await posthog.optOut();
                                            },
                                            style: 'default'
                                        },
                                    ]);
                                }
                            }}
                            underlayColor={Colors[theme].divider}
                            accessibilityRole="button"
                            testID="help-posthog-opt-in"
                        >
                            <View style={styles.settingsItem}>
                                <StyledText style={styles.settingsText}>{context?.postHogOptedIn ? i18n.t('posthogOptIn') : i18n.t('posthogOptOut')}</StyledText>
                            </View>
                        </TouchableHighlight>
                    </View>
                    <View style={{ marginTop: 24 }}>
                        <StyledText style={styles.settingsLabel} accessibilityRole="header">{i18n.t('debug')}</StyledText>
                    </View>
                    <View style={[styles.settingsContainer]}>
                        <TouchableHighlight
                            onPress={() => {
                                Alert.alert(i18n.t('clearCacheConfirmation'), i18n.t('clearCacheConfirmationMessage'), [
                                    {
                                        text: i18n.t('cancel'),
                                        onPress: () => {

                                        },
                                        style: 'cancel',
                                        isPreferred: true
                                    },
                                    {
                                        text: i18n.t('clear'),
                                        onPress: () => {
                                            clearCache();
                                        },
                                        style: 'destructive'
                                    },
                                ]);
                            }}
                            underlayColor={Colors[theme].divider}
                            accessibilityRole="button"
                            testID="help-clear-cache"
                        >
                            <View style={styles.settingsItem}>
                                <StyledText style={styles.destructiveSettingsText}>{i18n.t('clearCache')}</StyledText>
                            </View>
                        </TouchableHighlight>
                        <Divider width={1} color={Colors[theme].divider} style={{ width: '95%', marginLeft: 'auto' }} />
                        <TouchableHighlight
                            onPress={() => {
                                Alert.alert(i18n.t('deleteHymnalsConfirmation'), i18n.t('deleteHymnalsConfirmationMessage'), [
                                    {
                                        text: i18n.t('cancel'),
                                        onPress: () => {

                                        },
                                        style: 'cancel',
                                        isPreferred: true
                                    },
                                    {
                                        text: i18n.t('remove'),
                                        onPress: async () => {
                                            // remove progress values
                                            context?.setDownloadProgressValues({});
                                            context?.clearAllDismissedHymnalPackages?.();
                                            await deleteAllHymnals();
                                            const books = await loadHymnals();

                                            await clearRecentSearches();
                                            removeSongCatalog(queryClient);
                                            context?.SET_BOOK_DATA(books);
                                        },
                                        style: 'destructive'
                                    },
                                ]);
                            }}
                            underlayColor={Colors[theme].divider}
                            accessibilityRole="button"
                            testID="help-delete-hymnals"
                        >
                            <View style={styles.settingsItem}>
                                <StyledText style={styles.destructiveSettingsText}>{i18n.t('deleteHymnals')}</StyledText>
                            </View>
                        </TouchableHighlight>
                        <Divider width={1} color={Colors[theme].divider} style={{ width: '95%', marginLeft: 'auto' }} />
                        <TouchableHighlight
                            onPress={() => {
                                Alert.alert(i18n.t('resetDataConfirmation'), i18n.t('resetDataConfirmationMessage'), [
                                    {
                                        text: i18n.t('cancel'),
                                        onPress: () => {

                                        },
                                        style: 'cancel',
                                        isPreferred: true
                                    },
                                    {
                                        text: i18n.t('reset'),
                                        onPress: async () => {

                                            clearCache();

                                            await context?.resetPreferences();
                                            // remove progress values
                                            context?.setDownloadProgressValues({});
                                            context?.clearAllDismissedHymnalPackages?.();
                                            await deleteAllHymnals();
                                            const books = await loadHymnals();
                                            context?.SET_BOOK_DATA(books);
                                        },
                                        style: 'destructive'
                                    },
                                ]);
                            }}
                            underlayColor={Colors[theme].divider}
                            accessibilityRole="button"
                            testID="help-reset-data"
                        >
                            <View style={styles.settingsItem}>
                                <StyledText style={styles.destructiveSettingsText}>{i18n.t('resetData')}</StyledText>
                            </View>
                        </TouchableHighlight>
                    </View>

                </ScrollView>
            </View>
        </>
    );
}

function makeStyles(theme: "light" | "dark") {
    return StyleSheet.create({
        settingsLabel: {
            fontSize: 14,
            fontWeight: '400',
            color: Colors[theme]['fadedText'],
            fontFamily: 'Lato',
            marginLeft: 20,
            marginVertical: 8,
        },
        settingsContainer: {
            backgroundColor: Colors[theme]['settingsButton'],
            borderRadius: 12,
            overflow: 'hidden',
        },
        settingsItem: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingHorizontal: 20,
            paddingVertical: 14,
            
        },
        settingsText: {
            fontSize: 18,
            fontWeight: '400',
            color: Colors[theme]['text'],
            fontFamily: 'Lato',
        },
        destructiveSettingsText: {
            fontSize: 18,
            fontWeight: '400',
            color: Colors[theme].destructive,
            fontFamily: 'Lato',
        },

        scrollView: {
            flex: 1,
            width: '100%',
            paddingTop: 140,
            paddingBottom: 15,
            paddingRight: 20,
            paddingLeft: 20,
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
            fontFamily: 'Lato',
            textAlign: 'center'
        },
        screenContainer: {
            flex: 1, // Ensures the container takes up the full screen
            backgroundColor: Colors[theme]['background'] // Dynamically set background color using useThemeColor
        },
        titleContainer: {
            marginTop: 80,
            marginBottom: 20,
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
    });

};