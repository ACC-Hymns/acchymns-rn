jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

jest.mock('@react-native-vector-icons/ionicons', () => {
    const React = require('react');
    const { Text } = require('react-native');
    const Icon = ({ name }: { name: string }) => React.createElement(Text, null, name);
    return { __esModule: true, default: Icon };
});

import NoteButton from '@/components/NoteButton';
import type { Note } from '@/constants/assets';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Image, TouchableOpacity } from 'react-native';

describe('NoteButton', () => {
    it('shows the musical-notes icon for an empty note and calls onClick', async () => {
        const onClick = jest.fn();
        const view = await render(<NoteButton note={'' as Note} clef="none" onClick={onClick} />);

        expect(screen.getByText('musical-notes')).toBeTruthy();
        await fireEvent(screen.getByText('musical-notes'), 'click');
        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('renders an image for a real note', async () => {
        const onClick = jest.fn();
        const view = await render(<NoteButton note="C4" clef="bass" onClick={onClick} />);

        const image = view.container.queryAll((node) => node.type === 'Image')[0];
        expect(image).toBeTruthy();
        expect(screen.queryByText('musical-notes')).toBeNull();
        await fireEvent(image, 'click');
        expect(onClick).toHaveBeenCalledTimes(1);
    });
});
