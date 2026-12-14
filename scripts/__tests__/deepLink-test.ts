import { pathFromDeepLink } from '@/scripts/deepLink';

describe('pathFromDeepLink', () => {
    it('returns an empty string unchanged', () => {
        expect(pathFromDeepLink('')).toBe('');
    });

    it('keeps router paths that start with a single slash', () => {
        expect(pathFromDeepLink('/display/GH/1')).toBe('/display/GH/1');
        expect(pathFromDeepLink('//display/GH/1')).toBe('//display/GH/1');
    });

    it('reads the pathname and query from an acchymns scheme url', () => {
        expect(pathFromDeepLink('acchymns://display/GH/1')).toBe('/GH/1');
        expect(pathFromDeepLink('acchymns://display/GH/1?verse=2')).toBe('/GH/1?verse=2');
        expect(pathFromDeepLink('acchymns://display')).toBe('/');
        expect(pathFromDeepLink('acchymns://display?verse=2')).toBe('/?verse=2');
    });

    it('maps acchymns web hosts onto a router path', () => {
        expect(pathFromDeepLink('https://acchymns.app/display/GH/1')).toBe('/display/GH/1');
        expect(pathFromDeepLink('https://acchymns.app/display/GH/1?verse=2')).toBe('/display/GH/1?verse=2');
        expect(pathFromDeepLink('https://www.acchymns.app/display/GH/1?verse=2')).toBe('/display/GH/1?verse=2');
    });

    it('uses the legacy slug after .app when the host is not acchymns', () => {
        expect(pathFromDeepLink('http://files.legacy.app/display/GH/1?verse=2')).toBe('/display/GH/1?verse=2');
        expect(pathFromDeepLink('http://files.legacy.app')).toBe('http://files.legacy.app');
    });

    it('returns a non-matching url unchanged', () => {
        const url = 'https://example.com/display/GH/1';
        expect(pathFromDeepLink(url)).toBe(url);
    });

    it('returns the original input when url parsing throws', () => {
        expect(pathFromDeepLink('https://[')).toBe('https://[');
        expect(pathFromDeepLink('acchymns://[')).toBe('acchymns://[');
    });
});
