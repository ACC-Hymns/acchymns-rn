import { BookSummary } from '@/constants/types';
import { File, Paths } from 'expo-file-system';
import { logSongLoad } from '@/scripts/songLoadLog';
import { resolveSongDocument } from '@/scripts/song-document';

jest.mock('@react-native-async-storage/async-storage', () =>
    require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-file-system', () => ({
    File: jest.fn(function file(_root: unknown, path: string) {
        return { uri: `file:///doc/${path}` };
    }),
    Paths: {
        document: { uri: 'file:///documents' },
    },
    Directory: jest.fn(),
}));

jest.mock('@/scripts/songLoadLog', () => ({
    logSongLoad: jest.fn(),
}));

function book(fileExtension: string): BookSummary {
    return {
        name: { short: 'GH', medium: 'Gospel Hymns', long: 'Gospel Hymns' },
        primaryColor: '#000000',
        secondaryColor: '#ffffff',
        fileExtension,
        addOn: false,
        indexAvailable: false,
    };
}

describe('resolveSongDocument', () => {
    beforeEach(() => {
        jest.mocked(File).mockClear();
        jest.mocked(logSongLoad).mockClear();
    });

    it.each([
        ['pdf', 'pdf', 'application/pdf'],
        ['png', 'image', 'image/png'],
        ['jpg', 'image', 'image/jpeg'],
        ['jpeg', 'image', 'image/jpeg'],
        ['gif', 'image', 'image/png'],
    ] as const)('resolves a %s song file', async (fileExtension, kind, mimeType) => {
        const document = await resolveSongDocument(book(fileExtension), '12');

        expect(File).toHaveBeenCalledWith(Paths.document, `Hymnals/GH/songs/12.${fileExtension}`);
        expect(document).toEqual({
            kind,
            fileUri: `file:///doc/Hymnals/GH/songs/12.${fileExtension}`,
            mimeType,
            fileExtension,
            songId: '12',
        });
        expect(logSongLoad).toHaveBeenCalledWith(
            'document: build file',
            expect.objectContaining({ bookId: 'GH', songId: '12', fileExtension }),
        );
    });
});
