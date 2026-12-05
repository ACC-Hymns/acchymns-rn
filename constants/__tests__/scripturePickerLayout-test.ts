import {
    NEW_TESTAMENT_BOOKS,
    OLD_TESTAMENT_BOOKS,
    SCRIPTURE_PICKER_HORIZONTAL_PADDING,
    SCRIPTURE_PICKER_TILE_MARGIN,
    chunkIntoRows,
    findBookByName,
    getBookColumns,
    getChapterColumns,
    getTileWidth,
} from '@/constants/scripturePickerLayout';

describe('findBookByName', () => {
    it('returns the matching book and undefined when the name is missing', () => {
        expect(findBookByName('Genesis')?.name).toBe('Genesis');
        expect(findBookByName('Not A Book')).toBeUndefined();
    });
});

describe('testament lists', () => {
    it('splits the 39 Old Testament books from Matthew onward', () => {
        expect(OLD_TESTAMENT_BOOKS).toHaveLength(39);
        expect(OLD_TESTAMENT_BOOKS[0]?.name).toBe('Genesis');
        expect(OLD_TESTAMENT_BOOKS[38]?.name).toBe('Malachi');
        expect(NEW_TESTAMENT_BOOKS[0]?.name).toBe('Matthew');
    });
});

describe('picker columns', () => {
    it('returns a positive column count for a phone and a wide screen', () => {
        for (const width of [390, 1200]) {
            const bookColumns = getBookColumns(width);
            const chapterColumns = getChapterColumns(width);

            expect(Number.isInteger(bookColumns)).toBe(true);
            expect(bookColumns).toBeGreaterThan(0);
            expect(Number.isInteger(chapterColumns)).toBe(true);
            expect(chapterColumns).toBeGreaterThan(0);
        }

        expect(getBookColumns(1200)).toBeGreaterThan(getBookColumns(390));
        expect(getChapterColumns(1200)).toBeGreaterThan(getChapterColumns(390));
    });
});

describe('getTileWidth', () => {
    it('divides the width that remains after padding and tile margins', () => {
        const screenWidth = 390;
        const columns = getBookColumns(screenWidth);
        const availableWidth = screenWidth - SCRIPTURE_PICKER_HORIZONTAL_PADDING;
        const expected = (availableWidth - columns * SCRIPTURE_PICKER_TILE_MARGIN * 2) / columns;

        expect(getTileWidth(screenWidth, columns)).toBe(expected);
        expect(getTileWidth(screenWidth, columns)).toBeGreaterThan(0);
    });
});

describe('chunkIntoRows', () => {
    it('splits items into rows and keeps a short final row', () => {
        expect(chunkIntoRows([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    });

    it('returns one row when the column count is larger than the list', () => {
        expect(chunkIntoRows(['a', 'b', 'c'], 10)).toEqual([['a', 'b', 'c']]);
    });
});
