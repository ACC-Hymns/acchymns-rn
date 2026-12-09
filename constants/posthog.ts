import type { PostHog, PostHogOptions } from 'posthog-react-native';

export const POSTHOG_HOST = 'https://us.i.posthog.com';

export type PostHogProviderConfig = {
    projectToken?: string;
    client?: PostHog;
    options: PostHogOptions;
};

/**
 * Store builds inline the project key at bundle time. When that variable
 * is missing, constructing PostHogProvider with a real client throws during the
 * first render and Android kills the process. This stand-in satisfies the hooks
 * that read the client and does not open a network connection.
 */
const disabledPostHogClient = {
    debug() {},
    identify() {},
    capture() {},
    async optIn() {},
    async optOut() {},
    getFeatureFlag() {
        return undefined;
    },
    getFeatureFlagResult() {
        return undefined;
    },
    getAllFeatureFlags() {
        return [];
    },
    onFeatureFlags() {
        return () => {};
    },
} as unknown as PostHog;

let missingKeyLogged = false;

function presentEnv(value: string | undefined): string | undefined {
    if (typeof value === 'string' && value.length > 0) {
        return value;
    }
    return undefined;
}

export function readPostHogApiKey(): string | undefined {
    // Static `process.env.EXPO_PUBLIC_*` access is required. Expo inlines those
    // at bundle time and leaves `process.env[name]` undefined in the app.
    // The app has always used EXPO_PUBLIC_POSTHOG_KEY. `eas integrations:posthog:connect`
    // writes the same project key as EXPO_PUBLIC_POSTHOG_API_KEY.
    const key = presentEnv(process.env.EXPO_PUBLIC_POSTHOG_KEY)
        ?? presentEnv(process.env.EXPO_PUBLIC_POSTHOG_API_KEY);
    if (key) {
        return key;
    }

    if (!missingKeyLogged) {
        missingKeyLogged = true;
        console.error('EXPO_PUBLIC_POSTHOG_KEY is not set. Analytics and remote feature flags are off.');
    }
    return undefined;
}

export function postHogProviderConfig(apiKey: string | undefined, stableUserId: string): PostHogProviderConfig {
    if (!apiKey) {
        return {
            client: disabledPostHogClient,
            options: {
                host: POSTHOG_HOST,
                disabled: true,
            },
        };
    }

    return {
        projectToken: apiKey,
        options: {
            host: POSTHOG_HOST,
            bootstrap: {
                distinctId: stableUserId,
            },
            enableSessionReplay: true,
            errorTracking: {
                autocapture: {
                  uncaughtExceptions: true,
                  unhandledRejections: true,
                  console: ['error', 'warn'],
                },
              },
        },
    };
}
