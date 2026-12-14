import { Colors } from '@/constants/Colors';
import { isIOS26DesignDisabled } from '@/constants/iosDesign';
import { router } from 'expo-router';
import { useColorScheme } from '@/hooks/useColorScheme';
import Ionicons from '@react-native-vector-icons/ionicons';
import { TouchableOpacity } from 'react-native';
import { useI18n } from '@/hooks/useI18n';

export default function ScripturePickerBackButton() {
    const theme = useColorScheme() ?? 'light';
    const i18n = useI18n();

    return (
        <TouchableOpacity
            hitSlop={10}
            onPress={() => router.back()}
            style={{ paddingHorizontal: 4 }}
            accessibilityRole="button"
            accessibilityLabel={i18n.t('back')}
            testID="scripture-picker-back-button"
        >
            <Ionicons
                name={isIOS26DesignDisabled() ? 'chevron-back' : 'chevron-back-outline'}
                size={24}
                color={Colors[theme].icon}
            />
        </TouchableOpacity>
    );
}
