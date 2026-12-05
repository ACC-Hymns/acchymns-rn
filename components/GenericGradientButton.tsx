import React from 'react';
import { StyleProp, StyleSheet, TouchableOpacity, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

interface GenericGradientButtonProps {
    onPress?: () => void;
    onLongPress?: () => void;
    primaryColor: string;
    secondaryColor: string;
    children?: React.ReactNode;
    style?: StyleProp<ViewStyle>;
    testID?: string;
    accessibilityLabel?: string;
    accessibilityHint?: string;
}

const GenericGradientButton: React.FC<GenericGradientButtonProps> = ({
    onPress,
    onLongPress,
    primaryColor,
    secondaryColor,
    style,
    children,
    testID,
    accessibilityLabel,
    accessibilityHint,
}) => {
    return (
            <TouchableOpacity
                onPress={() => {
                    // check press duration
                    onPress?.();
                }}
                onLongPress={onLongPress}
                style={[style, styles.buttonContainer]}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={accessibilityLabel}
                accessibilityHint={accessibilityHint}
                testID={testID}
            >
                <LinearGradient
                    colors={[primaryColor, secondaryColor]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[styles.gradient]}
                >
                    {children}
                </LinearGradient>
        </TouchableOpacity>
    );
};

const styles = StyleSheet.create({
    buttonContainer: {
        borderRadius: 16,
        justifyContent: 'center',
    },
    gradient: {
        borderRadius: 16,
        alignItems: 'flex-start',
        justifyContent: 'center',
        flex: 1
    },
    buttonText: {
        color: '#fff',
        fontSize: 23,
        fontWeight: '700',
    },
});

export default GenericGradientButton;