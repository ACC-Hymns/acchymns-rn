import { sha1 } from 'js-sha1';
import { sha256 } from 'js-sha256';
import { Platform } from 'react-native';

import { hashFile, hashFolder } from '@/scripts/hash';
import { fileHash } from '@preeternal/react-native-file-hash';

const nodeVm = require('node:vm') as typeof import('node:vm');
const originalCompileFunction = nodeVm.compileFunction;
nodeVm.compileFunction = function compileFunction(code, params, options) {
    const source = typeof code === 'string'
        ? code.split("import('@preeternal/react-native-file-hash')").join("require('@preeternal/react-native-file-hash')")
        : code;
    return originalCompileFunction.call(this, source, params, options);
};

const { hashFileSha256 } = require('../fileHash') as typeof import('@/scripts/fileHash');
nodeVm.compileFunction = originalCompileFunction;

type ListingEntry = { name: string; kind: 'file' | 'dir' };

type MockFileState = {
    bytes: Uint8Array;
    size: number;
    signatureExists: boolean;
    signatureText: string;
    listings: Record<string, ListingEntry[]>;
    hashedUris: string[];
    textReads: number;
};

const nativeFileHash = fileHash as jest.Mock;

function fileState(): MockFileState {
    return (globalThis as { __acchymnsFileState?: MockFileState }).__acchymnsFileState as MockFileState;
}

global.requestAnimationFrame = (callback: FrameRequestCallback): number => (
    setTimeout(() => callback(Date.now()), 0) as unknown as number
);

jest.mock('react-native', () => ({
    Platform: { OS: 'ios' },
}));

jest.mock('@preeternal/react-native-file-hash', () => ({
    __esModule: true,
    fileHash: jest.fn(),
}));

jest.mock('expo-file-system/legacy', () => ({
    getInfoAsync: jest.fn(async () => {
        const state = (globalThis as { __acchymnsFileState?: MockFileState }).__acchymnsFileState;
        return { exists: true, size: state?.size ?? 0 };
    }),
}));

jest.mock('expo-file-system', () => {
    const state: MockFileState = {
        bytes: Uint8Array.from([4, 5, 6, 7]),
        size: 4,
        signatureExists: false,
        signatureText: '{}',
        listings: {},
        hashedUris: [],
        textReads: 0,
    };
    (globalThis as { __acchymnsFileState?: MockFileState }).__acchymnsFileState = state;

    class Directory {
        uri: string;
        name: string;

        constructor(folderUri: string, name?: string) {
            if (name) {
                this.name = name;
                this.uri = `${folderUri}/${name}`;
            } else {
                this.uri = folderUri;
                this.name = folderUri.split('/').pop() ?? '';
            }
        }

        list() {
            const specs = state.listings[this.uri] ?? [];
            return specs.map((spec) => (
                spec.kind === 'dir'
                    ? new Directory(`${this.uri}/${spec.name}`)
                    : new File(`${this.uri}/${spec.name}`)
            ));
        }
    }

    class File {
        uri: string;
        name: string;

        constructor(uri: string, name?: string) {
            if (name) {
                this.name = name;
                this.uri = `${uri}/${name}`;
            } else {
                this.uri = uri;
                this.name = uri.split('/').pop() ?? '';
            }
        }

        get exists() {
            if (this.name === 'signature_v2.txt' || this.name === '.signature_v2') {
                return state.signatureExists;
            }
            return true;
        }

        info() {
            return { size: state.size };
        }

        readableStream() {
            const bytes = state.bytes;
            let sent = false;
            return {
                getReader: () => ({
                    read: async () => {
                        if (!sent) {
                            sent = true;
                            return { done: false, value: bytes };
                        }
                        return { done: true, value: undefined };
                    },
                    releaseLock: () => undefined,
                }),
            };
        }

        async bytes() {
            state.hashedUris.push(this.uri);
            return state.bytes;
        }

        async text() {
            state.textReads += 1;
            return state.signatureText;
        }
    }

    return {
        Directory,
        File,
        Paths: {
            join: (...parts: string[]) => parts.join('/'),
        },
    };
});

function sha256Hex(bytes: Uint8Array): string {
    return sha256.create().update(bytes).hex();
}

function signature(children: { name: string; hash: string; children?: unknown[] }[]) {
    fileState().signatureExists = true;
    fileState().signatureText = JSON.stringify({
        name: 'book',
        hash: '',
        children,
    });
}

describe('file hashing', () => {
    const platform = Platform as { OS: string };

    beforeEach(() => {
        const state = fileState();
        state.signatureExists = false;
        state.signatureText = '{}';
        state.listings = {};
        state.hashedUris = [];
        state.textReads = 0;
        platform.OS = 'ios';
        nativeFileHash.mockReset();
    });

    it('uses the native hasher and reports progress on device', async () => {
        nativeFileHash.mockResolvedValue('abc123');
        const progress: number[] = [];

        await expect(hashFileSha256('file:///song.pdf', (fraction) => {
            progress.push(fraction);
        })).resolves.toBe('abc123');

        expect(nativeFileHash).toHaveBeenCalledWith('file:///song.pdf', { algorithm: 'SHA-256' });
        expect(progress).toEqual([0, 1]);
    });

    it('falls back to a JS sha256 when the native hasher throws', async () => {
        const failure = new Error('native unavailable');
        nativeFileHash.mockRejectedValue(failure);
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

        await expect(hashFileSha256('file:///song.pdf')).resolves.toBe(sha256Hex(fileState().bytes));
        expect(warn).toHaveBeenCalledWith('Native file hash failed, falling back to JS:', failure);

        warn.mockRestore();
    });

    it('skips the native hasher on web', async () => {
        platform.OS = 'web';
        nativeFileHash.mockResolvedValue('should-not-be-used');

        await expect(hashFileSha256('file:///song.pdf')).resolves.toBe(sha256Hex(fileState().bytes));
        expect(nativeFileHash).not.toHaveBeenCalled();
    });

    it('returns the sha1 of the file bytes', async () => {
        await expect(hashFile('file:///book/song.pdf')).resolves.toBe(sha1(fileState().bytes));
    });

    it('returns false when the signature file is missing', async () => {
        fileState().listings = {
            'file:///book': [{ name: 'song.pdf', kind: 'file' }],
        };

        await expect(hashFolder('file:///book')).resolves.toBe(false);
        expect(fileState().textReads).toBe(0);
        expect(fileState().hashedUris).toEqual([]);
    });

    it('returns false when a file hash does not match the signature', async () => {
        fileState().listings = {
            'file:///book': [{ name: 'song.pdf', kind: 'file' }],
        };
        signature([{ name: 'song.pdf', hash: 'deadbeef' }]);

        await expect(hashFolder('file:///book')).resolves.toBe(false);
    });

    it('returns true when every hashed file matches the signature', async () => {
        fileState().listings = {
            'file:///book': [{ name: 'song.pdf', kind: 'file' }],
        };
        signature([{ name: 'song.pdf', hash: sha1(fileState().bytes) }]);

        await expect(hashFolder('file:///book')).resolves.toBe(true);
        expect(fileState().hashedUris).toEqual(['file:///book/song.pdf']);
    });

    it('does not hash json files', async () => {
        fileState().listings = {
            'file:///book': [
                { name: 'meta.json', kind: 'file' },
                { name: 'song.pdf', kind: 'file' },
            ],
        };
        signature([{ name: 'song.pdf', hash: sha1(fileState().bytes) }]);

        await expect(hashFolder('file:///book')).resolves.toBe(true);
        expect(fileState().hashedUris).toEqual(['file:///book/song.pdf']);
    });

    it('returns false when a file has no signature entry', async () => {
        fileState().listings = {
            'file:///book': [{ name: 'extra.pdf', kind: 'file' }],
        };
        signature([{ name: 'other.pdf', hash: sha1(fileState().bytes) }]);

        await expect(hashFolder('file:///book')).resolves.toBe(false);
    });

    it('finds hashes nested under signature children', async () => {
        fileState().listings = {
            'file:///book': [{ name: 'part', kind: 'dir' }],
            'file:///book/part': [{ name: 'page.pdf', kind: 'file' }],
        };
        signature([{
            name: 'part',
            hash: 'dir',
            children: [{ name: 'page.pdf', hash: sha1(fileState().bytes) }],
        }]);

        await expect(hashFolder('file:///book')).resolves.toBe(true);
        expect(fileState().hashedUris).toEqual(['file:///book/part/page.pdf']);
    });
});
