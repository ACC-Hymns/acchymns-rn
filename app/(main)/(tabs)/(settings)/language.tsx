import { Colors } from '@/constants/Colors';
import { StyleSheet, ScrollView, View, TouchableHighlight } from 'react-native';
import { useNavigation, useRouter } from 'expo-router';
import React, { useContext, useLayoutEffect } from 'react';
import { SettingsDivider as Divider } from '@/components/SettingsDivider';
import { getLocales } from 'expo-localization';
import { supportedLanguages, getLanguageName } from '@/constants/localization';
import { HymnalContext } from '@/constants/context';
import { useI18n } from '@/hooks/useI18n';
import { useColorScheme } from '@/hooks/useColorScheme';
import StyledText from '@/components/StyledText';
import { isIOS26DesignDisabled } from '@/constants/iosDesign';
import Ionicons from '@react-native-vector-icons/ionicons';

export default function LanguageScreen() {

    const theme = useColorScheme() ?? 'light';
    const styles = makeStyles(theme as any);
    const router = useRouter();
    const context = useContext(HymnalContext);

    const i18n = useI18n();

    const displayedLanguage =
        context?.languageOverride ?? getLocales()[0]?.languageCode ?? 'en';

    const navigation = useNavigation();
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
    }, [i18n, navigation, router, theme]);

    return (
        <>
            <View style={{ flex: 1, backgroundColor: Colors[theme]['background'] }}>
                <ScrollView style={styles.scrollView}>
                    <View style={{}}>
                        <StyledText style={styles.settingsLabel} accessibilityRole="header">{i18n.t('language').toUpperCase()}</StyledText>
                    </View>
                    <View style={[styles.settingsContainer]}>
                        {supportedLanguages.map((language) => (
                            <React.Fragment key={language}>
                                <TouchableHighlight
                                    onPress={() => context?.setLanguageOverride(language)}
                                    underlayColor={Colors[theme].divider}
                                    accessibilityRole="radio"
                                    accessibilityState={{ selected: displayedLanguage === language }}
                                    testID={`language-row-${language}`}
                                >
                                    <View style={styles.settingsItem}>
                                        <StyledText style={styles.settingsText}>
                                            {getLanguageName(language)}
                                        </StyledText>
                                        {displayedLanguage === language && (
                                            <Ionicons name="checkmark" size={18} color={Colors[theme].primary} />
                                        )}
                                    </View>
                                </TouchableHighlight>
                                {language !== supportedLanguages[supportedLanguages.length - 1] && (
                                    <Divider width={1} color={Colors[theme].divider} style={{ width: '95%', marginLeft: 'auto' }} />
                                )}
                            </React.Fragment>
                        ))}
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