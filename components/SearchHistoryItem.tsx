// default component
import React, { useMemo, useState } from 'react';
import { View, TouchableOpacity, StyleSheet, PanResponder, Pressable, Animated } from 'react-native';
import { Colors } from '@/constants/Colors';
import { useColorScheme } from '@/hooks/useColorScheme';
import * as Haptics from 'expo-haptics';
import StyledText from './StyledText';
import Ionicons from '@react-native-vector-icons/ionicons'
import { useI18n } from '@/hooks/useI18n';


interface SearchHistoryItemProps {
    item: string;
    onPress: () => void;
    onGestureStart: () => void;
    onGestureEnd: () => void;
    onDelete: () => void;
    isLastItem?: boolean;
}

export function SearchHistoryItem({ item, onPress, onGestureStart, onGestureEnd, onDelete, isLastItem }: SearchHistoryItemProps) {
    const theme = useColorScheme() ?? 'light';
    const i18n = useI18n();
    const styles = makeStyles(theme as any);
    const [translateX] = useState(() => new Animated.Value(0));

    const panResponder = useMemo(() => {
        const gestureFlags = { isInDeleteRange: false, hapticTriggered: false };
        return PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderMove: (_, gestureState) => {
            if (gestureState.dx < 0) {
                translateX.setValue(gestureState.dx);
                onGestureStart();

                gestureFlags.isInDeleteRange = gestureState.dx < -200;

                if (gestureFlags.isInDeleteRange && !gestureFlags.hapticTriggered) {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    gestureFlags.hapticTriggered = true;
                } else if (!gestureFlags.isInDeleteRange) {
                    gestureFlags.hapticTriggered = false;
                }
            }
        },
        onPanResponderRelease: (_, gestureState) => {
            if (gestureState.dx < -50) {
                Animated.timing(translateX, {
                    toValue: -100,
                    duration: 200,
                    useNativeDriver: true,
                }).start();
            } else {
                Animated.timing(translateX, {
                    toValue: 0,
                    duration: 200,
                    useNativeDriver: true,
                }).start();
            }

            if (gestureFlags.isInDeleteRange) {
                onDelete();
                translateX.setValue(0);
            }

            onGestureEnd();
        },
        onPanResponderTerminate: () => {
            Animated.timing(translateX, {
                toValue: 0,
                duration: 200,
                useNativeDriver: true,
            }).start();
            onGestureEnd();
        },
    });
    }, [onDelete, onGestureEnd, onGestureStart, translateX]);

    return (
        <View
            style={{
                borderBottomWidth: isLastItem ? 0 : 0.5,
                borderBottomColor: Colors[theme]['border']}}>
                <Animated.View
                    {...panResponder.panHandlers}
                    style={{
                        flex: 1,
                        transform: [{ translateX: translateX }],
                    }}
                >
                    <Pressable
                        style={styles.searchHistoryItem}
                        onPress={() => {
                            onPress();
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={item}
                        testID={`search-history-item-${item}`}
                        accessibilityActions={[{ name: 'delete', label: i18n.t('remove') }]}
                        onAccessibilityAction={(event) => {
                            if (event.nativeEvent.actionName === 'delete') {
                                onDelete();
                            }
                        }}
                    >
                        <Ionicons
                            name="search-outline"
                            size={24}
                            color={theme === 'light' ? Colors.light.icon : Colors.dark.icon}
                        />
                        <StyledText style={styles.searchHistoryText}>{item}</StyledText>
                    </Pressable>
                    <TouchableOpacity
                        style={styles.deleteButton}
                        onPress={() => {
                            translateX.setValue(0);
                            onDelete();
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`${i18n.t('remove')} ${item}`}
                        testID={`search-history-delete-${item}`}
                    >
                        <Ionicons
                            name="trash-outline"
                            size={24}
                            color="white"
                        />
                    </TouchableOpacity>
                </Animated.View>
        </View>
    );
}

function makeStyles(theme: 'light' | 'dark') {
    return StyleSheet.create({
        searchHistoryItem: {
            padding: 6,
            borderRadius: 16,
            backgroundColor: Colors[theme]['background'],
            borderColor: Colors[theme]['text'],
            marginVertical: 10,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'flex-start',
            gap: 16,
        },
        searchHistoryText: {
            color: Colors[theme]['text'],
            fontSize: 18,
            fontWeight: 'light',
            textAlign: 'left',
            flex: 1,
        },
        deleteButton: {
          width: 380,
          height: "100%",
          backgroundColor: Colors[theme]['destructive'],
          justifyContent: "center",
          alignItems: 'flex-start',
          padding: 28,
          position: "absolute",
          right: -400,
        },
        deleteButtonText: {
          color: "white",
          fontWeight: "bold",
        },
    });
}