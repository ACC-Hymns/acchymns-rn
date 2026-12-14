import type { EcampDisplayState } from '@/scripts/ecampDisplay';

const zion: EcampDisplayState = {
    songNumber: '8',
    bookMedium: 'Zion',
    verses: [1],
};

function loadBanner() {
    jest.resetModules();
    return {
        ...require('../ecampBannerDismiss'),
        ...require('../ecampDisplay'),
    } as typeof import('../ecampBannerDismiss') & typeof import('../ecampDisplay');
}

describe('ecamp banner dismiss', () => {
    let api: ReturnType<typeof loadBanner>;

    beforeEach(() => {
        api = loadBanner();
    });

    it('starts with nothing dismissed', () => {
        expect(api.getDismissedEcampSongKey()).toBeNull();
        expect(api.isEcampBannerDismissedForDisplay(null)).toBe(false);
        expect(api.isEcampBannerDismissedForDisplay(zion)).toBe(false);
    });

    it('stores the song key and notifies subscribers', () => {
        const listener = jest.fn();
        api.subscribeEcampBannerDismiss(listener);
        listener.mockClear();

        api.dismissEcampBanner(zion);

        expect(api.getDismissedEcampSongKey()).toBe('8|Zion');
        expect(api.ecampDisplaySongKey(zion)).toBe('8|Zion');
        expect(listener).toHaveBeenCalledWith('8|Zion');
        expect(api.isEcampBannerDismissedForDisplay(zion)).toBe(true);
        expect(api.isEcampBannerDismissedForDisplay(null)).toBe(false);
        expect(api.isEcampBannerDismissedForDisplay({
            ...zion,
            songNumber: '9',
        })).toBe(false);
    });

    it('ignores a display whose song key is empty', () => {
        const listener = jest.fn();
        api.subscribeEcampBannerDismiss(listener);
        listener.mockClear();

        api.dismissEcampBanner(null as unknown as EcampDisplayState);

        expect(api.ecampDisplaySongKey(null)).toBe('');
        expect(api.getDismissedEcampSongKey()).toBeNull();
        expect(listener).not.toHaveBeenCalled();
    });

    it('calls a subscriber immediately and stops after unsubscribe', () => {
        const listener = jest.fn();
        const unsubscribe = api.subscribeEcampBannerDismiss(listener);

        expect(listener).toHaveBeenCalledTimes(1);
        expect(listener).toHaveBeenCalledWith(null);

        unsubscribe();
        api.dismissEcampBanner(zion);

        expect(listener).toHaveBeenCalledTimes(1);
    });

    it('leaves a dismissal in place when synced to the same song', () => {
        api.dismissEcampBanner(zion);
        const listener = jest.fn();
        api.subscribeEcampBannerDismiss(listener);
        listener.mockClear();

        api.syncEcampBannerDismissForSongKey('');
        expect(api.getDismissedEcampSongKey()).toBe('8|Zion');
        expect(listener).not.toHaveBeenCalled();

        api.syncEcampBannerDismissForSongKey('8|Zion');
        expect(api.getDismissedEcampSongKey()).toBe('8|Zion');
        expect(listener).not.toHaveBeenCalled();
    });

    it('clears a dismissal when the song key changes', () => {
        api.dismissEcampBanner(zion);
        const listener = jest.fn();
        api.subscribeEcampBannerDismiss(listener);
        listener.mockClear();

        api.syncEcampBannerDismissForSongKey('9|Zion');

        expect(api.getDismissedEcampSongKey()).toBeNull();
        expect(listener).toHaveBeenCalledTimes(1);
        expect(listener).toHaveBeenCalledWith(null);
    });
});
