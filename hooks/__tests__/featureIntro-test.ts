import { renderHook } from '@testing-library/react-native';
import { FEATURE_INTRO_SLIDES } from '@/constants/featureIntro';
import {
    getCurrentAppVersion,
    shouldShowFeatureIntro,
    useFeatureIntroSlides,
} from '@/hooks/useFeatureIntro';

const mockApplicationState: { nativeApplicationVersion: string | null } = {
    nativeApplicationVersion: '5.4.3',
};

const mockConstantsState: { expoConfig: { version?: string } | undefined } = {
    expoConfig: { version: '1.2.3' },
};

jest.mock('expo-application', () => ({
    get nativeApplicationVersion() {
        return mockApplicationState.nativeApplicationVersion;
    },
}));

jest.mock('expo-constants', () => ({
    __esModule: true,
    default: {
        get expoConfig() {
            return mockConstantsState.expoConfig;
        },
    },
}));

describe('getCurrentAppVersion', () => {
    beforeEach(() => {
        mockApplicationState.nativeApplicationVersion = '5.4.3';
        mockConstantsState.expoConfig = { version: '1.2.3' };
    });

    it('prefers the native application version', () => {
        expect(getCurrentAppVersion()).toBe('5.4.3');
    });

    it('uses the expo config version when the native version is missing', () => {
        mockApplicationState.nativeApplicationVersion = null;
        expect(getCurrentAppVersion()).toBe('1.2.3');
    });

    it('returns 0 when neither version is available', () => {
        mockApplicationState.nativeApplicationVersion = null;
        mockConstantsState.expoConfig = undefined;
        expect(getCurrentAppVersion()).toBe('0');

        mockConstantsState.expoConfig = {};
        expect(getCurrentAppVersion()).toBe('0');
    });
});

describe('shouldShowFeatureIntro', () => {
    beforeEach(() => {
        mockApplicationState.nativeApplicationVersion = '5.4.3';
        mockConstantsState.expoConfig = { version: '1.2.3' };
    });

    it('is false when the seen version matches the current version', () => {
        expect(shouldShowFeatureIntro('5.4.3')).toBe(false);
    });

    it('stays hidden for a patch update of a release the user already saw', () => {
        mockApplicationState.nativeApplicationVersion = '5.0.1';
        expect(shouldShowFeatureIntro('5.0.0')).toBe(false);
        expect(shouldShowFeatureIntro('5.0.1')).toBe(false);
    });

    it('is true when the seen version is missing or from another minor release', () => {
        expect(shouldShowFeatureIntro(null)).toBe(true);
        expect(shouldShowFeatureIntro(undefined)).toBe(true);
        expect(shouldShowFeatureIntro('1.0.0')).toBe(true);
        expect(shouldShowFeatureIntro('5.3.9')).toBe(true);
    });
});

describe('useFeatureIntroSlides', () => {
    it('drops slides that require the discover flag until the flag is on', async () => {
        const discoverIds = FEATURE_INTRO_SLIDES
            .filter((slide) => slide.requiresDiscoverFlag)
            .map((slide) => slide.id);
        expect(discoverIds).toEqual(['discover']);

        const rendered = await renderHook(
            (discoverPageEnabled: boolean) => useFeatureIntroSlides(discoverPageEnabled),
            { initialProps: false },
        );

        expect(rendered.result.current.map((slide) => slide.id)).toEqual([
            'rewrite',
            'languages',
            'swipe',
            'hymnals',
            'camp',
        ]);

        await rendered.rerender(true);

        expect(rendered.result.current.map((slide) => slide.id)).toEqual([
            'rewrite',
            'languages',
            'swipe',
            'hymnals',
            'camp',
            'discover',
        ]);
    });
});
