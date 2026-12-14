jest.mock('@react-native-async-storage/async-storage', () =>
    require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-router', () => ({
    __esModule: true,
    router: {
        push: jest.fn(),
    },
}));

import { router } from 'expo-router';
import { openScripturePicker } from '@/constants/scripturePickerNavigation';
import type { ScriptureSelection } from '@/constants/scripturePicker';

const push = router.push as jest.Mock;

const PICKER_ROOT = '/(main)/(tabs)/(settings)/scripture_picker';
const PICKER_BOOK = '/(main)/(tabs)/(settings)/scripture_picker/[book]';
const PICKER_CHAPTER = '/(main)/(tabs)/(settings)/scripture_picker/[book]/[chapter]';

const selection: ScriptureSelection = {
    bookName: 'John',
    chapter: 3,
    rangeStart: 16,
    rangeEnd: 17,
};

beforeEach(() => {
    push.mockClear();
});

describe('openScripturePicker', () => {
    it('pushes the root, book, and chapter when a range start is set', () => {
        openScripturePicker(2, selection);

        expect(push).toHaveBeenNthCalledWith(1, {
            pathname: PICKER_ROOT,
            params: { index: '2' },
        });
        expect(push).toHaveBeenNthCalledWith(2, {
            pathname: PICKER_BOOK,
            params: { book: 'John', index: '2' },
        });
        expect(push).toHaveBeenNthCalledWith(3, {
            pathname: PICKER_CHAPTER,
            params: { book: 'John', chapter: '3', index: '2' },
        });
        expect(push).toHaveBeenCalledTimes(3);
    });

    it('pushes the root and book when the book is set and the range start is null or undefined', () => {
        openScripturePicker(1, {
            ...selection,
            rangeStart: null,
        } as unknown as ScriptureSelection);

        expect(push).toHaveBeenNthCalledWith(1, {
            pathname: PICKER_ROOT,
            params: { index: '1' },
        });
        expect(push).toHaveBeenNthCalledWith(2, {
            pathname: PICKER_BOOK,
            params: { book: 'John', index: '1' },
        });
        expect(push).toHaveBeenCalledTimes(2);

        push.mockClear();
        openScripturePicker(1, {
            bookName: 'John',
            chapter: 3,
            rangeEnd: null,
        } as ScriptureSelection);

        expect(push).toHaveBeenNthCalledWith(1, {
            pathname: PICKER_ROOT,
            params: { index: '1' },
        });
        expect(push).toHaveBeenNthCalledWith(2, {
            pathname: PICKER_BOOK,
            params: { book: 'John', index: '1' },
        });
        expect(push).toHaveBeenCalledTimes(2);
    });

    it('pushes the root only when the selection is null', () => {
        openScripturePicker(0, null);

        expect(push).toHaveBeenCalledTimes(1);
        expect(push).toHaveBeenCalledWith({
            pathname: PICKER_ROOT,
            params: { index: '0' },
        });
    });
});
