export type SongNumberGroup = {
    id: string;
    label: string;
    songIds: string[];
};

const LETTER_NUMBER = /^([A-Za-z]+)(\d+)/;

type ParsedLetterSong = {
    prefix: string;
    prefixKey: string;
    number: number;
};

type LetterBucket = {
    prefixKey: string;
    rangeStart: number;
};

function startsWithLetter(id: string): boolean {
    return /^[A-Za-z]/.test(id);
}

function rangeStartFor(num: number): number {
    if (num <= 99) {
        return 1;
    }
    return Math.floor(num / 100) * 100;
}

/** First visible group keeps the existing 1–99 cap (`start + 98`). Later groups use a full hundred. */
function upperCap(index: number, rangeStart: number): number {
    return index === 0 ? rangeStart + 98 : rangeStart + 99;
}

function parseLetterSong(id: string): ParsedLetterSong | null {
    const match = LETTER_NUMBER.exec(id);
    if (!match) {
        return null;
    }
    return {
        prefix: match[1],
        prefixKey: match[1].toLowerCase(),
        number: parseInt(match[2], 10),
    };
}

function formatBound(prefix: string, value: number): string {
    return `${prefix}${value}`;
}

function collectNumericRangeStarts(numericIds: readonly string[]): number[] {
    const ranges: number[] = [];
    for (const id of numericIds) {
        const num = parseInt(id, 10);
        const rangeStart = rangeStartFor(num);
        const rangeEnd = num <= 99 ? 99 : rangeStart + 99;
        const hasSong = numericIds.some((songNumber) => {
            const n = parseInt(songNumber, 10);
            return n >= rangeStart && n <= rangeEnd;
        });
        if (!ranges.includes(rangeStart) && hasSong) {
            ranges.push(rangeStart);
        }
    }
    return ranges;
}

function collectLetterBuckets(letterIds: readonly string[]): { buckets: LetterBucket[]; unmatched: string[] } {
    const buckets: LetterBucket[] = [];
    const unmatched: string[] = [];

    for (const id of letterIds) {
        const parsed = parseLetterSong(id);
        if (!parsed) {
            unmatched.push(id);
            continue;
        }
        const rangeStart = rangeStartFor(parsed.number);
        const alreadyCollected = buckets.some(
            (bucket) => bucket.prefixKey === parsed.prefixKey && bucket.rangeStart === rangeStart,
        );
        if (!alreadyCollected) {
            buckets.push({ prefixKey: parsed.prefixKey, rangeStart });
        }
    }

    buckets.sort((a, b) => a.prefixKey.localeCompare(b.prefixKey) || a.rangeStart - b.rangeStart);
    return { buckets, unmatched };
}

function buildNumericGroup(rangeStart: number, index: number, numericIds: readonly string[]): SongNumberGroup {
    const cap = upperCap(index, rangeStart);
    const numbersInWindow = numericIds
        .map((id) => parseInt(id, 10))
        .filter((num) => num >= rangeStart && num <= rangeStart + 99);
    const maxInRange = Math.min(cap, Math.max(...numbersInWindow));
    const songIds = numericIds
        .filter((id) => {
            const songNum = parseInt(id, 10);
            return songNum >= rangeStart && songNum <= maxInRange;
        })
        .sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
    const label = rangeStart === maxInRange ? String(rangeStart) : `${rangeStart} - ${maxInRange}`;

    return {
        id: String(rangeStart),
        label,
        songIds,
    };
}

function buildLetterGroup(bucket: LetterBucket, index: number, letterIds: readonly string[]): SongNumberGroup {
    const cap = upperCap(index, bucket.rangeStart);
    const inBucket = letterIds.flatMap((id) => {
        const parsed = parseLetterSong(id);
        if (!parsed || parsed.prefixKey !== bucket.prefixKey || rangeStartFor(parsed.number) !== bucket.rangeStart) {
            return [];
        }
        return [{ id, parsed }];
    });
    const maxInRange = Math.min(cap, Math.max(...inBucket.map((entry) => entry.parsed.number)));
    const songs = inBucket
        .filter((entry) => entry.parsed.number <= maxInRange)
        .sort((a, b) => a.parsed.number - b.parsed.number || a.id.localeCompare(b.id, undefined, { numeric: true }));
    const prefix = songs[0]?.parsed.prefix ?? bucket.prefixKey;
    const label = bucket.rangeStart === maxInRange
        ? formatBound(prefix, bucket.rangeStart)
        : `${formatBound(prefix, bucket.rangeStart)} - ${formatBound(prefix, maxInRange)}`;

    return {
        id: `${bucket.prefixKey}${bucket.rangeStart}`,
        label,
        songIds: songs.map((entry) => entry.id),
    };
}

/**
 * Hundred-sized groups for the numerical hymnal picker.
 * Ids that start with a letter (for example `d1`) stay out of the plain number
 * ranges and get their own group, still split by hundreds of the trailing number.
 */
export function groupSongNumbers(songIds: readonly string[]): SongNumberGroup[] {
    const numericIds = songIds.filter((id) => !startsWithLetter(id) && !Number.isNaN(parseInt(id, 10)));
    const letterIds = songIds.filter((id) => startsWithLetter(id));
    const numericStarts = collectNumericRangeStarts(numericIds);
    const { buckets, unmatched } = collectLetterBuckets(letterIds);

    const groups = numericStarts.map((rangeStart, index) => buildNumericGroup(rangeStart, index, numericIds));
    buckets.forEach((bucket, letterIndex) => {
        groups.push(buildLetterGroup(bucket, numericStarts.length + letterIndex, letterIds));
    });

    if (unmatched.length > 0) {
        const unmatchedIds = [...unmatched].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
        groups.push({
            id: `letter:${unmatchedIds[0]}`,
            label: unmatchedIds.length === 1
                ? unmatchedIds[0]
                : `${unmatchedIds[0]} - ${unmatchedIds[unmatchedIds.length - 1]}`,
            songIds: unmatchedIds,
        });
    }

    return groups;
}
