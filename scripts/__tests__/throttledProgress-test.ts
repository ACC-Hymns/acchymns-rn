import { createThrottledProgress } from '@/scripts/throttledProgress';

describe('createThrottledProgress', () => {
    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('returns a no-op when onProgress is missing', () => {
        const report = createThrottledProgress(undefined);

        expect(report(10)).toBeUndefined();
        expect(report(-1)).toBeUndefined();
        expect(report(100)).toBeUndefined();
    });

    it('emits an in-range value immediately once the interval has elapsed', () => {
        const onProgress = jest.fn();
        const report = createThrottledProgress(onProgress, 120);

        report(25);

        expect(onProgress).toHaveBeenCalledTimes(1);
        expect(onProgress).toHaveBeenCalledWith(25);
    });

    it('defers a later in-range value and flushes the latest one from the timer', () => {
        const onProgress = jest.fn();
        const report = createThrottledProgress(onProgress, 120);

        report(25);
        report(40);
        report(55);

        expect(onProgress).toHaveBeenCalledTimes(1);
        jest.advanceTimersByTime(119);
        expect(onProgress).toHaveBeenCalledTimes(1);

        jest.advanceTimersByTime(1);
        expect(onProgress).toHaveBeenCalledTimes(2);
        expect(onProgress).toHaveBeenLastCalledWith(55);
    });

    it('emits negative and complete progress immediately and cancels a pending timer', () => {
        const onProgress = jest.fn();
        const report = createThrottledProgress(onProgress, 120);

        report(25);
        report(40);
        report(-1);
        jest.advanceTimersByTime(120);

        expect(onProgress.mock.calls.map(([value]) => value)).toEqual([25, -1]);

        report(30);
        report(10);
        report(100);
        jest.advanceTimersByTime(120);

        expect(onProgress.mock.calls.map(([value]) => value)).toEqual([25, -1, 30, 100]);
    });
});
