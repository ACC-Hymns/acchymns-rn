import { getKeypadColumns, getKeypadGridWidth } from '@/scripts/keypadGrid';

describe('getKeypadColumns', () => {
    it('uses the default item margin and horizontal padding', () => {
        expect(getKeypadColumns(390, { itemSize: 48 })).toBe(6);
    });

    it('clamps the column count to maxColumns', () => {
        expect(getKeypadColumns(390, { itemSize: 48, maxColumns: 4 })).toBe(4);
        expect(getKeypadColumns(390, { itemSize: 48, maxColumns: 10 })).toBe(6);
    });

    it('keeps at least one column when the screen is narrower than an item', () => {
        expect(getKeypadColumns(20, { itemSize: 48 })).toBe(1);
    });
});

describe('getKeypadGridWidth', () => {
    it('includes the default margin around every column', () => {
        expect(getKeypadGridWidth(4, 48)).toBe(240);
        expect(getKeypadGridWidth(4, 48, 0)).toBe(192);
    });
});
