import Constants from 'expo-constants';
import * as Application from 'expo-application';
import { useMemo } from 'react';
import { FEATURE_INTRO_SLIDES, FeatureIntroSlideConfig } from '@/constants/featureIntro';

export function getCurrentAppVersion(): string {
    return Application.nativeApplicationVersion
        ?? Constants.expoConfig?.version
        ?? '0';
}

/** Patch releases share one intro. 5.0.0 and 5.0.1 are the same release. */
function featureIntroReleaseKey(version: string): string {
    const [major = '0', minor = '0'] = version.split('.');
    return `${major}.${minor}`;
}

export function shouldShowFeatureIntro(seenVersion: string | null | undefined): boolean {
    if (!seenVersion) {
        return true;
    }
    return featureIntroReleaseKey(seenVersion) !== featureIntroReleaseKey(getCurrentAppVersion());
}

export function useFeatureIntroSlides(discoverPageEnabled: boolean): FeatureIntroSlideConfig[] {
    return useMemo(
        () => FEATURE_INTRO_SLIDES.filter(
            (slide) => !slide.requiresDiscoverFlag || discoverPageEnabled,
        ),
        [discoverPageEnabled],
    );
}
