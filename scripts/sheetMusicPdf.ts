import { Directory, File, Paths } from 'expo-file-system';
import { sha256 } from 'js-sha256';
import {
    drawObject,
    PDFDocument,
    PDFHexString,
    popGraphicsState,
    pushGraphicsState,
    scale,
} from 'pdf-lib';
import type { SongDocumentSource } from '@/scripts/song-document';
import { logSongLoad } from '@/scripts/songLoadLog';

const CACHE_DIRECTORY_NAME = 'sheet-music-pdf';
const SHEET_MUSIC_PDF_CACHE_VERSION = 2;

export type SheetMusicPdfCacheStatus = 'hit' | 'miss' | 'source';

export type SheetMusicPdfCacheMeta = {
    sourceSize: number;
    sourceModificationTime: number | null;
    version?: number;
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

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const PNG_COLOR_TYPES: Record<number, string> = {
    0: 'gray',
    2: 'rgb',
    3: 'indexed',
    4: 'gray+alpha',
    6: 'rgb+alpha',
};

type PngImage = {
    width: number;
    height: number;
    bitDepth: number;
    colorType: number;
    interlace: number;
    hasTransparencyChunk: boolean;
    idat: Uint8Array;
    palette?: Uint8Array;
};

function readUint32(bytes: Uint8Array, offset: number): number {
    return (
        ((bytes[offset] << 24)
            | (bytes[offset + 1] << 16)
            | (bytes[offset + 2] << 8)
            | bytes[offset + 3])
        >>> 0
    );
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
    if (parts.length === 0) {
        return new Uint8Array();
    }
    if (parts.length === 1) {
        return parts[0];
    }
    const combined = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let offset = 0;
    for (const part of parts) {
        combined.set(part, offset);
        offset += part.length;
    }
    return combined;
}

function readPng(bytes: Uint8Array): PngImage | null {
    if (bytes.length < 8) {
        return null;
    }
    for (let index = 0; index < PNG_SIGNATURE.length; index++) {
        if (bytes[index] !== PNG_SIGNATURE[index]) {
            return null;
        }
    }

    let offset = 8;
    let width = 0;
    let height = 0;
    let bitDepth = 0;
    let colorType = -1;
    let interlace = 0;
    let hasTransparencyChunk = false;
    let palette: Uint8Array | undefined;
    let sawHeader = false;
    const idatParts: Uint8Array[] = [];

    while (offset + 8 <= bytes.length) {
        const length = readUint32(bytes, offset);
        const type = String.fromCharCode(
            bytes[offset + 4],
            bytes[offset + 5],
            bytes[offset + 6],
            bytes[offset + 7],
        );
        const dataOffset = offset + 8;
        if (dataOffset + length + 4 > bytes.length) {
            break;
        }
        if (type === 'IHDR' && length >= 13) {
            width = readUint32(bytes, dataOffset);
            height = readUint32(bytes, dataOffset + 4);
            bitDepth = bytes[dataOffset + 8];
            colorType = bytes[dataOffset + 9];
            interlace = bytes[dataOffset + 12];
            sawHeader = true;
        } else if (type === 'PLTE') {
            palette = bytes.subarray(dataOffset, dataOffset + length);
        } else if (type === 'tRNS') {
            hasTransparencyChunk = true;
        } else if (type === 'IDAT') {
            idatParts.push(bytes.subarray(dataOffset, dataOffset + length));
        } else if (type === 'IEND') {
            break;
        }
        offset = dataOffset + length + 4;
    }

    if (!sawHeader) {
        return null;
    }
    return {
        width,
        height,
        bitDepth,
        colorType,
        interlace,
        hasTransparencyChunk,
        idat: concatBytes(idatParts),
        palette,
    };
}

function describePng(png: PngImage): string {
    const color = PNG_COLOR_TYPES[png.colorType] ?? `ctype ${png.colorType}`;
    const flags = [
        png.interlace ? 'interlaced' : '',
        png.hasTransparencyChunk ? 'tRNS' : '',
    ].filter(Boolean);
    const suffix = flags.length > 0 ? ` ${flags.join(' ')}` : '';
    return `${color} ${png.bitDepth}-bit${suffix}, idat ${png.idat.byteLength}B`;
}

function isZlibStream(bytes: Uint8Array): boolean {
    if (bytes.length < 6) {
        return false;
    }
    const method = bytes[0];
    const flags = bytes[1];
    if ((method & 0x0f) !== 8 || (flags & 0x20) !== 0) {
        return false;
    }
    return ((method << 8) + flags) % 31 === 0;
}

function canWrapPng(png: PngImage): boolean {
    if (png.width < 1 || png.height < 1 || png.interlace !== 0 || png.hasTransparencyChunk) {
        return false;
    }
    if (!isZlibStream(png.idat)) {
        return false;
    }
    if (png.colorType === 0) {
        return [1, 2, 4, 8, 16].includes(png.bitDepth);
    }
    if (png.colorType === 2) {
        return png.bitDepth === 8 || png.bitDepth === 16;
    }
    const palette = png.palette;
    return png.colorType === 3
        && [1, 2, 4, 8].includes(png.bitDepth)
        && !!palette
        && palette.length >= 3
        && palette.length % 3 === 0
        && palette.length / 3 <= 256;
}

function toHex(bytes: Uint8Array): string {
    let hex = '';
    for (let index = 0; index < bytes.length; index++) {
        hex += bytes[index].toString(16).padStart(2, '0');
    }
    return hex;
}

function pngColorSpace(png: PngImage): string | (string | number | PDFHexString)[] {
    if (png.colorType === 0) {
        return 'DeviceGray';
    }
    if (png.colorType === 2) {
        return 'DeviceRGB';
    }
    const entryCount = Math.floor((png.palette?.length ?? 0) / 3);
    return [
        'Indexed',
        'DeviceRGB',
        entryCount - 1,
        PDFHexString.of(toHex(png.palette ?? new Uint8Array())),
    ];
}

// PNG IDAT is already a zlib stream of filtered rows. PDF predictor 15 reads
// that layout, so an opaque image can be wrapped without decoding it.
async function createWrappedPngPdf(png: PngImage): Promise<Uint8Array> {
    const pdf = await PDFDocument.create();
    const image = pdf.context.stream(png.idat, {
        Type: 'XObject',
        Subtype: 'Image',
        Width: png.width,
        Height: png.height,
        ColorSpace: pngColorSpace(png),
        BitsPerComponent: png.bitDepth,
        Filter: 'FlateDecode',
        DecodeParms: {
            Predictor: 15,
            Colors: png.colorType === 2 ? 3 : 1,
            BitsPerComponent: png.bitDepth,
            Columns: png.width,
        },
    });
    const imageRef = pdf.context.register(image);
    const page = pdf.addPage([png.width, png.height]);
    const xObjectKey = page.node.newXObject('Image', imageRef);
    page.pushOperators(
        pushGraphicsState(),
        scale(png.width, png.height),
        drawObject(xObjectKey),
        popGraphicsState(),
    );
    return pdf.save();
}

export function isSheetMusicPdfCacheFresh(
    meta: SheetMusicPdfCacheMeta | null,
    source: SourceFileInfo,
): boolean {
    if (!meta || meta.version !== SHEET_MUSIC_PDF_CACHE_VERSION) {
        return false;
    }
    if (meta.sourceSize !== (source.size ?? -1)) {
        return false;
    }
    const modificationTime = source.modificationTime ?? null;
    return meta.sourceModificationTime === modificationTime;
}

async function createDecodedSheetMusicPdf(
    bytes: Uint8Array,
    mimeType: string,
    label: string,
    png: PngImage | null,
): Promise<Uint8Array> {
    const pdf = await PDFDocument.create();
    const embedStarted = Date.now();
    const image = mimeType === 'image/jpeg'
        ? await pdf.embedJpg(bytes)
        : await pdf.embedPng(bytes);
    const embedMs = Date.now() - embedStarted;
    const page = pdf.addPage([image.width, image.height]);
    page.drawImage(image, {
        x: 0,
        y: 0,
        width: image.width,
        height: image.height,
    });
    const saveStarted = Date.now();
    const pdfBytes = await pdf.save();
    const saveMs = Date.now() - saveStarted;
    const pngDetail = png ? `, ${describePng(png)}` : '';
    console.log(
        `[sheet-music] ${label} convert ${mimeType} ${bytes.byteLength}B `
        + `${image.width}x${image.height}${pngDetail}, `
        + `embed ${embedMs}ms, save ${saveMs}ms, pdf ${pdfBytes.byteLength}B`,
    );
    return pdfBytes;
}

export async function createSheetMusicPdf(
    bytes: Uint8Array,
    mimeType: string,
    label = 'image',
): Promise<Uint8Array> {
    const png = mimeType === 'image/png' ? readPng(bytes) : null;
    if (png && canWrapPng(png)) {
        const started = Date.now();
        const pdfBytes = await createWrappedPngPdf(png);
        console.log(
            `[sheet-music] ${label} convert ${mimeType} ${bytes.byteLength}B `
            + `${png.width}x${png.height}, ${describePng(png)}, `
            + `wrap ${Date.now() - started}ms, pdf ${pdfBytes.byteLength}B`,
        );
        return pdfBytes;
    }
    return createDecodedSheetMusicPdf(bytes, mimeType, label, png);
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
            version: typeof parsed.version === 'number' ? parsed.version : undefined,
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
    const readStarted = Date.now();
    const imageBytes = await imageFile.bytes();
    const readMs = Date.now() - readStarted;
    const pdfBytes = await createSheetMusicPdf(imageBytes, source.mimeType, source.songId);

    const writeStarted = Date.now();
    pdfFile.create({ overwrite: true });
    await pdfFile.write(pdfBytes);
    const meta: SheetMusicPdfCacheMeta = {
        sourceSize: info.size ?? 0,
        sourceModificationTime: info.modificationTime ?? null,
        version: SHEET_MUSIC_PDF_CACHE_VERSION,
    };
    metaFile.create({ overwrite: true });
    await metaFile.write(JSON.stringify(meta));
    console.log(
        `[sheet-music] ${source.songId} file read ${readMs}ms, pdf write ${Date.now() - writeStarted}ms`,
    );
}

export async function resolveSheetMusicPdf(
    source: SongDocumentSource,
): Promise<SheetMusicPdfResult> {
    const started = Date.now();
    logSongLoad('pdf: resolve start', {
        songId: source.songId,
        kind: source.kind,
        fileUri: source.fileUri,
    });
    if (source.kind === 'pdf') {
        logSongLoad('pdf: use source file', {
            songId: source.songId,
            fileUri: source.fileUri,
        });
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
    logSongLoad('pdf: read source info', { songId: source.songId });
    const info = imageFile.info();
    logSongLoad('pdf: source info ready', {
        songId: source.songId,
        exists: imageFile.exists,
        size: info.size ?? null,
    });
    const meta = await readCacheMeta(metaFile);
    logSongLoad('pdf: cache meta ready', {
        songId: source.songId,
        pdfExists: pdfFile.exists,
        fresh: isSheetMusicPdfCacheFresh(meta, info),
    });

    if (pdfFile.exists && isSheetMusicPdfCacheFresh(meta, info)) {
        logSongLoad('pdf: cache hit', { songId: source.songId, uri: pdfFile.uri });
        return {
            uri: pdfFile.uri,
            cache: 'hit',
            durationMs: Date.now() - started,
        };
    }

    logSongLoad('pdf: cache miss, convert start', { songId: source.songId });
    await writeCachedPdf(source, info);
    logSongLoad('pdf: convert done', { songId: source.songId, uri: pdfFile.uri });
    return {
        uri: pdfFile.uri,
        cache: 'miss',
        durationMs: Date.now() - started,
    };
}
