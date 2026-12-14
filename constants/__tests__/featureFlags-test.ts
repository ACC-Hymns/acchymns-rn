import { APP_FEATURE_FLAGS } from '@/constants/featureFlags';

describe('APP_FEATURE_FLAGS', () => {
    it('lists discover, hymnal covers, and the bottom accessory with labels', () => {
        expect(APP_FEATURE_FLAGS.map((flag) => flag.key)).toEqual([
            'discover-page',
            'hymnal-cover-images',
            'bottom-accessory',
        ]);

        for (const flag of APP_FEATURE_FLAGS) {
            expect(flag.label.length).toBeGreaterThan(0);
        }

        expect(APP_FEATURE_FLAGS).toEqual([
            { key: 'discover-page', label: 'Discover Page' },
            { key: 'hymnal-cover-images', label: 'Hymnal Cover Images' },
            { key: 'bottom-accessory', label: 'Bottom Accessory' },
        ]);
    });
});
