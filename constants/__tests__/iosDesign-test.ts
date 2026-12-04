const mockConstants = {
    expoConfig: {} as {
        ios?: { infoPlist?: Record<string, unknown> };
        extra?: Record<string, unknown>;
    },
};

jest.mock('expo-constants', () => ({
    __esModule: true,
    default: mockConstants,
}));

import { Platform } from 'react-native';

const {
    isIOS26DesignDisabled,
    isIOS26DesignEnabled,
    isIOS26OrNewer,
} = require('@/constants/iosDesign') as typeof import('@/constants/iosDesign');

const originalOS = Object.getOwnPropertyDescriptor(Platform, 'OS');
const originalVersion = Object.getOwnPropertyDescriptor(Platform, 'Version');

function setPlatform(os: string, version: string | number) {
    Object.defineProperty(Platform, 'OS', {
        configurable: true,
        enumerable: true,
        writable: true,
        value: os,
    });
    Object.defineProperty(Platform, 'Version', {
        configurable: true,
        enumerable: true,
        writable: true,
        value: version,
    });
}

beforeEach(() => {
    mockConstants.expoConfig = {};
});

afterEach(() => {
    if (originalOS) {
        Object.defineProperty(Platform, 'OS', originalOS);
    }
    if (originalVersion) {
        Object.defineProperty(Platform, 'Version', originalVersion);
    }
});

describe('isIOS26OrNewer', () => {
    it('is false on android', () => {
        setPlatform('android', 26);
        expect(isIOS26OrNewer()).toBe(false);
    });

    it('is false on ios 18 and true on ios 26', () => {
        setPlatform('ios', 18);
        expect(isIOS26OrNewer()).toBe(false);

        setPlatform('ios', 26);
        expect(isIOS26OrNewer()).toBe(true);
    });

    it('is false when the ios version is not numeric', () => {
        setPlatform('ios', 'not-a-version');
        expect(isIOS26OrNewer()).toBe(false);
    });
});

describe('isIOS26DesignEnabled', () => {
    it('is false when the device is not on ios 26', () => {
        setPlatform('android', 26);
        expect(isIOS26DesignEnabled()).toBe(false);

        setPlatform('ios', 18);
        expect(isIOS26DesignEnabled()).toBe(false);
    });

    it('is true on ios 26 when compatibility is false or missing', () => {
        setPlatform('ios', 26);
        mockConstants.expoConfig = {};
        expect(isIOS26DesignEnabled()).toBe(true);

        mockConstants.expoConfig = {
            ios: { infoPlist: { UIDesignRequiresCompatibility: false } },
        };
        expect(isIOS26DesignEnabled()).toBe(true);
    });

    it('is false when the infoPlist flag is true', () => {
        setPlatform('ios', 26);
        mockConstants.expoConfig = {
            ios: { infoPlist: { UIDesignRequiresCompatibility: true } },
            extra: { uiDesignRequiresCompatibility: false },
        };

        expect(isIOS26DesignEnabled()).toBe(false);
    });

    it('uses extra.uiDesignRequiresCompatibility when infoPlist is not a boolean', () => {
        setPlatform('ios', 26);
        mockConstants.expoConfig = {
            ios: { infoPlist: { UIDesignRequiresCompatibility: 'yes' } },
            extra: { uiDesignRequiresCompatibility: true },
        };
        expect(isIOS26DesignEnabled()).toBe(false);

        mockConstants.expoConfig = {
            ios: { infoPlist: { UIDesignRequiresCompatibility: 'yes' } },
            extra: { uiDesignRequiresCompatibility: false },
        };
        expect(isIOS26DesignEnabled()).toBe(true);

        mockConstants.expoConfig = {
            ios: { infoPlist: { UIDesignRequiresCompatibility: 'yes' } },
            extra: { uiDesignRequiresCompatibility: 'yes' },
        };
        expect(isIOS26DesignEnabled()).toBe(true);
    });
});

describe('isIOS26DesignDisabled', () => {
    it('is true on ios when the ios 26 design is not enabled', () => {
        setPlatform('ios', 18);
        expect(isIOS26DesignDisabled()).toBe(true);

        setPlatform('ios', 26);
        mockConstants.expoConfig = {
            ios: { infoPlist: { UIDesignRequiresCompatibility: true } },
        };
        expect(isIOS26DesignDisabled()).toBe(true);
    });

    it('is false when the ios 26 design is enabled', () => {
        setPlatform('ios', 26);
        mockConstants.expoConfig = {
            ios: { infoPlist: { UIDesignRequiresCompatibility: false } },
        };
        expect(isIOS26DesignDisabled()).toBe(false);
    });

    it('is false on android', () => {
        setPlatform('android', 26);
        expect(isIOS26DesignDisabled()).toBe(false);
    });
});
