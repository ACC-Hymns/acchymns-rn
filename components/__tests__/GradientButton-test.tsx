jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

jest.mock('expo-linear-gradient', () => {
    const React = require('react');
    const { View } = require('react-native');
    return {
        LinearGradient: ({ children }: { children?: React.ReactNode }) => React.createElement(View, null, children),
    };
});

jest.mock('expo-image', () => {
    const React = require('react');
    const { View } = require('react-native');
    return {
        Image: ({ onError, source }: { onError?: () => void; source?: string }) =>
            React.createElement(View, { testID: `cover:${source}`, onError }),
    };
});

import GradientButton from '@/components/GradientButton';
import { fireEvent, render, screen } from '@testing-library/react-native';

const buttonProps = {
    primaryColor: '#111111',
    secondaryColor: '#222222',
};

async function pressTitle(title: string) {
    await fireEvent(screen.getByText(title), 'click');
}

async function longPressTitle(title: string) {
    await fireEvent(screen.getByText(title), 'longPress');
}

describe('GradientButton', () => {
    it('shows the title and fires press and long press', async () => {
        const onPress = jest.fn();
        const onLongPress = jest.fn();
        await render(
            <GradientButton
                {...buttonProps}
                title="Open hymnal"
                onPress={onPress}
                onLongPress={onLongPress}
            />,
        );

        expect(screen.getByText('Open hymnal')).toBeTruthy();
        await pressTitle('Open hymnal');
        await longPressTitle('Open hymnal');
        expect(onPress).toHaveBeenCalledTimes(1);
        expect(onLongPress).toHaveBeenCalledTimes(1);
    });

    it('renders a cover image', async () => {
        const url = 'https://covers.example/visible-grace.png';
        await render(<GradientButton {...buttonProps} title="Grace" coverImageUrl={url} />);

        expect(screen.getByTestId(`cover:${url}`)).toBeTruthy();
        expect(screen.getByText('Grace')).toBeTruthy();
    });

    it('hides a failed cover and keeps it hidden after remount', async () => {
        const url = 'https://covers.example/failed-grace-unique.png';
        const first = await render(<GradientButton {...buttonProps} title="Grace" coverImageUrl={url} />);

        await fireEvent(screen.getByTestId(`cover:${url}`), 'error');
        expect(screen.queryByTestId(`cover:${url}`)).toBeNull();
        expect(screen.getByText('Grace')).toBeTruthy();

        await first.unmount();
        await render(<GradientButton {...buttonProps} title="Grace again" coverImageUrl={url} />);
        expect(screen.queryByTestId(`cover:${url}`)).toBeNull();
        expect(screen.getByText('Grace again')).toBeTruthy();
    });
});
