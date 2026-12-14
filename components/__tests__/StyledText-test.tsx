jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

import StyledText from '@/components/StyledText';
import { fontFamily } from '@/constants/assets';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

describe('StyledText', () => {
    it('renders children with the default font and font scale cap', async () => {
        await render(<StyledText>Body copy</StyledText>);

        const text = screen.getByText('Body copy');
        expect(text.props.maxFontSizeMultiplier).toBe(1.15);
        expect(StyleSheet.flatten(text.props.style).fontFamily).toBe(fontFamily.regular);
    });

    it('applies a custom font family', async () => {
        await render(<StyledText font_family={fontFamily.bold}>Bold copy</StyledText>);

        expect(StyleSheet.flatten(screen.getByText('Bold copy').props.style).fontFamily).toBe(fontFamily.bold);
    });
});
