jest.mock('../../assets/icons/note_icons/C4.svg', () => ({ source: 'bass-svg-c4' }));
jest.mock('../../assets/icons/note_icons/treble/C4.svg', () => ({ source: 'treble-svg-c4' }));
jest.mock('../../assets/icons/note_icons/C4.png', () => ({ source: 'bass-png-c4' }));
jest.mock('../../assets/icons/note_icons/treble/C4.png', () => ({ source: 'treble-png-c4' }));
jest.mock('../../assets/sounds/C4.mp3', () => ({ source: 'mp3-c4' }));
jest.mock('../../assets/sounds/Db4.mp3', () => ({ source: 'mp3-db4' }));

import {
    getHymnalCoverUrl,
    getNoteMp3,
    getNotePng,
    getNoteSvg,
    noteMp3s,
    notePngs,
    noteSvgs,
    trebleNotePngs,
    trebleNoteSvgs,
    type Note,
} from '@/constants/assets';

describe('getHymnalCoverUrl', () => {
    it('builds the s3 cover url', () => {
        expect(getHymnalCoverUrl('GH')).toBe(
            'https://acchymnsmedia.s3.us-east-2.amazonaws.com/covers/GH.png',
        );
    });
});

describe('getNoteMp3', () => {
    it('returns a direct note, an enharmonic, and undefined for an unknown note', () => {
        expect(getNoteMp3('C4')).toBe(noteMp3s.C4);
        expect(getNoteMp3('C4')).toBeDefined();
        expect(getNoteMp3('C#4')).toBe(noteMp3s.Db4);
        expect(getNoteMp3('C#4')).toBeDefined();
        expect(getNoteMp3('H4')).toBeUndefined();
    });
});

describe('getNoteSvg', () => {
    it('returns different modules for bass and treble', () => {
        expect(getNoteSvg('C4', 'bass')).toBe(noteSvgs.C4);
        expect(getNoteSvg('C4', 'treble')).toBe(trebleNoteSvgs.C4);
        expect(getNoteSvg('C4', 'bass')).not.toBe(getNoteSvg('C4', 'treble'));
    });
});

describe('getNotePng', () => {
    it('returns different clef modules and strips sharp or flat characters before lookup', () => {
        expect(getNotePng('C4', 'bass')).toBe(notePngs.C4);
        expect(getNotePng('C4', 'treble')).toBe(trebleNotePngs.C4);
        expect(getNotePng('C4', 'bass')).not.toBe(getNotePng('C4', 'treble'));
        expect(getNotePng('C#4' as Note, 'treble')).toBe(trebleNotePngs.C4);
        expect(getNotePng('Cb4' as Note, 'bass')).toBe(notePngs.C4);
    });
});
