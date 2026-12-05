const LETTER_PREFIX = /^([A-Za-z]+)(\d+)/;
const LEADING_NUMBER = /^(\d+)/;

type SongNumberRank = {
    /** 0 = plain or trailing-letter number, 1 = leading letter, 2 = anything else. */
    group: number;
    prefix: string;
    number: number;
};

function rankSongNumber(id: string): SongNumberRank {
    const letter = LETTER_PREFIX.exec(id);
    if (letter) {
        return {
            group: 1,
            prefix: letter[1].toLowerCase(),
            number: parseInt(letter[2], 10),
        };
    }

    const numeric = LEADING_NUMBER.exec(id);
    if (numeric) {
        return {
            group: 0,
            prefix: '',
            number: parseInt(numeric[1], 10),
        };
    }

    return { group: 2, prefix: id.toLowerCase(), number: 0 };
}

/** Hymnal order: numbered songs, then ids that start with a letter (`d1`, `d2`, `d10`). */
export function compareSongNumbers(a: string, b: string): number {
    const aRank = rankSongNumber(a);
    const bRank = rankSongNumber(b);
    if (aRank.group !== bRank.group) {
        return aRank.group - bRank.group;
    }
    const prefixOrder = aRank.prefix.localeCompare(bRank.prefix);
    if (prefixOrder !== 0) {
        return prefixOrder;
    }
    if (aRank.number !== bRank.number) {
        return aRank.number - bRank.number;
    }
    return a.localeCompare(b, undefined, { numeric: true });
}

export function orderedSongNumbers(songIds: readonly string[]): string[] {
    return [...songIds].sort(compareSongNumbers);
}
