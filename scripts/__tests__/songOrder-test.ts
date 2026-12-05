import { orderedSongNumbers } from '@/scripts/songOrder';

describe('orderedSongNumbers', () => {
    it('sorts plain numbers numerically', () => {
        expect(orderedSongNumbers(['10', '2', '1'])).toEqual(['1', '2', '10']);
    });

    it('keeps a trailing letter beside its number', () => {
        expect(orderedSongNumbers(['258b', '259', '258', '258a'])).toEqual(['258', '258a', '258b', '259']);
    });

    it('places letter-prefixed songs after the numbered ones, in numeric order', () => {
        expect(orderedSongNumbers(['d10', '256', 'd1', '249', 'd2', '247'])).toEqual([
            '247',
            '249',
            '256',
            'd1',
            'd2',
            'd10',
        ]);
    });

    it('sorts separate letter prefixes alphabetically', () => {
        expect(orderedSongNumbers(['e1', 'd2', 'a10', 'a2'])).toEqual(['a2', 'a10', 'd2', 'e1']);
    });
});
