import React from 'react';
import { TouchableOpacity, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';

import StyledText from '@/components/StyledText';
interface GradientButtonProps {
    title: string;
    onPress?: () => void;
    onLongPress?: () => void;
    primaryColor: string;
    secondaryColor: string;
    coverImageUrl?: string;
    testID?: string;
    accessibilityLabel?: string;
    accessibilityHint?: string;
}

const failedCoverUrls = new Set<string>();

const GradientButtonCoverImage: React.FC<{ coverImageUrl: string }> = ({
    coverImageUrl,
}) => {
    const [coverLoadFailed, setCoverLoadFailed] = React.useState(
        failedCoverUrls.has(coverImageUrl),
    );

    if (coverLoadFailed) {
        return null;
    }

    return (
        <Image
            source={coverImageUrl}
            accessible={false}
            style={styles.coverImage}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={180}
            onError={() => {
                failedCoverUrls.add(coverImageUrl);
                setCoverLoadFailed(true);
            }}
        />
    );
};

const GradientButton: React.FC<GradientButtonProps> = ({
    title,
    onPress,
    onLongPress,
    primaryColor,
    secondaryColor,
    coverImageUrl,
    testID,
    accessibilityLabel,
    accessibilityHint,
}) => {
    return (
            <TouchableOpacity
                onPress={() => {
                    onPress?.();
                }}
                onLongPress={onLongPress}
                style={styles.buttonContainer}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={accessibilityLabel ?? title}
                accessibilityHint={accessibilityHint}
                testID={testID}
                >
                <LinearGradient
                    colors={[primaryColor, secondaryColor]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.gradient}
                >
                    {coverImageUrl ? (
                        <GradientButtonCoverImage
                            key={coverImageUrl}
                            coverImageUrl={coverImageUrl}
                        />
                    ) : null}
                    <StyledText style={styles.buttonText}>{title}</StyledText>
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
        paddingVertical: 15,
        paddingHorizontal: 20,
        borderRadius: 16,
        alignItems: 'flex-start',
        justifyContent: 'center',
        height: 110,
        flex: 1,
        overflow: 'hidden',
    },
    coverImage: {
        position: 'absolute',
        right: 0,
        top: 16,
        width: 86,
        height: 125,
        opacity: 0.35,
        borderRadius: 4,
        transform: [{ rotate: '-15deg' }],
    },
    buttonText: {
        color: '#fff',
        fontSize: 23,
        fontFamily: 'Lato',
        fontWeight: 700,
    },
});

export default GradientButton;