import { makeScripturePickerStyles } from '@/components/scripturePicker/scripturePickerStyles';

describe('makeScripturePickerStyles', () => {
    it('returns screen and tile styles for light and dark', () => {
        const light = makeScripturePickerStyles('light');
        const dark = makeScripturePickerStyles('dark');

        expect(light.screen).toEqual(expect.any(Object));
        expect(light.tile).toEqual(expect.any(Object));
        expect(dark.screen).toEqual(expect.any(Object));
        expect(dark.tile).toEqual(expect.any(Object));
        expect(light.screen.backgroundColor).not.toBe(dark.screen.backgroundColor);
    });
});
