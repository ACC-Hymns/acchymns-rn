import { type ReactNode } from 'react';
import { Platform, type StyleProp, type ViewStyle } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';

type Props = {
    children: ReactNode;
    style?: StyleProp<ViewStyle>;
};

/**
 * Android ignores `automaticallyAdjustKeyboardInsets`, so the list has to
 * shrink above the keyboard. iOS lists use that scroll-view prop instead.
 */
export default function AndroidKeyboardAvoidingView({ children, style }: Props) {
    if (Platform.OS !== 'android') {
        return children;
    }

    return (
        <KeyboardAvoidingView behavior="padding" automaticOffset style={[{ flex: 1 }, style]}>
            {children}
        </KeyboardAvoidingView>
    );
}
