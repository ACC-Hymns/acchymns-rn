import {
    isHymnalDownloading,
    registerHymnalInstallCompletion,
    setHymnalDownloadProgressUpdater,
    unregisterHymnalInstallCompletion,
} from '@/scripts/hymnals';

jest.mock('@react-native-async-storage/async-storage', () =>
    require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('hymnal download state', () => {
    it('starts idle and accepts progress and completion hooks', () => {
        expect(isHymnalDownloading('GH')).toBe(false);
        expect(() => setHymnalDownloadProgressUpdater(null)).not.toThrow();
        expect(() => setHymnalDownloadProgressUpdater(() => undefined)).not.toThrow();
        expect(() => registerHymnalInstallCompletion('GH', () => undefined)).not.toThrow();
        expect(() => unregisterHymnalInstallCompletion('GH')).not.toThrow();
        expect(() => unregisterHymnalInstallCompletion('UNKNOWN')).not.toThrow();
        expect(isHymnalDownloading('GH')).toBe(false);
    });
});
