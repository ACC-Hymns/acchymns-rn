import { deflateSync } from 'zlib';
import {
    decodePDFRawStream,
    PDFArray,
    PDFDict,
    PDFDocument,
    PDFName,
    PDFNumber,
    PDFRawStream,
} from 'pdf-lib';
import {
    createSheetMusicPdf,
    isSheetMusicPdfCacheFresh,
} from '@/scripts/sheetMusicPdf';

const PNG_1X1 = Uint8Array.from(Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
));

const CACHED = { sourceSize: 1200, sourceModificationTime: 50, version: 2 };

beforeAll(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterAll(() => {
    jest.restoreAllMocks();
});

describe('isSheetMusicPdfCacheFresh', () => {
    it('matches a cached image with the same size and modification time', () => {
        expect(isSheetMusicPdfCacheFresh(
            CACHED,
            { size: 1200, modificationTime: 50 },
        )).toBe(true);
    });

    it('rejects a missing record, an old cache, a size change, or a newer image', () => {
        expect(isSheetMusicPdfCacheFresh(null, { size: 1200, modificationTime: 50 })).toBe(false);
        expect(isSheetMusicPdfCacheFresh(
            { sourceSize: 1200, sourceModificationTime: 50 },
            { size: 1200, modificationTime: 50 },
        )).toBe(false);
        expect(isSheetMusicPdfCacheFresh(
            CACHED,
            { size: 1201, modificationTime: 50 },
        )).toBe(false);
        expect(isSheetMusicPdfCacheFresh(
            CACHED,
            { size: 1200, modificationTime: 51 },
        )).toBe(false);
    });
});

function crc32(bytes: Uint8Array): number {
    let crc = 0xffffffff;
    for (let index = 0; index < bytes.length; index++) {
        crc ^= bytes[index];
        for (let bit = 0; bit < 8; bit++) {
            const mask = -(crc & 1);
            crc = (crc >>> 1) ^ (0xedb88320 & mask);
        }
    }
    return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
    const typeBytes = Uint8Array.from(Buffer.from(type));
    const payload = new Uint8Array(typeBytes.length + data.length);
    payload.set(typeBytes);
    payload.set(data, typeBytes.length);
    const chunk = new Uint8Array(8 + payload.length);
    const view = new DataView(chunk.buffer);
    view.setUint32(0, data.length);
    chunk.set(payload, 4);
    view.setUint32(4 + payload.length, crc32(payload));
    return chunk;
}

function pngFile(chunks: Uint8Array[]): Uint8Array {
    const signature = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const file = new Uint8Array(signature.length + chunks.reduce((sum, chunk) => sum + chunk.length, 0));
    file.set(signature);
    let offset = signature.length;
    for (const chunk of chunks) {
        file.set(chunk, offset);
        offset += chunk.length;
    }
    return file;
}

function ihdr(width: number, height: number, bitDepth: number, colorType: number): Uint8Array {
    const data = new Uint8Array(13);
    const view = new DataView(data.buffer);
    view.setUint32(0, width);
    view.setUint32(4, height);
    data[8] = bitDepth;
    data[9] = colorType;
    return data;
}

function filteredRows(
    width: number,
    height: number,
    samplesPerPixel: number,
    pixels: Uint8Array,
    filters: number[],
): Uint8Array {
    const rowSamples = width * samplesPerPixel;
    const raw = new Uint8Array((rowSamples + 1) * height);
    for (let y = 0; y < height; y++) {
        const row = y * (rowSamples + 1);
        raw[row] = filters[y];
        for (let x = 0; x < rowSamples; x++) {
            const value = pixels[y * rowSamples + x];
            const left = x < samplesPerPixel ? 0 : pixels[y * rowSamples + x - samplesPerPixel];
            raw[row + 1 + x] = filters[y] === 1 ? (value - left) & 255 : value;
        }
    }
    return raw;
}

function pngWithRows(
    colorType: number,
    width: number,
    height: number,
    samplesPerPixel: number,
    pixels: Uint8Array,
    filters: number[],
    extraChunks: Uint8Array[] = [],
): { png: Uint8Array; rows: Uint8Array } {
    const rows = filteredRows(width, height, samplesPerPixel, pixels, filters);
    const compressed = Uint8Array.from(deflateSync(rows));
    const midpoint = Math.max(1, Math.floor(compressed.length / 2));
    return {
        rows,
        png: pngFile([
            pngChunk('IHDR', ihdr(width, height, 8, colorType)),
            ...extraChunks,
            pngChunk('IDAT', compressed.subarray(0, midpoint)),
            pngChunk('IDAT', compressed.subarray(midpoint)),
            pngChunk('IEND', new Uint8Array()),
        ]),
    };
}

async function imageStream(pdfBytes: Uint8Array): Promise<PDFRawStream> {
    const pdf = await PDFDocument.load(pdfBytes);
    for (const [, object] of pdf.context.enumerateIndirectObjects()) {
        if (!(object instanceof PDFRawStream)) {
            continue;
        }
        if (object.dict.lookup(PDFName.of('Subtype')) === PDFName.of('Image')) {
            return object;
        }
    }
    throw new Error('PDF has no image');
}

function parm(dict: PDFDict, name: string): number {
    return dict.lookup(PDFName.of(name), PDFNumber).asNumber();
}

describe('createSheetMusicPdf', () => {
    it('builds a one-page PDF the same size as the image', async () => {
        const bytes = await createSheetMusicPdf(PNG_1X1, 'image/png');
        const pdf = await PDFDocument.load(bytes);
        const page = pdf.getPage(0);

        expect(pdf.getPageCount()).toBe(1);
        expect(page.getWidth()).toBe(1);
        expect(page.getHeight()).toBe(1);
    });

    it('wraps an opaque gray PNG without decoding its pixels', async () => {
        const pixels = Uint8Array.from([10, 20, 30, 40, 50, 60, 70, 80]);
        const { png, rows } = pngWithRows(0, 4, 2, 1, pixels, [0, 1]);
        const logs: string[] = [];
        const spy = jest.spyOn(console, 'log').mockImplementation((message?: unknown) => {
            logs.push(String(message));
        });

        const pdfBytes = await createSheetMusicPdf(png, 'image/png', 'gray');
        spy.mockRestore();

        const pdf = await PDFDocument.load(pdfBytes);
        const image = await imageStream(pdfBytes);
        const decodeParms = image.dict.lookup(PDFName.of('DecodeParms'), PDFDict);

        expect(logs.some((line) => line.includes('wrap '))).toBe(true);
        expect(pdf.getPage(0).getWidth()).toBe(4);
        expect(pdf.getPage(0).getHeight()).toBe(2);
        expect(image.dict.lookup(PDFName.of('ColorSpace'))).toBe(PDFName.of('DeviceGray'));
        expect(parm(image.dict, 'BitsPerComponent')).toBe(8);
        expect(parm(decodeParms, 'Predictor')).toBe(15);
        expect(parm(decodeParms, 'Colors')).toBe(1);
        expect(parm(decodeParms, 'Columns')).toBe(4);
        expect(Array.from(decodePDFRawStream(image).decode())).toEqual(Array.from(rows));
    });

    it('wraps opaque RGB and indexed PNGs with the matching color space', async () => {
        const rgb = pngWithRows(2, 2, 1, 3, Uint8Array.from([1, 2, 3, 4, 5, 6]), [1]);
        const rgbPdf = await createSheetMusicPdf(rgb.png, 'image/png', 'rgb');
        const rgbImage = await imageStream(rgbPdf);
        expect(rgbImage.dict.lookup(PDFName.of('ColorSpace'))).toBe(PDFName.of('DeviceRGB'));
        expect(parm(rgbImage.dict.lookup(PDFName.of('DecodeParms'), PDFDict), 'Colors')).toBe(3);
        expect(Array.from(decodePDFRawStream(rgbImage).decode())).toEqual(Array.from(rgb.rows));

        const indexed = pngWithRows(
            3,
            2,
            1,
            1,
            Uint8Array.from([0, 1]),
            [0],
            [pngChunk('PLTE', Uint8Array.from([255, 0, 0, 0, 0, 255]))],
        );
        const indexedPdf = await createSheetMusicPdf(indexed.png, 'image/png', 'indexed');
        const indexedImage = await imageStream(indexedPdf);
        expect(indexedImage.dict.lookup(PDFName.of('ColorSpace'))).toBeInstanceOf(PDFArray);
        expect(parm(indexedImage.dict.lookup(PDFName.of('DecodeParms'), PDFDict), 'Colors')).toBe(1);
        expect(Array.from(decodePDFRawStream(indexedImage).decode())).toEqual(Array.from(indexed.rows));
    });

    it('keeps the decoder for a PNG that carries transparency', async () => {
        const logs: string[] = [];
        const spy = jest.spyOn(console, 'log').mockImplementation((message?: unknown) => {
            logs.push(String(message));
        });
        const bytes = await createSheetMusicPdf(PNG_1X1, 'image/png', 'alpha');
        spy.mockRestore();

        expect(logs.some((line) => line.includes('embed ') && line.includes('save '))).toBe(true);
        expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
    });
});
