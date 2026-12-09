import { postHogProviderConfig } from '@/constants/posthog';

describe('postHogProviderConfig', () => {
    it('uses the project key when one is configured', () => {
        const config = postHogProviderConfig('phc_test', 'user-1');

        expect(config.projectToken).toBe('phc_test');
        expect(config.client).toBeUndefined();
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
        expect(config.client).toBeDefined();
        expect(config.options.disabled).toBe(true);

        expect(() => config.client?.debug(false)).not.toThrow();
        expect(() => config.client?.capture('hymn_viewed', {})).not.toThrow();
        expect(config.client?.getFeatureFlag('discover-page')).toBeUndefined();
        expect(config.client?.getFeatureFlagResult('discover-page')).toBeUndefined();
        expect(config.client?.getAllFeatureFlags()).toEqual([]);

        const unsubscribe = config.client?.onFeatureFlags(() => undefined);
        expect(typeof unsubscribe).toBe('function');
        expect(() => unsubscribe?.()).not.toThrow();
    });

    it('treats an empty key the same as a missing key', () => {
        const config = postHogProviderConfig('', 'user-1');

        expect(config.projectToken).toBeUndefined();
        expect(config.client).toBe(postHogProviderConfig(undefined, 'user-1').client);
    });
});
