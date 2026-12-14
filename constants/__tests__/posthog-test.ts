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
        expect(config.autocapture).toEqual({ captureScreens: false });
        expect(config.options.host).toBe('https://us.i.posthog.com');
        expect(config.options.disabled).toBeUndefined();
        expect(config.options.bootstrap).toEqual({ distinctId: 'user-1' });
        expect(config.options.enableSessionReplay).toBe(true);
        expect(config.options.errorTracking).toEqual({
            autocapture: {
                uncaughtExceptions: true,
                unhandledRejections: true,
                console: ['error', 'warn'],
            },
        });
    });

    it('keeps launch alive when the key is missing', () => {
        const config = postHogProviderConfig(undefined, 'user-1');

        expect(config.projectToken).toBeUndefined();
        expect(config.apiKey).toBeUndefined();
        expect(config.client).toBeDefined();
        expect(config.options.disabled).toBe(true);
        expect(config.autocapture).toBe(false);

        expect(() => config.client?.debug(false)).not.toThrow();
        expect(() => config.client?.capture('hymn_viewed', {})).not.toThrow();
        expect(config.client?.getFeatureFlag('discover-page')).toBeUndefined();
        expect(config.client?.getFeatureFlagResult('discover-page')).toBeUndefined();
        expect(config.client?.getFeatureFlagPayload?.()).toBeUndefined();
        expect(config.client?.getFeatureFlags?.()).toEqual({});
        expect(config.client?.getAllFeatureFlags?.()).toEqual([]);

        const unsubscribe = config.client?.onFeatureFlags(() => undefined);
        expect(typeof unsubscribe).toBe('function');
        expect(() => unsubscribe?.()).not.toThrow();
    });

    it('treats an empty key the same as a missing key', () => {
        const config = postHogProviderConfig('', 'user-1');

        expect(config.projectToken).toBeUndefined();
        expect(config.apiKey).toBeUndefined();
        expect(config.client).toBe(postHogProviderConfig(undefined, 'user-1').client);
    });
});
