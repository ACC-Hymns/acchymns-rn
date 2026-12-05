import { logSongLoad, nextSongLoadRender } from '@/scripts/songLoadLog';

describe('nextSongLoadRender', () => {
    it('increments the render serial', () => {
        const first = nextSongLoadRender();
        expect(nextSongLoadRender()).toBe(first + 1);
    });
});

describe('logSongLoad', () => {
    it('logs the step with a timestamped entry', () => {
        const spy = jest.spyOn(console, 'log').mockImplementation(() => undefined);

        logSongLoad('document: uri ready', { songId: '12', kind: 'pdf' });

        expect(spy).toHaveBeenCalledWith(
            '[song-load] document: uri ready',
            expect.objectContaining({
                songId: '12',
                kind: 'pdf',
                ms: expect.any(Number),
            }),
        );
        spy.mockRestore();
    });
});
