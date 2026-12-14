import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    clearInstalledDigests,
    fetchHymnalRelease,
    fetchHymnalReleaseData,
    fetchHymnalReleaseTags,
    fetchReleaseChecksums,
    formatHymnalReleaseTagPreference,
    getHymnalReleaseApiUrl,
    getOutdatedHymnals,
    getRemoteHymnalsFromRelease,
    GitHubRelease,
    isHymnalInstalled,
    isHymnalOutdated,
    loadInstalledDigests,
    normalizeDigest,
    normalizeHymnalReleaseTagPreference,
    parseChecksumsFile,
    releasePreferenceKey,
    RemoteHymnalPackage,
    removeInstalledDigest,
    saveInstalledDigest,
} from '@/scripts/hymnalUpdates';

jest.mock('@react-native-async-storage/async-storage', () =>
    require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const INSTALLED_DIGESTS_KEY = 'hymnalInstalledDigests';
const GH_HASH = 'ab'.repeat(32);
const ZH_HASH = 'cd'.repeat(32);
const NOTES_HASH = 'ef'.repeat(32);

const release: GitHubRelease = {
    tag_name: 'v1.2',
    published_at: '2026-01-01T00:00:00Z',
    assets: [
        {
            name: 'GH.zip',
            size: 10,
            browser_download_url: 'https://cdn.example/GH.zip',
        },
        {
            name: 'ZH.zip',
            size: 20,
            browser_download_url: 'https://cdn.example/ZH.zip',
        },
        {
            name: 'checksums.sha256',
            size: 80,
            browser_download_url: 'https://cdn.example/checksums.sha256',
        },
    ],
};

const ghPackage: RemoteHymnalPackage = {
    id: 'GH',
    size: 10,
    downloadUrl: 'https://cdn.example/GH.zip',
    sha256: GH_HASH,
};

const zhPackage: RemoteHymnalPackage = {
    id: 'ZH',
    size: 20,
    downloadUrl: 'https://cdn.example/ZH.zip',
    sha256: ZH_HASH,
};

function abortError(): Error {
    const error = new Error('The operation was aborted');
    error.name = 'AbortError';
    return error;
}

function jsonResponse(body: unknown, status = 200) {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => body,
        text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    };
}

function textResponse(body: string, status = 200) {
    return {
        ok: status >= 200 && status < 300,
        status,
        text: async () => body,
        json: async () => {
            throw new Error('not json');
        },
    };
}

describe('hymnal release preference helpers', () => {
    it('normalizes, formats, and keys a release tag', () => {
        expect(normalizeHymnalReleaseTagPreference('  beta  ')).toBe('beta');
        expect(normalizeHymnalReleaseTagPreference('   ')).toBeNull();
        expect(normalizeHymnalReleaseTagPreference('')).toBeNull();
        expect(normalizeHymnalReleaseTagPreference(null)).toBeNull();
        expect(normalizeHymnalReleaseTagPreference(undefined)).toBeNull();

        expect(formatHymnalReleaseTagPreference('  beta  ', 'Latest')).toBe('beta');
        expect(formatHymnalReleaseTagPreference(null, 'Latest')).toBe('Latest');
        expect(formatHymnalReleaseTagPreference('   ', 'Latest')).toBe('Latest');

        expect(releasePreferenceKey(' beta ')).toBe('beta');
        expect(releasePreferenceKey(null)).toBe('');
        expect(releasePreferenceKey('   ')).toBe('');
    });

    it('builds the latest release url or an encoded tag url', () => {
        expect(getHymnalReleaseApiUrl(null)).toBe(
            'https://api.github.com/repos/ACC-Hymns/books/releases/latest',
        );
        expect(getHymnalReleaseApiUrl('   ')).toBe(
            'https://api.github.com/repos/ACC-Hymns/books/releases/latest',
        );
        expect(getHymnalReleaseApiUrl('beta/1')).toBe(
            'https://api.github.com/repos/ACC-Hymns/books/releases/tags/beta%2F1',
        );
    });
});

describe('checksum parsing', () => {
    it('strips a sha256 prefix and lowercases the digest', () => {
        expect(normalizeDigest('sha256:ABCD')).toBe('abcd');
        expect(normalizeDigest('SHA256:AbC')).toBe('abc');
        expect(normalizeDigest('abc')).toBe('abc');
    });

    it('reads zip checksums and skips blank, unmatched, and non-zip lines', () => {
        const content = [
            '',
            '   ',
            'not a checksum',
            `${NOTES_HASH}  readme.txt`,
            `${GH_HASH.toUpperCase()} *GH.zip`,
            `${ZH_HASH}  ZH.zip`,
        ].join('\r\n');

        expect(parseChecksumsFile(content)).toEqual({
            GH: GH_HASH,
            ZH: ZH_HASH,
        });
    });
});

describe('fetchReleaseChecksums', () => {
    const fetchMock = jest.fn();

    beforeEach(() => {
        fetchMock.mockReset();
        global.fetch = fetchMock as unknown as typeof fetch;
    });

    it('throws when the release has no checksum asset', async () => {
        await expect(fetchReleaseChecksums({
            ...release,
            assets: [],
        })).rejects.toThrow('Release v1.2 is missing checksums.sha256');
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('throws when the checksum response is not ok', async () => {
        fetchMock.mockResolvedValue(textResponse('', 404));

        await expect(fetchReleaseChecksums(release)).rejects.toThrow('Checksum file error! status: 404');
    });

    it('turns an AbortError into a request timeout', async () => {
        fetchMock.mockRejectedValue(abortError());

        await expect(fetchReleaseChecksums(release)).rejects.toThrow('Request timeout');
    });

    it('parses a successful checksum file', async () => {
        fetchMock.mockResolvedValue(textResponse(`${GH_HASH}  GH.zip\n${ZH_HASH} *ZH.zip\n`));

        await expect(fetchReleaseChecksums(release)).resolves.toEqual({
            GH: GH_HASH,
            ZH: ZH_HASH,
        });
        expect(fetchMock).toHaveBeenCalledWith(
            'https://cdn.example/checksums.sha256',
            expect.objectContaining({ method: 'GET' }),
        );
    });
});

describe('installed digests', () => {
    beforeEach(async () => {
        await AsyncStorage.clear();
    });

    it('returns an empty map when nothing is stored', async () => {
        await expect(loadInstalledDigests()).resolves.toEqual({});
    });

    it('returns an empty map when stored json cannot be parsed', async () => {
        const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        await AsyncStorage.setItem(INSTALLED_DIGESTS_KEY, '{');

        await expect(loadInstalledDigests()).resolves.toEqual({});
        expect(consoleError).toHaveBeenCalledWith(
            'Failed to load installed hymnal digests:',
            expect.any(SyntaxError),
        );
        consoleError.mockRestore();
    });

    it('saves a normalized digest, removes one book, and clears the rest', async () => {
        await saveInstalledDigest('GH', `sha256:${GH_HASH.toUpperCase()}`);
        await saveInstalledDigest('ZH', ZH_HASH);

        const saved = await loadInstalledDigests();
        expect(saved.GH.digest).toBe(GH_HASH);
        expect(saved.ZH.digest).toBe(ZH_HASH);
        expect(saved.GH.installedAt).toEqual(expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/));

        await removeInstalledDigest('GH');
        await expect(loadInstalledDigests()).resolves.toEqual({
            ZH: expect.objectContaining({ digest: ZH_HASH }),
        });

        await clearInstalledDigests();
        await expect(AsyncStorage.getItem(INSTALLED_DIGESTS_KEY)).resolves.toBeNull();
        await expect(loadInstalledDigests()).resolves.toEqual({});
    });
});

describe('remote hymnal comparison', () => {
    it('omits a zip that has no checksum', () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

        expect(getRemoteHymnalsFromRelease(undefined, { GH: GH_HASH })).toEqual([]);
        expect(getRemoteHymnalsFromRelease(release, { GH: GH_HASH })).toEqual([ghPackage]);
        expect(warn).toHaveBeenCalledWith('No checksum found for ZH.zip in release v1.2');
        warn.mockRestore();
    });

    it('detects installed and outdated hymnals', () => {
        const bookData = {
            gospel: { name: { short: 'GH' } },
        };
        expect(isHymnalInstalled('GH', bookData)).toBe(true);
        expect(isHymnalInstalled('ZH', bookData)).toBe(false);

        const installed = {
            GH: { digest: `sha256:${GH_HASH.toUpperCase()}`, installedAt: '2026-01-01T00:00:00.000Z' },
            ZH: { digest: 'old', installedAt: '2026-01-01T00:00:00.000Z' },
        };
        expect(isHymnalOutdated('MISSING', GH_HASH, installed)).toBe(true);
        expect(isHymnalOutdated('ZH', ZH_HASH, installed)).toBe(true);
        expect(isHymnalOutdated('GH', GH_HASH, installed)).toBe(false);

        expect(getOutdatedHymnals(
            ['GH', 'ZH', 'UNKNOWN'],
            [ghPackage, zhPackage],
            installed,
        )).toEqual([zhPackage]);
    });
});

describe('fetchHymnalRelease', () => {
    const fetchMock = jest.fn();

    beforeEach(() => {
        fetchMock.mockReset();
        global.fetch = fetchMock as unknown as typeof fetch;
    });

    it('returns a release from the latest or tagged url', async () => {
        fetchMock.mockResolvedValue(jsonResponse(release));

        await expect(fetchHymnalRelease()).resolves.toEqual(release);
        expect(fetchMock).toHaveBeenCalledWith(
            'https://api.github.com/repos/ACC-Hymns/books/releases/latest',
            expect.objectContaining({ method: 'GET' }),
        );

        await fetchHymnalRelease('beta/1');
        expect(fetchMock).toHaveBeenCalledWith(
            'https://api.github.com/repos/ACC-Hymns/books/releases/tags/beta%2F1',
            expect.objectContaining({ method: 'GET' }),
        );
    });

    it('throws on a non-ok response, an abort, and any other failure', async () => {
        fetchMock.mockResolvedValue(jsonResponse({}, 503));
        await expect(fetchHymnalRelease()).rejects.toThrow('Release API error! status: 503');

        fetchMock.mockRejectedValue(abortError());
        await expect(fetchHymnalRelease('v1')).rejects.toThrow('Request timeout');

        fetchMock.mockRejectedValue(new Error('network down'));
        await expect(fetchHymnalRelease('v1')).rejects.toThrow('network down');
    });
});

describe('fetchHymnalReleaseTags', () => {
    const fetchMock = jest.fn();
    const summaries = [{
        tag_name: 'v1.2',
        name: 'January',
        published_at: '2026-01-01T00:00:00Z',
        prerelease: false,
    }];

    beforeEach(() => {
        fetchMock.mockReset();
        global.fetch = fetchMock as unknown as typeof fetch;
    });

    it('returns release summaries', async () => {
        fetchMock.mockResolvedValue(jsonResponse(summaries));

        await expect(fetchHymnalReleaseTags()).resolves.toEqual(summaries);
        expect(fetchMock).toHaveBeenCalledWith(
            'https://api.github.com/repos/ACC-Hymns/books/releases?per_page=20',
            expect.objectContaining({ method: 'GET' }),
        );

        await fetchHymnalReleaseTags(5);
        expect(fetchMock).toHaveBeenCalledWith(
            'https://api.github.com/repos/ACC-Hymns/books/releases?per_page=5',
            expect.objectContaining({ method: 'GET' }),
        );
    });

    it('throws on a non-ok response, an abort, and any other failure', async () => {
        fetchMock.mockResolvedValue(jsonResponse([], 502));
        await expect(fetchHymnalReleaseTags()).rejects.toThrow('Release list API error! status: 502');

        fetchMock.mockRejectedValue(abortError());
        await expect(fetchHymnalReleaseTags()).rejects.toThrow('Request timeout');

        fetchMock.mockRejectedValue(new Error('network down'));
        await expect(fetchHymnalReleaseTags()).rejects.toThrow('network down');
    });
});

describe('fetchHymnalReleaseData', () => {
    const fetchMock = jest.fn();
    const summaries = [{ name: { short: 'GH', medium: 'Gospel Hymns', long: 'Gospel Hymns' } }];
    const checksumText = `${GH_HASH}  GH.zip\n${ZH_HASH}  ZH.zip\n`;

    beforeEach(async () => {
        fetchMock.mockReset();
        global.fetch = fetchMock as unknown as typeof fetch;
        await AsyncStorage.clear();
        await saveInstalledDigest('GH', 'old-digest');
    });

    function routeFetch(summariesResult: unknown) {
        fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
            const url = String(input);
            if (url.includes('/releases/')) {
                return jsonResponse(release);
            }
            if (url.endsWith('checksums.sha256')) {
                return textResponse(checksumText);
            }
            if (url.includes('available_hymnals')) {
                return summariesResult;
            }
            throw new Error(`unexpected ${url}`);
        });
    }

    it('uses checksums and parsed book summaries', async () => {
        routeFetch(jsonResponse(summaries));

        const data = await fetchHymnalReleaseData(['GH', 'ZH', 'UNKNOWN']);

        expect(data.release).toEqual(release);
        expect(data.resolvedReleaseTag).toBe('v1.2');
        expect(data.bookSummaries).toEqual(summaries);
        expect(data.remoteHymnals).toEqual([ghPackage, zhPackage]);
        expect(data.outdatedHymnals).toEqual([ghPackage, zhPackage]);
        expect(data.installedDigests.GH.digest).toBe('old-digest');
    });

    it('leaves book summaries empty when the summaries response is not ok', async () => {
        routeFetch(jsonResponse([], 500));

        const data = await fetchHymnalReleaseData(['GH']);

        expect(data.bookSummaries).toEqual([]);
        expect(data.remoteHymnals).toEqual([ghPackage, zhPackage]);
    });

    it('warns and leaves book summaries empty when summary json throws', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
        const failure = new Error('bad summaries');
        routeFetch({
            ok: true,
            status: 200,
            json: async () => {
                throw failure;
            },
        });

        const data = await fetchHymnalReleaseData(['ZH']);

        expect(data.bookSummaries).toEqual([]);
        expect(data.remoteHymnals).toEqual([ghPackage, zhPackage]);
        expect(data.outdatedHymnals).toEqual([zhPackage]);
        expect(warn).toHaveBeenCalledWith('Failed to parse book summaries:', failure);
        warn.mockRestore();
    });
});
