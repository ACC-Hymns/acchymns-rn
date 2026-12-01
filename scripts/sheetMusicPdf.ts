import { Directory, File, Paths } from 'expo-file-system';
import { sha256 } from 'js-sha256';
import { PDFDocument } from 'pdf-lib';
import type { SongDocumentSource } from '@/scripts/song-document';

const CACHE_DIRECTORY_NAME = 'sheet-music-pdf';

export type SheetMusicPdfCacheStatus = 'hit' | 'miss' | 'source';

export type SheetMusicPdfCacheMeta = {
    sourceSize: number;
    sourceModificationTime: number | null;
};

export type SheetMusicPdfResult = {
    uri: string;
    cache: SheetMusicPdfCacheStatus;
    durationMs: number;
};

type SourceFileInfo = {
    size?: number;
    modificationTime?: number | null;
};

export function isSheetMusicPdfCacheFresh(
    meta: SheetMusicPdfCacheMeta | null,
    source: SourceFileInfo,
): boolean {
    if (!meta) {
        return false;
    }
    if (meta.sourceSize !== (source.size ?? -1)) {
        return false;
    }
    const modificationTime = source.modificationTime ?? null;
    return meta.sourceModificationTime === modificationTime;
}

export async function createSheetMusicPdf(
    bytes: Uint8Array,
    mimeType: string,
): Promise<Uint8Array> {
    const pdf = await PDFDocument.create();
    const image = mimeType === 'image/jpeg'
        ? await pdf.embedJpg(bytes)
        : await pdf.embedPng(bytes);
    const page = pdf.addPage([image.width, image.height]);
    page.drawImage(image, {
        x: 0,
        y: 0,
        width: image.width,
        height: image.height,
    });
    return pdf.save();
}

function cacheId(fileUri: string): string {
    return sha256(fileUri);
}

async function readCacheMeta(file: File): Promise<SheetMusicPdfCacheMeta | null> {
    if (!file.exists) {
        return null;
    }
    try {
        const parsed = JSON.parse(await file.text()) as Partial<SheetMusicPdfCacheMeta>;
        if (typeof parsed.sourceSize !== 'number') {
            return null;
        }
        return {
            sourceSize: parsed.sourceSize,
            sourceModificationTime: typeof parsed.sourceModificationTime === 'number'
                ? parsed.sourceModificationTime
                : null,
        };
    } catch {
        return null;
    }
}

async function writeCachedPdf(
    source: SongDocumentSource,
    info: SourceFileInfo,
): Promise<void> {
    const directory = new Directory(Paths.cache, CACHE_DIRECTORY_NAME);
    directory.create({ intermediates: true, idempotent: true });

    const id = cacheId(source.fileUri);
    const pdfFile = new File(directory, `${id}.pdf`);
    const metaFile = new File(directory, `${id}.json`);
    const imageFile = new File(source.fileUri);
    const pdfBytes = await createSheetMusicPdf(await imageFile.bytes(), source.mimeType);

    pdfFile.create({ overwrite: true });
    await pdfFile.write(pdfBytes);
    const meta: SheetMusicPdfCacheMeta = {
        sourceSize: info.size ?? 0,
        sourceModificationTime: info.modificationTime ?? null,
    };
    metaFile.create({ overwrite: true });
    await metaFile.write(JSON.stringify(meta));
}

export async function resolveSheetMusicPdf(
    source: SongDocumentSource,
): Promise<SheetMusicPdfResult> {
    const started = Date.now();
    if (source.kind === 'pdf') {
        return {
            uri: source.fileUri,
            cache: 'source',
            durationMs: Date.now() - started,
        };
    }

    const directory = new Directory(Paths.cache, CACHE_DIRECTORY_NAME);
    const id = cacheId(source.fileUri);
    const pdfFile = new File(directory, `${id}.pdf`);
    const metaFile = new File(directory, `${id}.json`);
    const imageFile = new File(source.fileUri);
    const info = imageFile.info();
    const meta = await readCacheMeta(metaFile);

    if (pdfFile.exists && isSheetMusicPdfCacheFresh(meta, info)) {
        return {
            uri: pdfFile.uri,
            cache: 'hit',
            durationMs: Date.now() - started,
        };
    }

    await writeCachedPdf(source, info);
    return {
        uri: pdfFile.uri,
        cache: 'miss',
        durationMs: Date.now() - started,
    };
}
