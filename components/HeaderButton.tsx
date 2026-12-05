import { StyleProp, ViewStyle, PressableStateCallbackType, Pressable } from "react-native";

export const HeaderButton = (
    {
        onPress,
        style,
        children,
        accessibilityLabel,
        accessibilityHint,
        testID,
    }: {
        onPress?: () => void;
        style?: StyleProp<ViewStyle> | ((state: PressableStateCallbackType) => StyleProp<ViewStyle>);
        children: React.ReactNode;
        accessibilityLabel?: string;
        accessibilityHint?: string;
        testID?: string;
    }
) => {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
            accessibilityHint={accessibilityHint}
            testID={testID}
            style={Object.assign({}, {
                alignContent: 'center',
                justifyContent: 'center',
                flexDirection: 'row',
                alignItems: 'center',
                minWidth: 36,
                minHeight: 36,
                alignSelf: 'center',
            }, style)}>
            {children}
        </Pressable>
    );
}
