import { useContext } from 'react';
import * as PostHogReactNative from 'posthog-react-native';

import { isDeveloperSettingsEnabled } from '@/constants/build';
import { HymnalContext } from '@/constants/context';

type FeatureFlagHook = (flagKey: string) => boolean | string | undefined;

// PostHog 4 exports useFeatureFlag. PostHog 5 removed it and exports
// useFeatureFlagVariantKey. The installed package can be either one.
const postHogModule = PostHogReactNative as unknown as typeof PostHogReactNative & {
    useFeatureFlag?: FeatureFlagHook;
};

const useRemoteFeatureFlagHook: FeatureFlagHook =
    typeof postHogModule.useFeatureFlag === 'function'
        ? postHogModule.useFeatureFlag
        : PostHogReactNative.useFeatureFlagVariantKey;

export function useRemoteFeatureFlag(flagKey: string): boolean | string | undefined {
    return useRemoteFeatureFlagHook(flagKey);
}

export function isFeatureFlagEnabled(value: boolean | string | undefined): boolean {
    if (value === undefined) {
        return false;
    }

    if (typeof value === 'boolean') {
        return value;
    }

    if (value === 'true') {
        return true;
    }

    if (value === 'false') {
        return false;
    }

    return Boolean(value);
}

export function useAppFeatureFlag(flagKey: string): boolean | string | undefined {
    const context = useContext(HymnalContext);
    const remoteValue = useRemoteFeatureFlag(flagKey);

    if (isDeveloperSettingsEnabled(context?.developerMode)) {
        const override = context?.featureFlagOverrides?.[flagKey];
        if (override !== undefined) {
            return override;
        }
    }

    return remoteValue;
}
