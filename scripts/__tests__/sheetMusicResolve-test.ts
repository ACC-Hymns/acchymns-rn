import { sha256 } from 'js-sha256';
import type { SongDocumentSource } from '@/scripts/song-document';
import { logSongLoad } from '@/scripts/songLoadLog';
import { resolveSheetMusicPdf } from '@/scripts/sheetMusicPdf';

const PNG_1X1 = Uint8Array.from(Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
));

type MockRecord = {
    exists: boolean;
    text: string;
    bytes: Uint8Array;
    info: { size?: number; modificationTime?: number | null };
    bytesError?: Error;
    textError?: Error;
};

type SheetFs = {
    records: Map<string, MockRecord>;
    constructed: string[];
};

jest.mock('@/scripts/songLoadLog', () => ({
    logSongLoad: jest.fn(),
}));

jest.mock('expo-file-system', () => {
    const records = new Map<string, MockRecord>();
    const constructed: string[] = [];
    (globalThis as typeof globalThis & { __sheetFs?: SheetFs }).__sheetFs = { records, constructed };

    function blank(): MockRecord {
        return {
            exists: false,
            text: '',
            bytes: new Uint8Array(),
            info: { size: 0, modificationTime: null },
        };
    }

    function recordFor(uri: string): MockRecord {
        const current = records.get(uri);
        if (current) {
            return current;
        }
        const created = blank();
        records.set(uri, created);
        return created;
    }

    class Directory {
        uri: string;

        constructor(parent: { uri: string }, name: string) {
            this.uri = `${parent.uri}/${name}`;
        }

        create() {
            return undefined;
        }
    }

    class File {
        uri: string;

        constructor(first: { uri: string } | string, name?: string) {
            this.uri = typeof first === 'string' ? first : `${first.uri}/${name}`;
            constructed.push(this.uri);
            recordFor(this.uri);
        }

        get exists() {
            return recordFor(this.uri).exists;
        }

        info() {
            return recordFor(this.uri).info;
        }

        async text() {
            const record = recordFor(this.uri);
            if (record.textError) {
                throw record.textError;
            }
            return record.text;
        }

        async bytes() {
            const record = recordFor(this.uri);
            if (record.bytesError) {
                throw record.bytesError;
            }
            return record.bytes;
        }

        create() {
            recordFor(this.uri).exists = true;
        }

        async write(data: Uint8Array | string) {
            const record = recordFor(this.uri);
            if (typeof data === 'string') {
                record.text = data;
            } else {
                record.bytes = data;
            }
        }
    }

    return {
        Directory,
        File,
        Paths: {
            cache: { uri: 'file:///cache' },
            document: { uri: 'file:///documents' },
        },
    };
});

function sheetFs(): SheetFs {
    return (globalThis as typeof globalThis & { __sheetFs: SheetFs }).__sheetFs;
}

function seed(uri: string, record: Partial<MockRecord>) {
    const current = sheetFs().records.get(uri) ?? {
        exists: false,
        text: '',
        bytes: new Uint8Array(),
        info: { size: 0, modificationTime: null },
    };
    sheetFs().records.set(uri, { ...current, ...record });
}

const image: SongDocumentSource = {
    kind: 'image',
    fileUri: 'file:///documents/Hymnals/GH/songs/12.png',
    mimeType: 'image/png',
    fileExtension: 'png',
    songId: '12',
};

const cacheId = sha256(image.fileUri);
const pdfUri = `file:///cache/sheet-music-pdf/${cacheId}.pdf`;
const metaUri = `file:///cache/sheet-music-pdf/${cacheId}.json`;

describe('resolveSheetMusicPdf', () => {
    beforeEach(() => {
        sheetFs().records.clear();
        sheetFs().constructed.length = 0;
        jest.mocked(logSongLoad).mockClear();
        jest.spyOn(console, 'log').mockImplementation(() => undefined);
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('returns the source file for a pdf', async () => {
        const source: SongDocumentSource = {
            ...image,
            kind: 'pdf',
            fileUri: 'file:///documents/Hymnals/GH/songs/12.pdf',
            mimeType: 'application/pdf',
            fileExtension: 'pdf',
        };

        await expect(resolveSheetMusicPdf(source)).resolves.toEqual({
            uri: source.fileUri,
            cache: 'source',
            durationMs: expect.any(Number),
        });
        expect(sheetFs().constructed).toEqual([]);
        expect(logSongLoad).toHaveBeenCalledWith(
            'pdf: use source file',
            expect.objectContaining({ songId: '12', fileUri: source.fileUri }),
        );
    });

    it('returns a fresh cached pdf without reading the image', async () => {
        seed(image.fileUri, {
            exists: true,
            info: { size: 1200, modificationTime: 50 },
            bytesError: new Error('should not read image bytes'),
        });
        seed(metaUri, {
            exists: true,
            text: JSON.stringify({
                sourceSize: 1200,
                sourceModificationTime: 50,
                version: 2,
            }),
        });
        seed(pdfUri, { exists: true });

        await expect(resolveSheetMusicPdf(image)).resolves.toEqual({
            uri: pdfUri,
            cache: 'hit',
            durationMs: expect.any(Number),
        });
        expect(logSongLoad).toHaveBeenCalledWith(
            'pdf: cache hit',
            expect.objectContaining({ songId: '12', uri: pdfUri }),
        );
    });

    it('builds and stores a pdf when the cache is missing', async () => {
        seed(image.fileUri, {
            exists: true,
            bytes: PNG_1X1,
            info: { size: 1200, modificationTime: 50 },
        });

        const result = await resolveSheetMusicPdf(image);

        expect(result).toEqual({
            uri: pdfUri,
            cache: 'miss',
            durationMs: expect.any(Number),
        });
        expect(sheetFs().records.get(pdfUri)?.exists).toBe(true);
        expect(sheetFs().records.get(pdfUri)?.bytes.byteLength).toBeGreaterThan(0);
        expect(JSON.parse(sheetFs().records.get(metaUri)?.text ?? '')).toEqual({
            sourceSize: 1200,
            sourceModificationTime: 50,
            version: 2,
        });
        expect(logSongLoad).toHaveBeenCalledWith(
            'pdf: cache miss, convert start',
            expect.objectContaining({ songId: '12' }),
        );
    });

    it('rebuilds when cached metadata cannot be parsed', async () => {
        seed(image.fileUri, {
            exists: true,
            bytes: PNG_1X1,
            info: { size: 80, modificationTime: 3 },
        });
        seed(metaUri, {
            exists: true,
            textError: new Error('unreadable meta'),
        });
        seed(pdfUri, { exists: true });

        await expect(resolveSheetMusicPdf(image)).resolves.toEqual(expect.objectContaining({
            uri: pdfUri,
            cache: 'miss',
        }));
        expect(JSON.parse(sheetFs().records.get(metaUri)?.text ?? '')).toEqual({
            sourceSize: 80,
            sourceModificationTime: 3,
            version: 2,
        });
    });

    it('rejects when the source image cannot be read', async () => {
        seed(image.fileUri, {
            exists: true,
            bytesError: new Error('read failed'),
            info: { size: 80, modificationTime: 3 },
        });

        await expect(resolveSheetMusicPdf(image)).rejects.toThrow('read failed');
    });
});
