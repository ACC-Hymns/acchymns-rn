const mockUpdatesState = {
    channel: null as string | null,
    reads: 0,
};

jest.mock('expo-updates', () => ({
    __esModule: true,
    get channel() {
        mockUpdatesState.reads += 1;
        return mockUpdatesState.channel;
    },
}));

const devGlobal = globalThis as { __DEV__: boolean };
const originalDev = devGlobal.__DEV__;

function loadIsDevelopmentOrPreviewBuild() {
    let isDevelopmentOrPreviewBuild: () => boolean = () => false;
    jest.isolateModules(() => {
        ({ isDevelopmentOrPreviewBuild } = require('@/constants/build'));
    });
    return isDevelopmentOrPreviewBuild;
}

beforeEach(() => {
    mockUpdatesState.channel = null;
    mockUpdatesState.reads = 0;
    devGlobal.__DEV__ = originalDev;
});

afterEach(() => {
    devGlobal.__DEV__ = originalDev;
});

describe('isDevelopmentOrPreviewBuild', () => {
    it('returns true in development without reading the update channel', () => {
        devGlobal.__DEV__ = true;
        mockUpdatesState.channel = 'production';
        const isDevelopmentOrPreviewBuild = loadIsDevelopmentOrPreviewBuild();
        const readsAfterLoad = mockUpdatesState.reads;

        expect(isDevelopmentOrPreviewBuild()).toBe(true);
        expect(mockUpdatesState.reads).toBe(readsAfterLoad);
    });

    it('returns true for development and preview channels outside dev', () => {
        devGlobal.__DEV__ = false;

        mockUpdatesState.channel = 'development';
        expect(loadIsDevelopmentOrPreviewBuild()()).toBe(true);

        mockUpdatesState.channel = 'preview';
        expect(loadIsDevelopmentOrPreviewBuild()()).toBe(true);
    });

    it('returns false for other channels outside dev', () => {
        devGlobal.__DEV__ = false;

        mockUpdatesState.channel = 'production';
        expect(loadIsDevelopmentOrPreviewBuild()()).toBe(false);

        mockUpdatesState.channel = null;
        expect(loadIsDevelopmentOrPreviewBuild()()).toBe(false);
    });
});
