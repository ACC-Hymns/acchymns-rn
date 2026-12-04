jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

import { SettingsDivider } from '@/components/SettingsDivider';
import { render } from '@testing-library/react-native';
import { StyleSheet, View } from 'react-native';

describe('SettingsDivider', () => {
    it('uses a hairline height by default', async () => {
        const view = await render(<SettingsDivider color="#ccc" />);
        const style = StyleSheet.flatten(view.root.props.style);

        expect(style.height).toBe(StyleSheet.hairlineWidth);
        expect(style.backgroundColor).toBe('#ccc');
    });

    it('accepts a custom width and color', async () => {
        const view = await render(<SettingsDivider color="#123456" width={4} />);
        const style = StyleSheet.flatten(view.root.props.style);

        expect(style.height).toBe(4);
        expect(style.backgroundColor).toBe('#123456');
    });
});
