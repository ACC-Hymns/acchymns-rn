jest.mock('expo-localization', () => ({
    getLocales: () => [{ languageCode: 'en' }],
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
}));

jest.mock('expo-router', () => {
    const push = jest.fn();
    return {
        router: { push, back: jest.fn(), replace: jest.fn() },
        usePathname: () => '/',
        useLocalSearchParams: () => ({}),
        useRouter: () => ({ push }),
        __router: { push },
    };
});

jest.mock('@react-native-vector-icons/ionicons', () => {
    const React = require('react');
    const { Text } = require('react-native');
    const Icon = ({ name }: { name: string }) => React.createElement(Text, null, name);
    return { __esModule: true, default: Icon };
});

import ScripturePicker from '@/components/ScripturePicker';
import { initScriptureReferences, type ScriptureSelection } from '@/constants/scripturePicker';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as expoRouter from 'expo-router';

const push = (expoRouter as any).__router.push as jest.Mock;

const john: ScriptureSelection = {
    bookName: 'John',
    chapter: 3,
    rangeStart: 16,
    rangeEnd: 17,
};

describe('ScripturePicker', () => {
    beforeEach(() => {
        initScriptureReferences([null, null, null, null, null]);
        push.mockClear();
    });

    it('opens the picker when nothing is selected', async () => {
        await render(<ScripturePicker pickerIndex={0} send={jest.fn()} />);

        await fireEvent(screen.getByText('Select Passage'), 'click');
        expect(push).toHaveBeenCalled();
    });

    it('clears a selection and sends the reading', async () => {
        initScriptureReferences([john, null, null, null, null]);
        const send = jest.fn();
        await render(<ScripturePicker pickerIndex={0} send={send} />);

        expect(screen.getByText('John 3:16-17')).toBeTruthy();
        await fireEvent(screen.getByText('trash-outline'), 'click');
        expect(screen.getByText('Select Passage')).toBeTruthy();

        await act(async () => {
            initScriptureReferences([john, null, null, null, null]);
        });
        expect(screen.getByText('John 3:16-17')).toBeTruthy();
        await fireEvent(screen.getByText('Send'), 'click');
        expect(send).toHaveBeenCalledWith({
            book: 'John',
            chapter_start: '3',
            chapter_end: '3',
            verse_start: '16',
            verse_end: '17',
        });
    });
});
