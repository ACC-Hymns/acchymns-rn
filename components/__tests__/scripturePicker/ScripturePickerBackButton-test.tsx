jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

jest.mock('expo-router', () => {
    const back = jest.fn();
    return {
        router: { back, push: jest.fn(), replace: jest.fn() },
        usePathname: () => '/',
        useLocalSearchParams: () => ({}),
        useRouter: () => ({ back }),
        __router: { back },
    };
});

jest.mock('@/constants/iosDesign', () => ({
    isIOS26DesignDisabled: jest.fn(() => true),
}));

jest.mock('@react-native-vector-icons/ionicons', () => {
    const React = require('react');
    const { Text } = require('react-native');
    const Icon = ({ name }: { name: string }) => React.createElement(Text, null, name);
    return { __esModule: true, default: Icon };
});

import ScripturePickerBackButton from '@/components/scripturePicker/ScripturePickerBackButton';
import { isIOS26DesignDisabled } from '@/constants/iosDesign';
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as expoRouter from 'expo-router';

const back = (expoRouter as any).__router.back as jest.Mock;
const designDisabled = isIOS26DesignDisabled as jest.Mock;

afterEach(() => {
    back.mockClear();
});

describe('ScripturePickerBackButton', () => {
    it('uses chevron-back when iOS 26 design is disabled and goes back', async () => {
        designDisabled.mockReturnValue(true);
        await render(<ScripturePickerBackButton />);

        expect(screen.getByText('chevron-back')).toBeTruthy();
        await fireEvent(screen.getByText('chevron-back'), 'click');
        expect(back).toHaveBeenCalledTimes(1);
    });

    it('uses the outline chevron when iOS 26 design is enabled', async () => {
        designDisabled.mockReturnValue(false);
        await render(<ScripturePickerBackButton />);

        expect(screen.getByText('chevron-back-outline')).toBeTruthy();
        await fireEvent(screen.getByText('chevron-back-outline'), 'click');
        expect(back).toHaveBeenCalledTimes(1);
    });
});
