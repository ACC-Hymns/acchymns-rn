import { Colors } from '@/constants/Colors';

import { ActivityIndicator, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';

import { router, useNavigation } from 'expo-router';

import React, { useContext, useEffect, useLayoutEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';

import { HymnalContext } from '@/constants/context';

import { useColorScheme } from '@/hooks/useColorScheme';

import ScripturePicker from '@/components/ScripturePicker';

import { Reading } from '@/constants/bible';

import {
    ensureScriptureReferencesLoaded,
    SCRIPTURE_PICKER_COUNT,
} from '@/constants/scripturePicker';

import { canPublishBroadcast, publishFromContext } from '@/scripts/broadcastPublish';
import { createBibleCommand, createClearCommand } from '@/scripts/displayCommand';

import { isIOS26DesignDisabled } from '@/constants/iosDesign';

import Ionicons from '@react-native-vector-icons/ionicons';
import StyledText from '@/components/StyledText';
import { useI18n } from '@/hooks/useI18n';



export default function BroadcastBibleScreen() {


    const i18n = useI18n();

    const theme = useColorScheme() ?? 'light';

    const styles = makeStyles(theme as any);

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

    }, [navigation, theme, i18n]);

    const context = useContext(HymnalContext);

    const contextRef = useRef(context);
    useEffect(() => {
        contextRef.current = context;
    }, [context]);



    const { isPending, isError } = useQuery({
        queryKey: ['scripture-references'],
        queryFn: ensureScriptureReferencesLoaded,
    });

    async function handle_send(data: Reading) {

        const currentContext = contextRef.current;

        if (!currentContext) {

            return;

        }



        if (!canPublishBroadcast(currentContext)) {

            return;

        }



        let top_text = data.book;

        let bottom_text = "";

        if (data.verse_start && data.verse_end) {

            bottom_text = `${data.chapter_start}:${data.verse_start}-${data.verse_end}`;

        } else {

            bottom_text = `${data.chapter_start}:${data.verse_start}`;

        }



        await publishFromContext(
            currentContext,
            createBibleCommand(top_text, bottom_text),
            i18n,
        );

    }



    async function clearScreen() {

        if (!canPublishBroadcast(context)) {

            return;

        }



        await publishFromContext(context, createClearCommand(true), i18n);

    }



    return (

        <>

            <View style={{ flex: 1, backgroundColor: Colors[theme]['background'] }}>

                <ScrollView style={styles.scrollView}>

                    <View style={{ justifyContent: 'center', alignItems: 'center' }}>

                        {isPending ? (
                            <ActivityIndicator size="large" />
                        ) : isError ? (
                            <StyledText style={[styles.settingsText, { color: Colors[theme].fadedText }]}>
                                Failed to load Bible references.
                            </StyledText>
                        ) : (
                            <>
                                {Array.from({ length: SCRIPTURE_PICKER_COUNT }, (_, index) => (
                                    <ScripturePicker
                                        key={index}
                                        pickerIndex={index}
                                        send={handle_send}
                                    />
                                ))}

                                <TouchableOpacity
                                    style={styles.clearButton}
                                    onPress={clearScreen}
                                    accessibilityRole="button"
                                    testID="broadcast-bible-clear-button"
                                >
                                    <Ionicons
                                        name='trash-outline'
                                        size={18}
                                        color='white'
                                    />
                                    <StyledText style={styles.actionButtonLabel}>{i18n.t('clearScreen')}</StyledText>
                                </TouchableOpacity>
                            </>
                        )}

                    </View>

                </ScrollView>

            </View>

        </>

    );

}



function makeStyles(theme: "light" | "dark") {

    return StyleSheet.create({

        clearButton: {
            backgroundColor: Colors[theme].destructive,
            paddingVertical: 15,
            paddingHorizontal: 24,
            borderRadius: 15,
            flexDirection: 'row',
            gap: 8,
            justifyContent: 'center',
            alignItems: 'center',
        },
        actionButton: {
            backgroundColor: Colors[theme]['primary'],
            paddingVertical: 15,
            paddingHorizontal: 24,
            borderRadius: 15,
            flexDirection: 'row',
            gap: 8,
            justifyContent: 'center',
            alignItems: 'center',
        },

        destructiveSettingsText: {

            fontSize: 18,

            fontWeight: '400',

            color: Colors[theme].destructive,

            fontFamily: 'Lato',

        },

        settingsLabel: {

            fontSize: 14,

            fontWeight: '400',

            color: Colors[theme]['fadedText'],

            fontFamily: 'Lato',

            marginLeft: 20,

            marginVertical: 8,

        },
        actionButtonLabel: {
            color: 'white',
            fontSize: 16,
            fontWeight: '600',
            fontFamily: 'Lato',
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

            paddingLeft: 20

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

            flex: 1,

            backgroundColor: Colors[theme]['background']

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

            color: Colors[theme]['text'],

            fontFamily: 'Lato'

        },

    });



};


