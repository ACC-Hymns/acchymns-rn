import { Colors } from '@/constants/Colors';
import { StyleSheet, View, TouchableHighlight, ActivityIndicator } from 'react-native';
import { useNavigation, useRouter } from 'expo-router';
import React, { useCallback, useContext, useEffect, useLayoutEffect, useState } from 'react';
import { isAxiosError } from 'axios';
import { useQuery } from '@tanstack/react-query';
import { HymnalContext } from '@/constants/context';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useI18n } from '@/hooks/useI18n';
import StyledText from '@/components/StyledText';
import Ionicons from '@react-native-vector-icons/ionicons'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { TokenAuthResponse, validate_token } from '@/scripts/broadcast';
import {
    authenticateLocalBroadcastPin,
    ECAMP_CHURCH_ID,
    isLocalBroadcastToken,
} from '@/constants/broadcastAuth';
import { scheduleOnRN } from 'react-native-worklets';
import { isIOS26DesignDisabled } from '@/constants/iosDesign';

export default function BroadcastScreen() {
    const i18n = useI18n();

    const theme = useColorScheme() ?? 'light';
    const styles = makeStyles(theme as any);
    const router = useRouter();
    const context = useContext(HymnalContext);
    const navigation = useNavigation();
    useLayoutEffect(() => {
        if (isIOS26DesignDisabled()) {

            navigation.setOptions({
                unstable_headerLeftItems: () => [
                    {
                        type: 'button',
                        label: 'Back',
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
    }, [navigation, router, theme]);

    const broadcastingToken = context?.broadcastingToken ?? null;

    const storedTokenQuery = useQuery({
        queryKey: ['broadcast-token-validate', broadcastingToken],
        enabled: Boolean(broadcastingToken),
        retry: false,
        queryFn: async () => {
            const token = broadcastingToken;
            if (!token) {
                return { status: 'network' as const };
            }
            if (isLocalBroadcastToken(token)) {
                return { status: 'ok' as const, church_id: ECAMP_CHURCH_ID };
            }
            try {
                const token_response = await validate_token(token);
                if (token_response.status !== 200) {
                    return { status: 'invalid' as const };
                }
                const token_response_data = token_response.data as TokenAuthResponse;
                return { status: 'ok' as const, church_id: token_response_data.church_id };
            } catch (error) {
                if (isAxiosError(error) && error.response) {
                    return { status: 'invalid' as const };
                }
                return { status: 'network' as const };
            }
        },
    });

    const loading = Boolean(broadcastingToken) && storedTokenQuery.isPending;
    const storedAuthorized =
        storedTokenQuery.isSuccess && storedTokenQuery.data.status === 'ok';

    const [pin, setPin] = useState<string>("");
    const [loginAuthorized, setLoginAuthorized] = useState(false);
    const authorized = storedAuthorized || loginAuthorized;

    const lockPosition = useSharedValue<number>(0);
    const pinPosition = useSharedValue<number>(0);
    const pinIncorrectStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: pinPosition.value }],
    }));
    const pinCorrectStyle = useAnimatedStyle(() => ({
        transform: [{ translateY: lockPosition.value }],
    }));

    const signout = useCallback(() => {
        setLoginAuthorized(false);
        context?.setBroadcastingToken(null);
        context?.setBroadcastingChurch(null);
        setPin("");
    }, [context]);

    useEffect(() => {
        if (storedTokenQuery.data?.status !== 'invalid') {
            return;
        }
        const timeout = setTimeout(signout, 0);
        return () => clearTimeout(timeout);
    }, [storedTokenQuery.data, signout]);

    useEffect(() => {
        if (storedTokenQuery.data?.status !== 'ok') {
            return;
        }
        context?.setBroadcastingChurch(storedTokenQuery.data.church_id);
        router.replace('/(main)/(tabs)/(settings)/broadcast_options');
    }, [storedTokenQuery.data, context, router]);


    const keys = [1, 2, 3, 4, 5, 6, 7, 8, 9, -1, 0, 10]
    const PIN_KEYPAD_COLUMNS = 3;
    const PIN_KEY_SIZE = 80;
    const pinKeypadWidth = PIN_KEYPAD_COLUMNS * PIN_KEY_SIZE;
    const DX = 5;
    const TIME = 50;
    const EASING = Easing.elastic(0.5);


    const animFinishCallback = () => {
        setPin("");
    }

    function showIncorrectPin() {
        setLoginAuthorized(false);
        pinPosition.set(withSequence(
            withTiming(-DX, { duration: TIME / 2, easing: EASING }),
            withRepeat(
                withTiming(DX, {
                    duration: TIME,
                    easing: EASING,
                }),
                2,
                true
            ),
            withTiming(0, { duration: TIME / 2, easing: EASING }, () => {
                scheduleOnRN(animFinishCallback);
            }),
        ));
    }

    async function login(code: string) {
        const localAuth = authenticateLocalBroadcastPin(code);
        if (localAuth) {
            setLoginAuthorized(true);
            lockPosition.set(withSequence(
                withTiming(0, { duration: TIME / 2, easing: EASING }),
                withRepeat(
                    withTiming(DX, {
                        duration: TIME,
                        easing: EASING,
                    }),
                    1,
                    true
                ),
                withTiming(0, { duration: TIME / 2, easing: EASING }, () => {
                    scheduleOnRN(animFinishCallback);
                }),
            ));
            context?.setBroadcastingToken(localAuth.token);
            context?.setBroadcastingChurch(localAuth.church_id);
            router.replace('/(main)/(tabs)/(settings)/broadcast_options');
            return;
        }

        try {
            const response = await validate_token(code);
            if (response.status !== 200) {
                showIncorrectPin();
                return;
            }
            setLoginAuthorized(true);
            lockPosition.set(withSequence(
                withTiming(0, { duration: TIME / 2, easing: EASING }),
                withRepeat(
                    withTiming(DX, {
                        duration: TIME,
                        easing: EASING,
                    }),
                    1,
                    true
                ),
                withTiming(0, { duration: TIME / 2, easing: EASING }, () => {
                    scheduleOnRN(animFinishCallback);
                }),
            ));
            context?.setBroadcastingToken(response.data.token);
            context?.setBroadcastingChurch(response.data.church_id);
            router.replace('/(main)/(tabs)/(settings)/broadcast_options');
        } catch {
            showIncorrectPin();
        }
    }
    return (
        <>
            <View style={{
                flex: 1, backgroundColor: Colors[theme]['background'], alignItems: 'center',
            }}>
                {loading ? (
                    <>
                        <ActivityIndicator size="large" />
                    </>
                ) : (
                    <>
                        <Animated.View style={styles.titleContainer}>
                            <Animated.View
                                style={pinCorrectStyle}
                            >
                                <Ionicons
                                    name={authorized ? "lock-open-outline" : "lock-closed-outline"}
                                    size={24}
                                    color={Colors[theme]['text']}
                                />
                            </Animated.View>
                            <StyledText
                                style={{
                                    marginTop: 15,
                                    fontSize: 16,
                                    color: Colors[theme]['text']
                                }}
                            >
                                Please enter 4-digit PIN
                            </StyledText>
                        </Animated.View>
                        <Animated.View
                            style={[{
                                flexDirection: 'row',
                                marginBottom: 40,
                                gap: 10
                            }, pinIncorrectStyle]}
                            testID="pin-dots"
                        >
                            {
                                [...Array(4).keys()].map(i => (
                                    <View
                                        key={i}
                                        style={{
                                            borderWidth: 1,
                                            borderColor: (i === pin.length) ? Colors[theme]['primary'] : 'gray',
                                            borderRadius: 5,

                                            width: 60,
                                            height: 60,

                                            justifyContent: 'center',
                                            alignItems: 'center'
                                        }}
                                    >
                                        {
                                            ((pin?.charAt(i).length || 0) > 0) && (
                                                <Ionicons
                                                    name='ellipse'
                                                    size={12}
                                                    color={Colors[theme]['text']}
                                                />
                                            )
                                        }
                                    </View>
                                ))
                            }
                        </Animated.View>
                        <View style={{
                            width: pinKeypadWidth,
                            alignSelf: 'center',
                        }}>
                            {Array.from(
                                { length: Math.ceil(keys.length / PIN_KEYPAD_COLUMNS) },
                                (_, rowIndex) => (
                                    <View key={rowIndex} style={{ flexDirection: 'row' }}>
                                        {keys
                                            .slice(
                                                rowIndex * PIN_KEYPAD_COLUMNS,
                                                rowIndex * PIN_KEYPAD_COLUMNS + PIN_KEYPAD_COLUMNS,
                                            )
                                            .map((i) => (
                                                (i < 10) ? (
                                                    <TouchableHighlight
                                                        underlayColor={Colors[theme]['buttonTap']}
                                                        key={i}
                                                        accessible={i >= 0}
                                                        accessibilityRole="button"
                                                        testID={i >= 0 ? `pin-key-${i}` : 'pin-key-spacer'}
                                                        style={{
                                                            width: PIN_KEY_SIZE,
                                                            height: PIN_KEY_SIZE,
                                                            borderRadius: 75,

                                                            justifyContent: 'center',
                                                            alignItems: 'center',
                                                            opacity: (i < 0) ? 0 : 1
                                                        }}

                                                        onPress={() => {
                                                            if (i < 0)
                                                                return;

                                                            setPin(prev => {
                                                                if (prev.length > 3) {
                                                                    return prev;
                                                                }

                                                                const pin = prev.concat(String(i));
                                                                if (pin.length === 4) {
                                                                    login(pin);
                                                                }

                                                                return pin;
                                                            })
                                                        }}
                                                    >
                                                        <StyledText
                                                            style={{ fontSize: 24, color: Colors[theme]['text'] }}
                                                        >
                                                            {i}
                                                        </StyledText>
                                                    </TouchableHighlight>
                                                ) : (
                                                    <TouchableHighlight
                                                        underlayColor={Colors[theme]['buttonTap']}
                                                        key={i}
                                                        accessibilityRole="button"
                                                        accessibilityLabel={i18n.t('remove')}
                                                        testID="pin-key-backspace"
                                                        style={{
                                                            width: PIN_KEY_SIZE,
                                                            height: PIN_KEY_SIZE,
                                                            borderRadius: 75,

                                                            justifyContent: 'center',
                                                            alignItems: 'center'
                                                        }}

                                                        onPress={() => {
                                                            setPin(prev => {
                                                                return prev.substring(0, prev.length - 1);
                                                            })
                                                        }}
                                                    >
                                                        <Ionicons
                                                            name="backspace-outline"
                                                            size={28}
                                                            color={Colors[theme]['text']}
                                                        />
                                                    </TouchableHighlight>
                                                )
                                            ))}
                                    </View>
                                ),
                            )}
                        </View>
                    </>
                )}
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
            paddingTop: 15,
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
        titleContainer: {
            marginVertical: 40,
            marginLeft: 10,
            justifyContent: 'center',
            alignItems: 'center'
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