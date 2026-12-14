#!/usr/bin/env node

/**
 * Build for a platform/profile and submit to the store (cloud or local).
 *
 * Usage:
 *   npm run release -- --platform ios --profile production
 *   npm run release -- -p android --profile production --local
 *   npm run release -- -p ios --profile preview --no-submit
 */

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const BUILD_PROFILES = new Set(['development', 'preview', 'production']);
const PLATFORMS = new Set(['ios', 'android']);
const DIST_DIR = path.join(process.cwd(), 'dist', 'eas-release');
const EAS_JSON_PATH = path.join(process.cwd(), 'eas.json');
const APP_JSON_PATH = path.join(process.cwd(), 'app.json');
const DEFAULT_APPLE_TEAM_ID = 'AVS62V4S24';

function printHelp() {
    console.log(`
Build and submit with EAS (profile must exist in eas.json).

Usage:
  npm run release -- --platform <ios|android> --profile <name> [options]

Options:
  -p, --platform <ios|android>   Required
  --profile <name>               Required (development | preview | production)
  --local                        Build on this machine, then submit the artifact
  --no-submit                    Build only; skip App Store / Play submission
  --interactive                  Allow EAS prompts (default: non-interactive)
  -h, --help                     Show this help

Examples:
  npm run release -- --platform ios --profile production
  npm run release -- -p android --profile production --local
  npm run release -- -p ios --profile preview --no-submit
`);
}

function parseArgs(argv) {
    const result = {
        platform: null,
        profile: null,
        local: false,
        submit: true,
        nonInteractive: true,
        help: false,
    };

    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        switch (arg) {
            case '--platform':
            case '-p':
                result.platform = argv[++i];
                break;
            case '--profile':
                result.profile = argv[++i];
                break;
            case '--local':
                result.local = true;
                break;
            case '--no-submit':
                result.submit = false;
                break;
            case '--interactive':
                result.nonInteractive = false;
                break;
            case '--help':
            case '-h':
                result.help = true;
                break;
            default:
                console.error(`Unknown argument: ${arg}`);
                result.help = true;
                break;
        }
    }

    return result;
}

function readJson(filePath) {
    try {
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch {
        return null;
    }
}

function resolveAppleTeamId(profile) {
    const easJson = readJson(EAS_JSON_PATH);
    const fromProfile = easJson?.submit?.[profile]?.ios?.appleTeamId;
    if (typeof fromProfile === 'string' && fromProfile.length > 0) {
        return { appleTeamId: fromProfile, source: `eas.json submit.${profile}.ios.appleTeamId` };
    }

    const fromAnyProfile = Object.values(easJson?.submit ?? {})
        .map((entry) => entry?.ios?.appleTeamId)
        .find((teamId) => typeof teamId === 'string' && teamId.length > 0);
    if (fromAnyProfile) {
        return { appleTeamId: fromAnyProfile, source: 'eas.json submit.*.ios.appleTeamId' };
    }

    const fromAppJson = readJson(APP_JSON_PATH)?.expo?.ios?.appleTeamId;
    if (typeof fromAppJson === 'string' && fromAppJson.length > 0) {
        return { appleTeamId: fromAppJson, source: 'app.json expo.ios.appleTeamId' };
    }

    return { appleTeamId: DEFAULT_APPLE_TEAM_ID, source: 'default Apple Team ID' };
}

function runEas(args, extraEnv = {}) {
    const result = spawnSync('eas', args, {
        stdio: 'inherit',
        env: { ...process.env, ...extraEnv },
    });
    if (result.error) {
        console.error(result.error.message);
        console.error('Is eas-cli installed? Try: npm i -g eas-cli');
        process.exit(1);
    }
    if (result.status !== 0) {
        process.exit(result.status ?? 1);
    }
}

function artifactExtension(platform, profile) {
    if (platform === 'ios') {
        return 'ipa';
    }
    if (profile === 'development') {
        return 'apk';
    }
    return 'aab';
}

function main() {
    const args = parseArgs(process.argv.slice(2));

    if (args.help || !args.platform || !args.profile) {
        printHelp();
        process.exit(args.help ? 0 : 1);
    }

    if (!PLATFORMS.has(args.platform)) {
        console.error(`Invalid platform "${args.platform}". Use ios or android.`);
        process.exit(1);
    }

    if (!BUILD_PROFILES.has(args.profile)) {
        console.error(
            `Invalid profile "${args.profile}". Use one of: ${[...BUILD_PROFILES].join(', ')}.`,
        );
        process.exit(1);
    }

    const easFlags = args.nonInteractive ? ['--non-interactive'] : [];
    const easEnv = {};
    if (args.platform === 'ios') {
        const { appleTeamId, source } = resolveAppleTeamId(args.profile);
        easEnv.EXPO_APPLE_TEAM_ID = appleTeamId;
        console.log(`Using Apple Team ID ${appleTeamId} (${source})`);
    }

    if (args.local) {
        fs.mkdirSync(DIST_DIR, { recursive: true });
        const ext = artifactExtension(args.platform, args.profile);
        const outputPath = path.join(DIST_DIR, `build.${ext}`);

        console.log(`\n→ Local EAS build (${args.platform}, profile: ${args.profile})\n`);
        runEas([
            'build',
            '--platform',
            args.platform,
            '--profile',
            args.profile,
            '--local',
            '--output',
            outputPath,
            ...easFlags,
        ], easEnv);

        if (!args.submit) {
            console.log(`\n✓ Build saved to ${outputPath}\n`);
            return;
        }

        if (!fs.existsSync(outputPath)) {
            console.error(`Expected artifact not found: ${outputPath}`);
            process.exit(1);
        }

        console.log(`\n→ Submitting ${outputPath}\n`);
        runEas([
            'submit',
            '--platform',
            args.platform,
            '--profile',
            args.profile,
            '--path',
            outputPath,
            ...easFlags,
        ], easEnv);
    } else {
        const buildArgs = [
            'build',
            '--platform',
            args.platform,
            '--profile',
            args.profile,
            ...easFlags,
        ];

        if (args.submit) {
            buildArgs.push('--submit');
        }

        console.log(
            `\n→ EAS cloud build (${args.platform}, profile: ${args.profile}${args.submit ? ', auto-submit' : ''})\n`,
        );
        runEas(buildArgs, easEnv);
    }

    console.log('\n✓ Done\n');
}

main();
