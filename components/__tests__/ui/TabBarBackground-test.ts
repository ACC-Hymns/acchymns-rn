import TabBarBackground, { useBottomTabOverflow } from '@/components/ui/TabBarBackground';

describe('TabBarBackground', () => {
    it('exports an undefined background and zero overflow', () => {
        expect(TabBarBackground).toBeUndefined();
        expect(useBottomTabOverflow()).toBe(0);
    });
});
