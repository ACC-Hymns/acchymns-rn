jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

jest.mock('expo-router', () => {
    const setOptions = jest.fn();
    return {
        useNavigation: () => ({ setOptions }),
        router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
        usePathname: () => '/',
        useLocalSearchParams: () => ({}),
        useRouter: () => ({ back: jest.fn() }),
        __navigation: { setOptions },
    };
});

import { useScripturePickerScrollHeader } from '@/components/scripturePicker/useScripturePickerScrollHeader';
import { act, renderHook } from '@testing-library/react-native';
import * as expoRouter from 'expo-router';

const setOptions = (expoRouter as any).__navigation.setOptions as jest.Mock;

describe('useScripturePickerScrollHeader', () => {
    beforeEach(() => {
        setOptions.mockClear();
    });

    it('sets the header and toggles the shadow from scroll offset', async () => {
        const { result } = await renderHook(() => useScripturePickerScrollHeader());

        expect(setOptions).toHaveBeenCalledWith(expect.objectContaining({
            headerTransparent: false,
            headerShadowVisible: false,
        }));

        await act(async () => {
            result.current({ nativeEvent: { contentOffset: { y: 12 } } } as any);
        });
        expect(setOptions).toHaveBeenCalledWith({ headerShadowVisible: true });

        await act(async () => {
            result.current({ nativeEvent: { contentOffset: { y: 0 } } } as any);
        });
        expect(setOptions).toHaveBeenCalledWith({ headerShadowVisible: false });
    });
});
