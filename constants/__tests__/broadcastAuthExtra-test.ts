import {
    ECAMP_CHURCH_ID,
    ECAMP_LOCAL_BROADCAST_TOKEN,
    getHymnSignHostForChurch,
    getHymnSignPortForChurch,
    isEcampHymnSignChurch,
    isLocalBroadcastToken,
} from '@/constants/broadcastAuth';

describe('isLocalBroadcastToken', () => {
    it('is true only for the local ecamp token', () => {
        expect(isLocalBroadcastToken(ECAMP_LOCAL_BROADCAST_TOKEN)).toBe(true);
        expect(isLocalBroadcastToken(null)).toBe(false);
        expect(isLocalBroadcastToken(undefined)).toBe(false);
        expect(isLocalBroadcastToken('other-token')).toBe(false);
    });
});

describe('isEcampHymnSignChurch', () => {
    it('is true only for ECAMP', () => {
        expect(isEcampHymnSignChurch(ECAMP_CHURCH_ID)).toBe(true);
        expect(isEcampHymnSignChurch('ECAMP')).toBe(true);
        expect(isEcampHymnSignChurch('OTHER')).toBe(false);
        expect(isEcampHymnSignChurch(null)).toBe(false);
        expect(isEcampHymnSignChurch(undefined)).toBe(false);
    });
});

describe('getHymnSignHostForChurch', () => {
    it('returns null for a non-ecamp church', () => {
        expect(getHymnSignHostForChurch('OTHER', 'hymns.local')).toBeNull();
    });

    it('returns the trimmed host for ecamp and null when the host is blank', () => {
        expect(getHymnSignHostForChurch(ECAMP_CHURCH_ID, '  hymns.local  ')).toBe('hymns.local');
        expect(getHymnSignHostForChurch(ECAMP_CHURCH_ID, '   ')).toBeNull();
        expect(getHymnSignHostForChurch(ECAMP_CHURCH_ID, '')).toBeNull();
        expect(getHymnSignHostForChurch(ECAMP_CHURCH_ID, null)).toBeNull();
        expect(getHymnSignHostForChurch(ECAMP_CHURCH_ID)).toBeNull();
    });
});

describe('getHymnSignPortForChurch', () => {
    it('returns a positive port and otherwise the default port 81', () => {
        expect(getHymnSignPortForChurch(8080)).toBe(8080);
        expect(getHymnSignPortForChurch(0)).toBe(81);
        expect(getHymnSignPortForChurch(null)).toBe(81);
        expect(getHymnSignPortForChurch(undefined)).toBe(81);
    });
});
