jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

jest.mock('posthog-react-native', () => {
    const posthog = {
        identify: jest.fn(),
        reset: jest.fn(),
        getAllFeatureFlags: jest.fn(() => undefined),
        onFeatureFlags: jest.fn((callback: () => void) => {
            posthog.flagsCallback = callback;
            return jest.fn();
        }),
        flagsCallback: undefined as undefined | (() => void),
    };
    return {
        usePostHog: () => posthog,
        useFeatureFlagVariantKey: jest.fn(),
        __posthog: posthog,
    };
});

import { PostHogIdentity } from '@/components/PostHogIdentity';
import { act, render } from '@testing-library/react-native';
import * as posthogModule from 'posthog-react-native';

const posthog = (posthogModule as any).__posthog as {
    identify: jest.Mock;
    reset: jest.Mock;
    getAllFeatureFlags: jest.Mock;
    onFeatureFlags: jest.Mock;
    flagsCallback?: () => void;
};

describe('PostHogIdentity', () => {
    beforeEach(() => {
        jest.useFakeTimers();
        posthog.identify.mockClear();
        posthog.reset.mockClear();
        posthog.getAllFeatureFlags.mockReset();
        posthog.getAllFeatureFlags.mockReturnValue(undefined);
        posthog.onFeatureFlags.mockClear();
        posthog.flagsCallback = undefined;
    });

    afterEach(() => {
        jest.runOnlyPendingTimers();
        jest.useRealTimers();
    });

    it('identifies the current user and the next user id', async () => {
        posthog.getAllFeatureFlags.mockReturnValue([{ key: 'ready', enabled: true, variant: true, payload: null }]);
        const onFeatureFlagsReady = jest.fn();
        const view = await render(
            <PostHogIdentity stableUserId="user-a" onFeatureFlagsReady={onFeatureFlagsReady} />,
        );

        expect(view.toJSON()).toBeNull();
        expect(posthog.identify).toHaveBeenCalledWith('user-a');
        expect(onFeatureFlagsReady).toHaveBeenCalledTimes(1);

        await view.rerender(<PostHogIdentity stableUserId="user-b" onFeatureFlagsReady={onFeatureFlagsReady} />);
        expect(posthog.identify).toHaveBeenCalledWith('user-b');
    });

    it('calls the flags callback and the timeout fallback', async () => {
        const onFeatureFlagsReady = jest.fn();
        await render(<PostHogIdentity stableUserId="user-c" onFeatureFlagsReady={onFeatureFlagsReady} />);

        expect(onFeatureFlagsReady).not.toHaveBeenCalled();
        await act(async () => {
            posthog.flagsCallback?.();
        });
        expect(onFeatureFlagsReady).toHaveBeenCalledTimes(1);

        await act(async () => {
            jest.advanceTimersByTime(4000);
        });
        expect(onFeatureFlagsReady).toHaveBeenCalledTimes(2);
    });
});
