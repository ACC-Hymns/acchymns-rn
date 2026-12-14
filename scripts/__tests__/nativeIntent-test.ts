import { redirectSystemPath } from '@/app/+native-intent';

describe('redirectSystemPath', () => {
    it('drops track player notification clicks', () => {
        expect(redirectSystemPath({
            path: 'trackplayer://notification.click',
            initial: false,
        })).toBe('');
    });

    it('normalizes an acchymns https link to a router path', () => {
        expect(redirectSystemPath({
            path: 'https://acchymns.app/display/GH/1?verse=2',
            initial: true,
        })).toBe('/display/GH/1?verse=2');
    });

    it('falls through to path normalization when url parsing fails', () => {
        expect(redirectSystemPath({
            path: 'http://example.com:abc',
            initial: false,
        })).toBe('http://example.com:abc');
    });
});
