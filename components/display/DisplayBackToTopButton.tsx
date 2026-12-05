import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';
import { Colors } from '@/constants/Colors';
import { Button, Host } from '@expo/ui/swift-ui';
import { accessibilityIdentifier, buttonBorderShape, buttonStyle, controlSize, labelStyle } from '@expo/ui/swift-ui/modifiers';
import { useI18n } from '@/hooks/useI18n';

export const BACK_TO_TOP_BUTTON_SIZE = 48;
export const BACK_TO_TOP_BUTTON_MARGIN_RIGHT = 20;
export const BACK_TO_TOP_BUTTON_MARGIN_BOTTOM = 24;

type DisplayBackToTopButtonProps = {
    visible: boolean;
    theme: 'light' | 'dark';
    bottom: number;
    isIOS: boolean;
    onPress: () => void;
};

export function DisplayBackToTopButton({
    visible,
    theme,
    bottom,
    isIOS,
    onPress,
}: DisplayBackToTopButtonProps) {
    const i18n = useI18n();
    if (!visible) return null;

    if (isIOS) {
        return (
            <Host style={[styles.container, { bottom }]}>
                <Button
                    label={i18n.t('backToTop')}
                    systemImage="chevron.up"
                    onPress={onPress}
                    modifiers={[
                        buttonStyle('glass'),
                        buttonBorderShape('circle'),
                        controlSize('large'),
                        labelStyle('iconOnly'),
                        accessibilityIdentifier('back-to-top-button'),
                    ]}
                />
            </Host>
        );
    }

    return (
        <View
            style={[styles.container, { bottom }]}
            pointerEvents="auto"
        >
            <TouchableOpacity
                style={[
                    styles.button,
                    { backgroundColor: Colors[theme].settingsButton },
                ]}
                onPress={onPress}
                activeOpacity={0.9}
                accessibilityRole="button"
                accessibilityLabel={i18n.t('backToTop')}
                testID="back-to-top-button"
            >
                <Ionicons name="chevron-up" size={22} color={Colors[theme].icon} />
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        right: BACK_TO_TOP_BUTTON_MARGIN_RIGHT,
        width: BACK_TO_TOP_BUTTON_SIZE,
        height: BACK_TO_TOP_BUTTON_SIZE,
        borderRadius: BACK_TO_TOP_BUTTON_SIZE / 2,
    },
    button: {
        width: BACK_TO_TOP_BUTTON_SIZE,
        height: BACK_TO_TOP_BUTTON_SIZE,
        borderRadius: BACK_TO_TOP_BUTTON_SIZE / 2,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 4,
        },
        shadowOpacity: 0.3,
        shadowRadius: 4.65,
        elevation: 8,
    },
});
