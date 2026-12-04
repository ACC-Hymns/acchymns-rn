import { Platform } from 'react-native';
import {
    ECAMP_BANNER_ANDROID_TAB_EXTRA_GAP,
    ECAMP_BANNER_BACK_TO_TOP_GAP,
    ECAMP_BANNER_DISMISS_DRAG_THRESHOLD,
    ECAMP_BANNER_DISMISS_OFFSET,
    ECAMP_BANNER_DISMISS_VELOCITY_THRESHOLD,
    ECAMP_BANNER_ESTIMATED_HEIGHT,
    ECAMP_BANNER_GAP,
    ECAMP_BANNER_MEDIA_ACCESSORY_GAP,
    ECAMP_BANNER_SCROLL_CONTENT_GAP,
    TAB_BAR_HEIGHT,
    TAB_BAR_MEDIA_ACCESSORY_HEIGHT,
    getEcampBannerBackToTopBottom,
    getEcampBannerBottomInset,
    getEcampBannerScrollContentInset,
    isDiscoverRoute,
    isEcampBannerRoute,
    isMainTabRoute,
    isSettingsRoute,
} from '@/constants/ecampBanner';

const insets = { top: 0, right: 0, bottom: 10, left: 0 };
const originalOS = Platform.OS;

afterEach(() => {
    Platform.OS = originalOS;
});

describe('ecamp banner constants', () => {
    it('exports the tab and banner measurements', () => {
        expect(TAB_BAR_HEIGHT).toBe(49);
        expect(TAB_BAR_MEDIA_ACCESSORY_HEIGHT).toBe(52);
        expect(ECAMP_BANNER_GAP).toBe(12);
        expect(ECAMP_BANNER_ANDROID_TAB_EXTRA_GAP).toBe(20);
        expect(ECAMP_BANNER_MEDIA_ACCESSORY_GAP).toBe(0);
        expect(ECAMP_BANNER_ESTIMATED_HEIGHT).toBe(72);
        expect(ECAMP_BANNER_BACK_TO_TOP_GAP).toBe(8);
        expect(ECAMP_BANNER_DISMISS_DRAG_THRESHOLD).toBe(48);
        expect(ECAMP_BANNER_DISMISS_VELOCITY_THRESHOLD).toBe(600);
        expect(ECAMP_BANNER_DISMISS_OFFSET).toBe(120);
        expect(ECAMP_BANNER_SCROLL_CONTENT_GAP).toBe(12);
    });
});

describe('isSettingsRoute', () => {
    it('matches settings screens and ignores other paths', () => {
        const settings = [
            '/preferences',
            '/help',
            '/scripture_picker',
            '/broadcast_options',
            '/broadcast_song',
            '/broadcast_brightness',
            '/broadcast_bible',
            '/language',
            '/release_tag',
            '/broadcast',
        ];

        for (const path of settings) {
            expect(isSettingsRoute(path)).toBe(true);
        }

        expect(isSettingsRoute('/')).toBe(false);
        expect(isSettingsRoute('/display/GH/1')).toBe(false);
    });
});

describe('isDiscoverRoute', () => {
    it('matches the discover stack only', () => {
        expect(isDiscoverRoute('/discover')).toBe(true);
        expect(isDiscoverRoute('/discover/foo')).toBe(true);
        expect(isDiscoverRoute('/search')).toBe(false);
    });
});

describe('isEcampBannerRoute', () => {
    it('shows the banner on display and plain tabs', () => {
        expect(isEcampBannerRoute('/display/GH/1')).toBe(true);
        expect(isEcampBannerRoute('/')).toBe(true);
        expect(isEcampBannerRoute('/search')).toBe(true);
    });

    it('hides the banner on settings, discover, import, and feature intro', () => {
        expect(isEcampBannerRoute('/preferences')).toBe(false);
        expect(isEcampBannerRoute('/discover')).toBe(false);
        expect(isEcampBannerRoute('/hymnal_importer')).toBe(false);
        expect(isEcampBannerRoute('/feature-intro')).toBe(false);
    });
});

describe('isMainTabRoute', () => {
    it('is false for display and hymnal importer paths', () => {
        expect(isMainTabRoute('/display/GH/1')).toBe(false);
        expect(isMainTabRoute('/hymnal_importer')).toBe(false);
        expect(isMainTabRoute('/')).toBe(true);
        expect(isMainTabRoute('/search')).toBe(true);
        expect(isMainTabRoute('/preferences')).toBe(true);
    });
});

describe('getEcampBannerBottomInset', () => {
    it('uses the safe-area gap off a tab route', () => {
        expect(getEcampBannerBottomInset(insets, {
            isTabRoute: false,
            mediaAccessoryVisible: true,
        })).toBe(insets.bottom + ECAMP_BANNER_GAP);
    });

    it('adds the tab bar and an optional media accessory', () => {
        expect(getEcampBannerBottomInset(insets, {
            isTabRoute: true,
            mediaAccessoryVisible: false,
        })).toBe(insets.bottom + TAB_BAR_HEIGHT + ECAMP_BANNER_GAP);

        expect(getEcampBannerBottomInset(insets, {
            isTabRoute: true,
            mediaAccessoryVisible: true,
        })).toBe(
            insets.bottom
            + TAB_BAR_HEIGHT
            + ECAMP_BANNER_GAP
            + TAB_BAR_MEDIA_ACCESSORY_HEIGHT,
        );
    });

    it('adds the android tab gap on tab routes', () => {
        Platform.OS = 'android';

        expect(getEcampBannerBottomInset(insets, {
            isTabRoute: false,
            mediaAccessoryVisible: false,
        })).toBe(insets.bottom + ECAMP_BANNER_GAP);

        expect(getEcampBannerBottomInset(insets, {
            isTabRoute: true,
            mediaAccessoryVisible: false,
        })).toBe(
            insets.bottom
            + TAB_BAR_HEIGHT
            + ECAMP_BANNER_GAP
            + ECAMP_BANNER_ANDROID_TAB_EXTRA_GAP,
        );
    });
});

describe('getEcampBannerBackToTopBottom', () => {
    it('ignores defaultBottom and stacks the banner height and gap', () => {
        const expected = 20 + ECAMP_BANNER_ESTIMATED_HEIGHT + ECAMP_BANNER_BACK_TO_TOP_GAP;

        expect(getEcampBannerBackToTopBottom(20, 0)).toBe(expected);
        expect(getEcampBannerBackToTopBottom(20, 480)).toBe(expected);
    });
});

describe('getEcampBannerScrollContentInset', () => {
    it('returns the base inset when the banner is hidden or the device is landscape', () => {
        expect(getEcampBannerScrollContentInset(false, false, 5)).toBe(5);
        expect(getEcampBannerScrollContentInset(true, true, 5)).toBe(5);
        expect(getEcampBannerScrollContentInset(false, true)).toBe(0);
    });

    it('adds the banner height and gap in portrait when the banner is visible', () => {
        expect(getEcampBannerScrollContentInset(true, false, 5)).toBe(
            5 + ECAMP_BANNER_ESTIMATED_HEIGHT + ECAMP_BANNER_SCROLL_CONTENT_GAP,
        );
    });
});
