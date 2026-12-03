import { BookSummary } from "@/constants/types";
import { HYMNAL_FOLDER } from "./hymnals";
import { File, Paths } from 'expo-file-system';
import { logSongLoad } from '@/scripts/songLoadLog';

export type SongDocumentKind = 'pdf' | 'image';

export type SongDocumentSource = {
    kind: SongDocumentKind;
    fileUri: string;
    mimeType: string;
    fileExtension: string;
    songId: string;
};

function mimeTypeForExtension(fileExtension: string): string {
    if (fileExtension === 'pdf') return 'application/pdf';
    if (fileExtension === 'png') return 'image/png';
    if (fileExtension === 'jpg' || fileExtension === 'jpeg') return 'image/jpeg';
    return 'image/png';
}

function songFile(bookData: BookSummary, songId: string): File {
    const fileExtension = bookData.fileExtension;
    const filePath = `${HYMNAL_FOLDER}/${bookData.name.short}/songs/${songId}.${fileExtension}`.replace(/\/\//g, '/');
    const normalizedFilePath = filePath.replace(/\\/g, '/').replace(/\/\//g, '/');
    return new File(Paths.document, normalizedFilePath);
}

export async function resolveSongDocument(
    bookData: BookSummary,
    songId: string,
): Promise<SongDocumentSource> {
    const fileExtension = bookData.fileExtension;
    logSongLoad('document: build file', {
        bookId: bookData.name.short,
        songId,
        fileExtension,
    });
    const file = songFile(bookData, songId);
    logSongLoad('document: file constructed', {
        bookId: bookData.name.short,
        songId,
    });
    const fileUri = file.uri;
    const kind = fileExtension === 'pdf' ? 'pdf' : 'image';
    logSongLoad('document: uri ready', {
        bookId: bookData.name.short,
        songId,
        kind,
        fileUri,
    });
    return {
        kind,
        fileUri,
        mimeType: mimeTypeForExtension(fileExtension),
        fileExtension,
        songId,
    };
}
