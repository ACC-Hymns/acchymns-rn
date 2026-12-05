import { act, renderHook } from '@testing-library/react-native';
import { useRouterPushOnce } from '@/hooks/useRouterPushOnce';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
    router: {
        push: (...args: unknown[]) => mockPush(...args),
    },
}));

describe('useRouterPushOnce', () => {
    beforeEach(() => {
        mockPush.mockClear();
        jest.useFakeTimers({
            doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'],
        });
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
    });

    it('pushes once until 400ms have passed', async () => {
        const rendered = await renderHook(() => useRouterPushOnce());

        await act(async () => {
            rendered.result.current('/first');
        });
        expect(mockPush).toHaveBeenCalledTimes(1);
        expect(mockPush).toHaveBeenCalledWith('/first');

        await act(async () => {
            rendered.result.current('/second');
        });
        expect(mockPush).toHaveBeenCalledTimes(1);

        await act(async () => {
            jest.advanceTimersByTime(399);
            rendered.result.current('/third');
        });
        expect(mockPush).toHaveBeenCalledTimes(1);

        await act(async () => {
            jest.advanceTimersByTime(1);
        });
        await act(async () => {
            rendered.result.current('/fourth');
        });
        expect(mockPush).toHaveBeenCalledTimes(2);
        expect(mockPush).toHaveBeenLastCalledWith('/fourth');
    });
});
