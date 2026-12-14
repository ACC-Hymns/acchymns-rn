import React from 'react';
import { Appearance } from 'react-native';

jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        multiGet: jest.fn(async () => []),
        multiSet: jest.fn(async () => undefined),
        multiRemove: jest.fn(async () => undefined),
        getItem: jest.fn(async () => null),
        setItem: jest.fn(async () => undefined),
        removeItem: jest.fn(async () => undefined),
    },
}));

jest.mock('@/scripts/broadcast', () => ({
    validate_token: jest.fn(async () => ({ status: 200 })),
}));
import { act, renderHook } from '@testing-library/react-native';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useColorScheme as useWebColorScheme } from '../useColorScheme.web';
import { PreferencesContext } from '@/hooks/usePreferences';

const mockUseRNColorScheme = jest.fn((): 'light' | 'dark' | null => 'light');

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
    __esModule: true,
    default: () => mockUseRNColorScheme(),
}));

const appearanceListeners: Array<() => void> = [];
const removeAppearanceListener = jest.fn();

function withTheme(themeOverride: string | null) {
    return function ThemeWrapper({ children }: { children: React.ReactNode }) {
        return React.createElement(
            PreferencesContext.Provider,
            { value: { themeOverride } as never },
            children,
        );
    };
}

beforeAll(() => {
    jest.spyOn(Appearance, 'getColorScheme').mockReturnValue('light');
    jest.spyOn(Appearance, 'addChangeListener').mockImplementation((listener) => {
        appearanceListeners.push(listener as () => void);
        return { remove: removeAppearanceListener };
    });
});

afterAll(() => {
    jest.restoreAllMocks();
});

beforeEach(() => {
    appearanceListeners.length = 0;
    removeAppearanceListener.mockClear();
    mockUseRNColorScheme.mockReset();
    mockUseRNColorScheme.mockReturnValue('light');
    jest.mocked(Appearance.getColorScheme).mockReturnValue('light');
});

describe('useColorScheme', () => {
    it('lets a light or dark override win over the system scheme', async () => {
        mockUseRNColorScheme.mockReturnValue('dark');
        jest.mocked(Appearance.getColorScheme).mockReturnValue('dark');

        const light = await renderHook(() => useColorScheme(), {
            wrapper: withTheme('light'),
        });
        expect(light.result.current).toBe('light');

        const dark = await renderHook(() => useColorScheme(), {
            wrapper: withTheme('dark'),
        });
        expect(dark.result.current).toBe('dark');
    });

    it('uses the system scheme when the override is system or null', async () => {
        mockUseRNColorScheme.mockReturnValue('dark');
        jest.mocked(Appearance.getColorScheme).mockReturnValue('light');

        const system = await renderHook(() => useColorScheme(), {
            wrapper: withTheme('system'),
        });
        expect(system.result.current).toBe('dark');

        const missing = await renderHook(() => useColorScheme(), {
            wrapper: withTheme(null),
        });
        expect(missing.result.current).toBe('dark');
    });

    it('falls back to Appearance when the system hook returns null', async () => {
        mockUseRNColorScheme.mockReturnValue(null);
        jest.mocked(Appearance.getColorScheme).mockReturnValue('dark');

        const rendered = await renderHook(() => useColorScheme(), {
            wrapper: withTheme(null),
        });

        expect(rendered.result.current).toBe('dark');
    });

    it('returns light when the system scheme and Appearance are both null', async () => {
        mockUseRNColorScheme.mockReturnValue(null);
        jest.mocked(Appearance.getColorScheme).mockReturnValue(null);

        const rendered = await renderHook(() => useColorScheme(), {
            wrapper: withTheme(null),
        });

        expect(rendered.result.current).toBe('light');
    });
});

describe('useColorScheme web', () => {
    it('lets a light or dark override win', async () => {
        jest.mocked(Appearance.getColorScheme).mockReturnValue('dark');

        const light = await renderHook(() => useWebColorScheme(), {
            wrapper: withTheme('light'),
        });
        expect(light.result.current).toBe('light');

        const dark = await renderHook(() => useWebColorScheme(), {
            wrapper: withTheme('dark'),
        });
        expect(dark.result.current).toBe('dark');
    });

    it('follows the system scheme for system and null overrides', async () => {
        jest.mocked(Appearance.getColorScheme).mockReturnValue('dark');
        const dark = await renderHook(() => useWebColorScheme(), {
            wrapper: withTheme('system'),
        });
        expect(dark.result.current).toBe('dark');

        jest.mocked(Appearance.getColorScheme).mockReturnValue('light');
        const light = await renderHook(() => useWebColorScheme(), {
            wrapper: withTheme(null),
        });
        expect(light.result.current).toBe('light');

        jest.mocked(Appearance.getColorScheme).mockReturnValue(null);
        const missing = await renderHook(() => useWebColorScheme(), {
            wrapper: withTheme(null),
        });
        expect(missing.result.current).toBe('light');
    });

    it('subscribes to Appearance and removes the listener on unmount', async () => {
        jest.mocked(Appearance.getColorScheme).mockReturnValue('light');
        const rendered = await renderHook(() => useWebColorScheme(), {
            wrapper: withTheme(null),
        });
        expect(rendered.result.current).toBe('light');
        expect(Appearance.addChangeListener).toHaveBeenCalled();
        expect(appearanceListeners.length).toBeGreaterThan(0);

        jest.mocked(Appearance.getColorScheme).mockReturnValue('dark');
        await act(async () => {
            appearanceListeners.forEach((listener) => listener());
        });
        expect(rendered.result.current).toBe('dark');

        await rendered.unmount();
        expect(removeAppearanceListener).toHaveBeenCalled();
    });
});
