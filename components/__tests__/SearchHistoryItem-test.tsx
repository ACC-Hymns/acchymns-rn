jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

jest.mock('expo-haptics', () => ({
    impactAsync: jest.fn(),
    ImpactFeedbackStyle: { Light: 'light' },
}));

jest.mock('@react-native-vector-icons/ionicons', () => {
    const React = require('react');
    const { Text } = require('react-native');
    const Icon = ({ name }: { name: string }) => React.createElement(Text, null, name);
    return { __esModule: true, default: Icon };
});

import { SearchHistoryItem } from '@/components/SearchHistoryItem';
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { PanResponder, Pressable, TouchableOpacity } from 'react-native';

describe('SearchHistoryItem', () => {
    let captured: any;

    beforeEach(() => {
        captured = undefined;
        const original = PanResponder.create.bind(PanResponder);
        jest.spyOn(PanResponder, 'create').mockImplementation((config) => {
            captured = config;
            return original(config);
        });
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    async function renderItem() {
        const onPress = jest.fn();
        const onDelete = jest.fn();
        const onGestureStart = jest.fn();
        const onGestureEnd = jest.fn();
        const view = await render(
            <SearchHistoryItem
                item="amazing grace"
                onPress={onPress}
                onDelete={onDelete}
                onGestureStart={onGestureStart}
                onGestureEnd={onGestureEnd}
            />,
        );
        return { onPress, onDelete, onGestureStart, onGestureEnd, view };
    }

    it('shows the query and fires press and delete', async () => {
        const { onPress, onDelete } = await renderItem();

        expect(screen.getByText('amazing grace')).toBeTruthy();
        await fireEvent(screen.getByText('amazing grace'), 'click');
        await fireEvent(screen.getByText('trash-outline'), 'click');
        expect(onPress).toHaveBeenCalledTimes(1);
        expect(onDelete).toHaveBeenCalledTimes(1);
    });

    it('tracks a left swipe, a short release, a delete release, and termination', async () => {
        const { onDelete, onGestureStart, onGestureEnd } = await renderItem();

        captured.onPanResponderMove({}, { dx: -10 });
        expect(onGestureStart).toHaveBeenCalled();
        expect(Haptics.impactAsync).not.toHaveBeenCalled();

        captured.onPanResponderRelease({}, { dx: -60 });
        expect(onDelete).not.toHaveBeenCalled();
        expect(onGestureEnd).toHaveBeenCalledTimes(1);

        captured.onPanResponderMove({}, { dx: -210 });
        expect(Haptics.impactAsync).toHaveBeenCalled();
        captured.onPanResponderRelease({}, { dx: -210 });
        expect(onDelete).toHaveBeenCalledTimes(1);

        captured.onPanResponderTerminate();
        expect(onGestureEnd).toHaveBeenCalledTimes(3);
    });
});
