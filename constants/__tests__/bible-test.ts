import {
    BIBLE_BOOKS,
    formatReference,
    getBookIndex,
    getVerseCount,
} from '@/constants/bible';

describe('BIBLE_BOOKS', () => {
    it('lists 66 books from Genesis through Revelation', () => {
        expect(BIBLE_BOOKS).toHaveLength(66);
        expect(BIBLE_BOOKS[0]?.name).toBe('Genesis');
        expect(BIBLE_BOOKS[65]?.name).toBe('Revelation');
    });
});

describe('getBookIndex', () => {
    it('returns the index of a known book and -1 otherwise', () => {
        expect(getBookIndex('Genesis')).toBe(0);
        expect(getBookIndex('Revelation')).toBe(65);
        expect(getBookIndex('Not A Book')).toBe(-1);
    });
});

describe('getVerseCount', () => {
    it('returns the verse count for a real chapter', () => {
        expect(getVerseCount('Genesis', 1)).toBe(31);
    });

    it('returns 0 for chapter 0, a chapter past the end, and an unknown book', () => {
        expect(getVerseCount('Genesis', 0)).toBe(0);
        expect(getVerseCount('Genesis', 51)).toBe(0);
        expect(getVerseCount('Not A Book', 1)).toBe(0);
    });
});

describe('formatReference', () => {
    it('formats a single verse, a chapter range, a cross-chapter range, and a cross-book range', () => {
        expect(formatReference('Genesis', 1, 1, 'Genesis', 1, 1)).toBe('Genesis 1:1');
        expect(formatReference('Genesis', 1, 1, 'Genesis', 1, 5)).toBe('Genesis 1:1-5');
        expect(formatReference('Genesis', 1, 31, 'Genesis', 2, 3)).toBe('Genesis 1:31-2:3');
        expect(formatReference('Genesis', 50, 26, 'Exodus', 1, 1)).toBe('Genesis 50:26 - Exodus 1:1');
    });
});
