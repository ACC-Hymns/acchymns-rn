jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

jest.mock('expo-localization', () => ({
    getLocales: () => [{ languageCode: 'en' }],
}));

jest.mock('expo-linear-gradient', () => {
    const React = require('react');
    const { View } = require('react-native');
    return {
        LinearGradient: ({ children }: { children?: React.ReactNode }) => React.createElement(View, null, children),
    };
});

import {
    EcampSingingBannerCard,
    EcampSingingBannerStaticViewButton,
} from '@/components/EcampSingingBannerCard';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable } from 'react-native';

describe('EcampSingingBannerCard', () => {
    it('shows the camp label and hymnal name', async () => {
        await render(
            <EcampSingingBannerCard
                songNumber={12}
                hymnalLabel="Grace Hymnal"
                viewButton={<EcampSingingBannerStaticViewButton />}
            />,
        );

        expect(screen.getByText('EASTERN CAMP 2026')).toBeTruthy();
        expect(screen.getByText('12')).toBeTruthy();
        expect(screen.getByText('Grace Hymnal')).toBeTruthy();
        expect(screen.getByText('View')).toBeTruthy();
    });

    it('keeps the card when the hymnal label is missing', async () => {
        await render(<EcampSingingBannerCard songNumber={8} hymnalLabel={null} />);

        expect(screen.getByText('8')).toBeTruthy();
        expect(screen.queryByText('Grace Hymnal')).toBeNull();
    });

    it('fires the static view button press', async () => {
        const onPress = jest.fn();
        const view = await render(<EcampSingingBannerStaticViewButton onPress={onPress} />);

        await fireEvent(screen.getByText('View'), 'click');
        expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('renders the static view label without a press handler', async () => {
        const view = await render(<EcampSingingBannerStaticViewButton />);

        expect(screen.getByText('View')).toBeTruthy();
        expect(view.container.queryAll((node) => typeof node.props.onClick === 'function')).toHaveLength(0);
    });
});
