import { HymnalContextType } from '@/constants/context';
import { BookSummary } from '@/constants/types';
import { useBookData } from '@/hooks/useBookData';

function book(short: string): BookSummary {
    return {
        name: { short, medium: short, long: short },
        primaryColor: '#000000',
        secondaryColor: '#ffffff',
        fileExtension: 'pdf',
        addOn: false,
        indexAvailable: false,
    };
}

describe('useBookData', () => {
    const gospel = book('GH');
    const context = {
        BOOK_DATA: { gospel },
    } as HymnalContextType;

    it('returns undefined when the context is missing', () => {
        expect(useBookData('GH', undefined)).toBeUndefined();
    });

    it('returns the book stored under the id', () => {
        expect(useBookData('gospel', context)).toBe(gospel);
        expect(useBookData('ZH', context)).toBeUndefined();
    });
});
