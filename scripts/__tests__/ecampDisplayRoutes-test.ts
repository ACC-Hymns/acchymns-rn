import { BookSummary } from '@/constants/types';
import {
    ecampDisplaySongKey,
    ecampDisplayStateKey,
    findBookForDisplayRecord,
    findSongNumberInList,
    isViewingEcampSong,
    normalizeSongNumber,
    parseDisplayRouteFromPathname,
} from '@/scripts/ecampDisplay';

const book: BookSummary = {
    name: { short: 'GH', medium: 'Gospel Hymns', long: 'Gospel Hymns' },
    primaryColor: '#000000',
    secondaryColor: '#ffffff',
    fileExtension: 'pdf',
    addOn: false,
    indexAvailable: false,
};

const display = {
    songNumber: '012',
    bookMedium: 'Gospel Hymns',
    verses: [1],
};

const songs = {
    '12': { title: 'Exact' },
    '7': { title: 'Seven' },
    alt: { number: '004', title: 'Four' },
};

describe('findSongNumberInList', () => {
    it('matches an exact key, a leading-zero key, an entry number, or nothing', () => {
        expect(findSongNumberInList(songs, '12')).toBe('12');
        expect(findSongNumberInList(songs, '007')).toBe('7');
        expect(findSongNumberInList(songs, '4')).toBe('alt');
        expect(findSongNumberInList(songs, '99')).toBeNull();
    });
});

describe('normalizeSongNumber', () => {
    it('strips leading zeros and keeps a lone zero', () => {
        expect(normalizeSongNumber('007')).toBe('7');
        expect(normalizeSongNumber('000')).toBe('0');
        expect(normalizeSongNumber('12')).toBe('12');
    });
});

describe('parseDisplayRouteFromPathname', () => {
    it('decodes the book and number or returns an empty route', () => {
        expect(parseDisplayRouteFromPathname('/library/display/Gospel%20Hymns/10%2F2?q=1#top')).toEqual({
            id: 'Gospel Hymns',
            number: '10/2',
        });
        expect(parseDisplayRouteFromPathname('/hymnals/GH/1')).toEqual({});
    });
});

describe('isViewingEcampSong', () => {
    it('is false without a display path, an id, a number, or a matching number', () => {
        expect(isViewingEcampSong('/hymnals/GH/12', {}, display, null)).toBe(false);
        expect(isViewingEcampSong('/display/', {}, display, null)).toBe(false);
        expect(isViewingEcampSong('/display/', { id: 'GH' }, display, null)).toBe(false);
        expect(isViewingEcampSong('/display/', { number: '12' }, display, null)).toBe(false);
        expect(isViewingEcampSong('/display/GH/99', {}, display, { bookId: 'GH', number: '99' })).toBe(false);
    });

    it('matches the song route book, the open book, or book data', () => {
        expect(isViewingEcampSong(
            '/display/GH/012',
            {},
            display,
            { bookId: 'GH', number: '012' },
        )).toBe(true);
        expect(isViewingEcampSong(
            '/display/GH/12',
            { id: ['ignored'], number: ['ignored'] },
            display,
            null,
            book,
        )).toBe(true);
        expect(isViewingEcampSong(
            '/display/GH/12',
            {},
            display,
            null,
            undefined,
            { GH: book },
        )).toBe(true);
        expect(isViewingEcampSong(
            '/display/OTHER/12',
            {},
            display,
            { bookId: 'GH', number: '12' },
            book,
            { GH: book },
        )).toBe(false);
    });
});

describe('display keys and blank book lookup', () => {
    it('returns no book for a blank name', () => {
        expect(findBookForDisplayRecord('', { GH: book })).toBeUndefined();
        expect(findBookForDisplayRecord('   ', { GH: book })).toBeUndefined();
    });

    it('builds a song key and an empty state key', () => {
        expect(ecampDisplaySongKey(null)).toBe('');
        expect(ecampDisplaySongKey(undefined)).toBe('');
        expect(ecampDisplaySongKey(display)).toBe('012|Gospel Hymns');
        expect(ecampDisplayStateKey(null)).toBe('');
        expect(ecampDisplayStateKey(undefined)).toBe('');
    });
});
