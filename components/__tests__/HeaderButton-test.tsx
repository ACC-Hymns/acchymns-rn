jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

import { HeaderButton } from '@/components/HeaderButton';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

describe('HeaderButton', () => {
    it('renders children and calls onPress', async () => {
        const onPress = jest.fn();
        const view = await render(
            <HeaderButton onPress={onPress}>
                <Text>Done</Text>
            </HeaderButton>,
        );

        expect(screen.getByText('Done')).toBeTruthy();
        await fireEvent(screen.getByText('Done'), 'click');
        expect(onPress).toHaveBeenCalledTimes(1);
    });
});
