import React, { memo } from 'react';
import { Stack } from 'expo-router';
import { Colors } from '@/constants/Colors';
import { useDisplayMoreMenu } from '@/hooks/useDisplayMoreMenu';
import { logSongLoad } from '@/scripts/songLoadLog';

export type DisplayHeaderToolbarProps = {
    isHeaderVisible: boolean;
    theme: 'light' | 'dark';
    showMusicButton: boolean;
    hasBroadcasting: boolean;
    bookId: string;
    songId: string;
    onBack: () => void;
    onMusicPress: () => void;
    onBroadcast: () => void;
    onReportIssuePress: () => void;
};

export const DisplayHeaderToolbar = memo(function DisplayHeaderToolbar({
    isHeaderVisible,
    theme,
    showMusicButton,
    hasBroadcasting,
    bookId,
    songId,
    onBack,
    onMusicPress,
    onBroadcast,
    onReportIssuePress,
}: DisplayHeaderToolbarProps) {
    logSongLoad('toolbar: render', { bookId, songId, showMusicButton, isHeaderVisible });
    const iconColor = Colors[theme].icon;
    const hidden = !isHeaderVisible;
    const {
        i18n,
        toggleBookmark,
        shareSong,
        openReportIssueAfterMenuCloses,
        bookmarkLabel,
    } = useDisplayMoreMenu({ bookId, songId, onReportIssuePress });

    return (
        <>
            <Stack.Toolbar placement="left">
                <Stack.Toolbar.Button
                    icon="chevron.left"
                    accessibilityLabel={i18n.t('back')}
                    onPress={onBack}
                    hidden={hidden}
                    tintColor={iconColor}
                />
            </Stack.Toolbar>
            <Stack.Toolbar placement="right">
                <Stack.Toolbar.Button
                    icon="music.quarternote.3"
                    accessibilityLabel={i18n.t('sheetMusic')}
                    onPress={onMusicPress}
                    hidden={hidden || !showMusicButton}
                    tintColor={iconColor}
                />
                <Stack.Toolbar.Button
                    icon="dot.radiowaves.left.and.right"
                    accessibilityLabel={i18n.t('broadcast')}
                    onPress={onBroadcast}
                    hidden={hidden || !hasBroadcasting}
                    tintColor={iconColor}
                />
                <Stack.Toolbar.Menu
                    icon="ellipsis"
                    accessibilityLabel={i18n.t('moreOptions')}
                    hidden={hidden}
                    tintColor={iconColor}
                >
                    <Stack.Toolbar.MenuAction
                        icon="bookmark"
                        onPress={toggleBookmark}
                    >
                        {bookmarkLabel}
                    </Stack.Toolbar.MenuAction>
                    <Stack.Toolbar.MenuAction
                        icon="square.and.arrow.up"
                        onPress={shareSong}
                    >
                        {i18n.t('share')}
                    </Stack.Toolbar.MenuAction>
                    <Stack.Toolbar.MenuAction
                        icon="exclamationmark.bubble"
                        destructive
                        onPress={openReportIssueAfterMenuCloses}
                    >
                        {i18n.t('reportIssue')}
                    </Stack.Toolbar.MenuAction>
                </Stack.Toolbar.Menu>
            </Stack.Toolbar>
        </>
    );
});
