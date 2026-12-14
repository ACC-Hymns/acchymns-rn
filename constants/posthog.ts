import type { PostHog, PostHogOptions } from 'posthog-react-native';

export const POSTHOG_HOST = 'https://us.i.posthog.com';

type LaunchPostHogClient = PostHog & {
    getFeatureFlagPayload?: () => unknown;
    getFeatureFlags?: () => Record<string, unknown> | undefined;
    getAllFeatureFlags?: () => unknown[] | undefined;
};

export type PostHogProviderConfig = {
    /** Read by posthog-react-native 5. */
    projectToken?: string;
    /** Read by posthog-react-native 4. Ignored by version 5. */
    apiKey?: string;
    client?: LaunchPostHogClient;
    options: PostHogOptions;
    autocapture: false | { captureScreens: false };
};

/**
 * Store builds inline the project key at bundle time. PostHog throws during
 * the first render when neither a project key nor a client is set, which kills
 * the process on launch. This stand-in satisfies the flag hooks and does not
 * open a network connection.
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
    getFeatureFlagPayload() {
        return undefined;
    },
    getFeatureFlags() {
        return {};
    },
    getAllFeatureFlags() {
        return [];
    },
    onFeatureFlags() {
        return () => {};
    },
} as unknown as LaunchPostHogClient;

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
            autocapture: false,
        };
    }

    return {
        projectToken: apiKey,
        apiKey,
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
        autocapture: { captureScreens: false },
    };
}
