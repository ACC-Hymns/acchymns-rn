import { Reading } from '@/constants/bible';
import {
    formatScriptureSelection,
    getScriptureReference,
    selectionToReading,
    setScriptureReference,
    subscribeScriptureReferences,
} from '@/constants/scripturePicker';
import { openScripturePicker } from '@/constants/scripturePickerNavigation';
import React, { useSyncExternalStore } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { useColorScheme } from '@/hooks/useColorScheme';
import StyledText from './StyledText';
import { makeScripturePickerStyles } from './scripturePicker/scripturePickerStyles';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useI18n } from '@/hooks/useI18n';

export type { ScriptureSelection } from '@/constants/scripturePicker';

interface ScripturePickerProps {
    pickerIndex: number;
    send: (input: Reading) => void;
}

export default function ScripturePicker({ pickerIndex, send }: ScripturePickerProps) {
    const theme = useColorScheme() ?? 'light';
    const styles = makeScripturePickerStyles(theme);
    const selection = useSyncExternalStore(
        (onStoreChange) => subscribeScriptureReferences(() => onStoreChange()),
        () => getScriptureReference(pickerIndex) ?? null,
        () => null,
    );
    const i18n = useI18n();

    return (
        <View style={styles.triggerContainer}>
            <View style={styles.triggerRow}>
                <TouchableOpacity
                    style={styles.triggerInput}
                    onPress={() => openScripturePicker(pickerIndex, selection)}
                    accessibilityRole="button"
                    testID={`scripture-picker-trigger-${pickerIndex}`}
                >
                    <StyledText style={styles.triggerInputText}>
                        {formatScriptureSelection(selection)}
                    </StyledText>
                </TouchableOpacity>
                {selection?.rangeStart != null && (
                    <View style={styles.actionButtonGroup}>
                        <TouchableOpacity
                            style={styles.clearButton}
                            accessibilityRole="button"
                            accessibilityLabel={i18n.t('clear')}
                            testID={`scripture-picker-clear-${pickerIndex}`}
                            onPress={() => setScriptureReference(pickerIndex, null)}
                        >
                            <Ionicons name="trash-outline" size={18} color="white" />
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.sendButton}
                            accessibilityRole="button"
                            accessibilityLabel={i18n.t('send')}
                            testID={`scripture-picker-send-${pickerIndex}`}
                            onPress={() => send(selectionToReading(selection))}
                        >
                            <Ionicons name="send" size={18} color="white" />
                            <StyledText style={styles.actionButtonLabel}>{i18n.t('send')}</StyledText>
                        </TouchableOpacity>
                    </View>
                )}
            </View>
        </View>
    );
}
