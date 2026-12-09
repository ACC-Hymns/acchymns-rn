// Learn more https://docs.expo.io/guides/customizing-metro
// getPostHogExpoConfig tags each bundle with a debug id so EAS Build can upload
// Hermes source maps. See https://docs.expo.dev/guides/using-posthog#source-maps
const { getPostHogExpoConfig } = require('posthog-react-native/metro');

const {
    wrapWithReanimatedMetroConfig,
} = require('react-native-reanimated/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getPostHogExpoConfig(__dirname);

const { transformer, resolver } = config;

config.transformer = {
    ...transformer,
    babelTransformerPath: require.resolve("react-native-svg-transformer/expo")
};
config.resolver = {
    ...resolver,
    assetExts: resolver.assetExts.filter((ext) => ext !== "svg"),
    sourceExts: [...resolver.sourceExts, "svg"]
};

module.exports = wrapWithReanimatedMetroConfig(config);
