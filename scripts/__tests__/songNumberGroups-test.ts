import { groupSongNumbers } from '@/scripts/songNumberGroups';

describe('groupSongNumbers', () => {
    it('keeps plain numbers in hundred-sized ranges', () => {
        const groups = groupSongNumbers(['1', '99', '100', '199', '200', '256']);

        expect(groups.map((group) => group.id)).toEqual(['1', '100', '200']);
        expect(groups.map((group) => group.label)).toEqual(['1 - 99', '100 - 199', '200 - 256']);
        expect(groups[0].songIds).toEqual(['1', '99']);
        expect(groups[1].songIds).toEqual(['100', '199']);
        expect(groups[2].songIds).toEqual(['200', '256']);
    });

    it('keeps a single number as its own label', () => {
        expect(groupSongNumbers(['100'])).toEqual([
            { id: '100', label: '100', songIds: ['100'] },
        ]);
    });

    it('leaves number-then-letter ids in the numeric range', () => {
        const groups = groupSongNumbers(['258', '258b', '258a', '300']);

        expect(groups[0].id).toBe('200');
        expect(groups[0].songIds).toEqual(['258', '258b', '258a']);
        expect(groups[1].songIds).toEqual(['300']);
    });

    it('keeps the order numeric ranges were first encountered', () => {
        expect(groupSongNumbers(['250', '20', '150']).map((group) => group.id)).toEqual(['200', '1', '100']);
    });

    it('groups songs that start with a letter after the numeric ranges', () => {
        const groups = groupSongNumbers(['1', '50', '100', '256', 'd2', 'd10', 'd1', 'd80']);
        const letterGroup = groups[groups.length - 1];

        expect(groups.map((group) => group.label)).toEqual(['1 - 99', '100', '200 - 256', 'd1 - d80']);
        expect(letterGroup).toEqual({
            id: 'd1',
            label: 'd1 - d80',
            songIds: ['d1', 'd2', 'd10', 'd80'],
        });
        expect(groups[0].songIds).toEqual(['1', '50']);
    });

    it('keeps a later hundred of the same letter in its own group', () => {
        const groups = groupSongNumbers(['1', 'd1', 'd80', 'd100']);

        expect(groups.find((group) => group.id === 'd1')?.songIds).toEqual(['d1', 'd80']);
        expect(groups.find((group) => group.id === 'd100')).toEqual({
            id: 'd100',
            label: 'd100',
            songIds: ['d100'],
        });
    });

    it('labels a lone letter song with its id when it is the start of the range', () => {
        expect(groupSongNumbers(['d1'])).toEqual([
            { id: 'd1', label: 'd1', songIds: ['d1'] },
        ]);
    });

    it('splits one letter prefix into hundreds', () => {
        const groups = groupSongNumbers(['d99', 'd1', 'd150', 'd100']);

        expect(groups.map((group) => ({ id: group.id, label: group.label, songIds: group.songIds }))).toEqual([
            { id: 'd1', label: 'd1 - d99', songIds: ['d1', 'd99'] },
            { id: 'd100', label: 'd100 - d150', songIds: ['d100', 'd150'] },
        ]);
    });

    it('sorts separate letter prefixes alphabetically', () => {
        const groups = groupSongNumbers(['e2', 'd10', 'a1']);

        expect(groups.map((group) => group.label)).toEqual(['a1', 'd1 - d10', 'e1 - e2']);
        expect(groups.map((group) => group.songIds)).toEqual([['a1'], ['d10'], ['e2']]);
    });

    it('groups a letter prefix case-insensitively and labels it from the lowest song', () => {
        const groups = groupSongNumbers(['d2', 'D1']);

        expect(groups).toEqual([
            { id: 'd1', label: 'D1 - D2', songIds: ['D1', 'd2'] },
        ]);
    });

    it('keeps letter ids that have no digits', () => {
        const groups = groupSongNumbers(['1', 'intro', 'appendix']);

        expect(groups.map((group) => group.songIds)).toEqual([['1'], ['appendix', 'intro']]);
        expect(groups[1].label).toBe('appendix - intro');
    });
});
