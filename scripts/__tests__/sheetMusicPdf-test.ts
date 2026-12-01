import { PDFDocument } from 'pdf-lib';
import {
    createSheetMusicPdf,
    isSheetMusicPdfCacheFresh,
} from '@/scripts/sheetMusicPdf';

const PNG_1X1 = Uint8Array.from(Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
));

describe('isSheetMusicPdfCacheFresh', () => {
    it('matches a cached image with the same size and modification time', () => {
        expect(isSheetMusicPdfCacheFresh(
            { sourceSize: 1200, sourceModificationTime: 50 },
            { size: 1200, modificationTime: 50 },
        )).toBe(true);
    });

    it('rejects a missing record, a size change, or a newer image', () => {
        expect(isSheetMusicPdfCacheFresh(null, { size: 1200, modificationTime: 50 })).toBe(false);
        expect(isSheetMusicPdfCacheFresh(
            { sourceSize: 1200, sourceModificationTime: 50 },
            { size: 1201, modificationTime: 50 },
        )).toBe(false);
        expect(isSheetMusicPdfCacheFresh(
            { sourceSize: 1200, sourceModificationTime: 50 },
            { size: 1200, modificationTime: 51 },
        )).toBe(false);
    });
});

describe('createSheetMusicPdf', () => {
    it('builds a one-page PDF the same size as the image', async () => {
        const bytes = await createSheetMusicPdf(PNG_1X1, 'image/png');
        const pdf = await PDFDocument.load(bytes);
        const page = pdf.getPage(0);

        expect(pdf.getPageCount()).toBe(1);
        expect(page.getWidth()).toBe(1);
        expect(page.getHeight()).toBe(1);
    });
});
