jest.mock('@react-native-async-storage/async-storage', () =>
    require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

import type { ScriptureSelection } from '@/constants/scripturePicker';

type ScripturePickerModule = typeof import('@/constants/scripturePicker');

type AsyncStorageMock = {
    getItem: jest.Mock;
    setItem: jest.Mock;
};

const validSelection: ScriptureSelection = {
    bookName: 'Genesis',
    chapter: 1,
    rangeStart: 1,
    rangeEnd: 3,
};

let picker: ScripturePickerModule;
let asyncStorage: AsyncStorageMock;

function loadAsyncStorage(): AsyncStorageMock {
    const loaded = require('@react-native-async-storage/async-storage');
    return loaded.default?.setItem ? loaded.default : loaded;
}

beforeEach(() => {
    jest.resetModules();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    asyncStorage = loadAsyncStorage();
    picker = require('@/constants/scripturePicker');
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe('parseStoredReferences', () => {
    it('returns five empty slots for null, invalid JSON, and a non-array', () => {
        const empty = [null, null, null, null, null];

        expect(picker.parseStoredReferences(null)).toEqual(empty);
        expect(picker.parseStoredReferences('{')).toEqual(empty);
        expect(picker.parseStoredReferences(JSON.stringify({ bookName: 'Genesis' }))).toEqual(empty);
    });

    it('drops malformed items and keeps a valid item, including a null range end', () => {
        const raw = JSON.stringify([
            validSelection,
            { bookName: 'Genesis', chapter: '1', rangeStart: 1, rangeEnd: 2 },
            null,
            { bookName: 'John', chapter: 3, rangeStart: 16, rangeEnd: null },
            { bookName: 'Romans', chapter: 8, rangeStart: 1, rangeEnd: '2' },
        ]);

        expect(picker.parseStoredReferences(raw)).toEqual([
            validSelection,
            null,
            null,
            { bookName: 'John', chapter: 3, rangeStart: 16, rangeEnd: null },
            null,
        ]);
    });

    it('ignores items past the fifth slot', () => {
        const genesis = { ...validSelection, bookName: 'Genesis' };
        const exodus = { ...validSelection, bookName: 'Exodus' };
        const parsed = picker.parseStoredReferences(JSON.stringify([
            genesis,
            genesis,
            genesis,
            genesis,
            genesis,
            exodus,
        ]));

        expect(parsed).toHaveLength(5);
        expect(parsed.every((item) => item?.bookName === 'Genesis')).toBe(true);
    });
});

describe('scripture reference store', () => {
    it('returns null for an index outside the five slots', () => {
        expect(picker.getScriptureReference(5)).toBeNull();
        expect(picker.getScriptureReference(-1)).toBeNull();
    });

    it('notifies subscribers and writes the references as JSON', async () => {
        const listener = jest.fn();
        const unsubscribe = picker.subscribeScriptureReferences(listener);

        expect(listener).toHaveBeenCalledTimes(1);
        expect(listener).toHaveBeenCalledWith(picker.getScriptureReferences());

        picker.setScriptureReference(0, validSelection);
        await Promise.resolve();

        expect(picker.getScriptureReference(0)).toEqual(validSelection);
        expect(listener).toHaveBeenCalledTimes(2);
        expect(listener.mock.calls[1][0][0]).toEqual(validSelection);
        expect(asyncStorage.setItem).toHaveBeenCalledWith(
            picker.BIBLE_REFERENCES_KEY,
            JSON.stringify([validSelection, null, null, null, null]),
        );

        unsubscribe();
        picker.setScriptureReference(1, validSelection);

        expect(listener).toHaveBeenCalledTimes(2);
    });

    it('logs when saving references is rejected', async () => {
        const error = new Error('disk full');
        asyncStorage.setItem.mockRejectedValueOnce(error);

        picker.setScriptureReference(0, validSelection);
        await Promise.resolve();

        expect(console.error).toHaveBeenCalledWith('Error saving bible references:', error);
    });
});

describe('ensureScriptureReferencesLoaded', () => {
    it('reads storage once and then reuses the loaded references', async () => {
        const stored = [validSelection, null, null, null, null];
        asyncStorage.getItem.mockResolvedValueOnce(JSON.stringify(stored));

        await picker.ensureScriptureReferencesLoaded();
        await picker.ensureScriptureReferencesLoaded();

        expect(asyncStorage.getItem).toHaveBeenCalledTimes(1);
        expect(asyncStorage.getItem).toHaveBeenCalledWith(picker.BIBLE_REFERENCES_KEY);
        expect(picker.getScriptureReference(0)).toEqual(validSelection);
    });

    it('logs a storage read failure and initializes empty references', async () => {
        const error = new Error('read failed');
        asyncStorage.getItem.mockImplementationOnce(() => {
            throw error;
        });

        const loaded = await picker.ensureScriptureReferencesLoaded();

        expect(console.error).toHaveBeenCalledWith('Error loading bible references:', error);
        expect(loaded).toEqual([null, null, null, null, null]);
        expect(picker.getScriptureReferences()).toEqual([null, null, null, null, null]);
    });
});

describe('selectionToReading', () => {
    it('maps a selection with and without a range end', () => {
        expect(picker.selectionToReading(validSelection)).toEqual({
            book: 'Genesis',
            chapter_start: '1',
            chapter_end: '1',
            verse_start: '1',
            verse_end: '3',
        });

        expect(picker.selectionToReading({
            ...validSelection,
            rangeEnd: null,
        })).toEqual({
            book: 'Genesis',
            chapter_start: '1',
            chapter_end: '1',
            verse_start: '1',
            verse_end: undefined,
        });

        expect(picker.selectionToReading({
            ...validSelection,
            rangeEnd: 0,
        }).verse_end).toBe('0');
    });
});

describe('formatScriptureSelection', () => {
    it('labels an empty selection', () => {
        expect(picker.formatScriptureSelection(null)).toBe('Select Passage');
        expect(picker.formatScriptureSelection(undefined)).toBe('Select Passage');
    });

    it('formats a range, a start verse, and a start verse of 0', () => {
        expect(picker.formatScriptureSelection(validSelection)).toBe('Genesis 1:1-3');
        expect(picker.formatScriptureSelection({
            ...validSelection,
            rangeEnd: null,
        })).toBe('Genesis 1:1');
        expect(picker.formatScriptureSelection({
            ...validSelection,
            rangeStart: 0,
            rangeEnd: null,
        })).toBe('Genesis 1:0');
    });

    it('formats a chapter when the range start is missing, and the book when the chapter is 0', () => {
        expect(picker.formatScriptureSelection({
            bookName: 'Genesis',
            chapter: 1,
            rangeStart: null,
            rangeEnd: null,
        } as unknown as ScriptureSelection)).toBe('Genesis 1');

        expect(picker.formatScriptureSelection({
            bookName: 'Genesis',
            chapter: 0,
            rangeStart: null,
            rangeEnd: null,
        } as unknown as ScriptureSelection)).toBe('Genesis');
    });
});

describe('parsePickerIndex', () => {
    it('parses a string, a string array, and a numeric string', () => {
        expect(picker.parsePickerIndex('4')).toBe(4);
        expect(picker.parsePickerIndex(['2', '9'])).toBe(2);
        expect(picker.parsePickerIndex('15')).toBe(15);
    });

    it('returns 0 for undefined and non-numeric values', () => {
        expect(picker.parsePickerIndex(undefined)).toBe(0);
        expect(picker.parsePickerIndex('abc')).toBe(0);
        expect(picker.parsePickerIndex(['nope'])).toBe(0);
    });
});
