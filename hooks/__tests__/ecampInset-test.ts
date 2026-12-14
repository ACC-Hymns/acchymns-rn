import { useWindowDimensions } from 'react-native';
import { renderHook } from '@testing-library/react-native';
import {
    ECAMP_BANNER_ESTIMATED_HEIGHT,
    ECAMP_BANNER_SCROLL_CONTENT_GAP,
} from '@/constants/ecampBanner';
import { useEcampBannerScrollContentInset } from '@/hooks/useEcampBannerScrollContentInset';

const mockUseEcampDisplayState = jest.fn(() => ({
    display: { songNumber: '1', bookMedium: 'Gospel Hymns', verses: [1] },
    hidden: false,
}));

jest.mock('@/hooks/useEcampDisplayState', () => ({
    useEcampDisplayState: () => mockUseEcampDisplayState(),
}));

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
    __esModule: true,
    default: jest.fn(() => ({
        width: 390,
        height: 844,
        scale: 2,
        fontScale: 1,
    })),
}));

const mockedDimensions = jest.mocked(useWindowDimensions);
const bannerInset = ECAMP_BANNER_ESTIMATED_HEIGHT + ECAMP_BANNER_SCROLL_CONTENT_GAP;

describe('useEcampBannerScrollContentInset', () => {
    beforeEach(() => {
        mockUseEcampDisplayState.mockReturnValue({
            display: { songNumber: '1', bookMedium: 'Gospel Hymns', verses: [1] },
            hidden: false,
        });
        mockedDimensions.mockReturnValue({
            width: 390,
            height: 844,
            scale: 2,
            fontScale: 1,
        });
    });

    it('adds the banner height and gap in portrait when the banner is visible', async () => {
        expect(ECAMP_BANNER_ESTIMATED_HEIGHT).toBe(72);
        expect(ECAMP_BANNER_SCROLL_CONTENT_GAP).toBe(12);

        const rendered = await renderHook(() => useEcampBannerScrollContentInset());
        expect(rendered.result.current).toBe(bannerInset);

        const withBase = await renderHook(() => useEcampBannerScrollContentInset(20));
        expect(withBase.result.current).toBe(20 + bannerInset);

        mockedDimensions.mockReturnValue({
            width: 400,
            height: 400,
            scale: 2,
            fontScale: 1,
        });
        const square = await renderHook(() => useEcampBannerScrollContentInset(0));
        expect(square.result.current).toBe(bannerInset);
    });

    it('returns the base inset when the banner is hidden or the window is landscape', async () => {
        mockUseEcampDisplayState.mockReturnValue({
            display: { songNumber: '1', bookMedium: 'Gospel Hymns', verses: [1] },
            hidden: true,
        });
        const hidden = await renderHook(() => useEcampBannerScrollContentInset(15));
        expect(hidden.result.current).toBe(15);

        mockUseEcampDisplayState.mockReturnValue({
            display: null as never,
            hidden: false,
        });
        const missing = await renderHook(() => useEcampBannerScrollContentInset(8));
        expect(missing.result.current).toBe(8);

        mockUseEcampDisplayState.mockReturnValue({
            display: { songNumber: '1', bookMedium: 'Gospel Hymns', verses: [1] },
            hidden: false,
        });
        mockedDimensions.mockReturnValue({
            width: 800,
            height: 400,
            scale: 2,
            fontScale: 1,
        });
        const landscape = await renderHook(() => useEcampBannerScrollContentInset(15));
        expect(landscape.result.current).toBe(15);
    });
});
