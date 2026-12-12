import { postHogProviderConfig, readPostHogApiKey } from '@/constants/posthog';

describe('readPostHogApiKey', () => {
    const originalKey = process.env.EXPO_PUBLIC_POSTHOG_KEY;
    const originalApiKey = process.env.EXPO_PUBLIC_POSTHOG_API_KEY;

    afterEach(() => {
        if (originalKey === undefined) {
            delete process.env.EXPO_PUBLIC_POSTHOG_KEY;
        } else {
            process.env.EXPO_PUBLIC_POSTHOG_KEY = originalKey;
        }
        if (originalApiKey === undefined) {
            delete process.env.EXPO_PUBLIC_POSTHOG_API_KEY;
        } else {
            process.env.EXPO_PUBLIC_POSTHOG_API_KEY = originalApiKey;
        }
    });

    it('reads the legacy project key', () => {
        process.env.EXPO_PUBLIC_POSTHOG_KEY = 'phc_legacy';
        delete process.env.EXPO_PUBLIC_POSTHOG_API_KEY;
        expect(readPostHogApiKey()).toBe('phc_legacy');
    });

    it('falls back to the EAS integration key', () => {
        delete process.env.EXPO_PUBLIC_POSTHOG_KEY;
        process.env.EXPO_PUBLIC_POSTHOG_API_KEY = 'phc_eas';
        expect(readPostHogApiKey()).toBe('phc_eas');
    });
});

describe('postHogProviderConfig', () => {
    it('passes the project token under both PostHog prop names', () => {
        const config = postHogProviderConfig('phc_test', 'user-1');
        expect(config.projectToken).toBe('phc_test');
        expect(config.apiKey).toBe('phc_test');
        expect(config.client).toBeUndefined();
        expect(config.options.bootstrap).toEqual({ distinctId: 'user-1' });
    });

    it('uses a stand-in client when the key is missing so launch does not throw', () => {
        const config = postHogProviderConfig(undefined, 'user-1');
        expect(config.projectToken).toBeUndefined();
        expect(config.apiKey).toBeUndefined();
        expect(config.client?.getFeatureFlag('discover-page')).toBeUndefined();
        expect(config.client?.getFeatureFlagResult('discover-page')).toBeUndefined();
        expect(config.client?.getFeatureFlags?.()).toEqual({});
        expect(typeof config.client?.onFeatureFlags(() => undefined)).toBe('function');
    });
});
