import { Alert } from 'react-native';

import { HymnalContextType } from '@/constants/context';
import { PublishDisplayCommandResult } from '@/scripts/displayCommandPublish';
import { createSongCommand } from '@/scripts/displayCommand';
import { publishDisplayCommand } from '@/scripts/broadcastDispatcher';
import { publishFromContext, reportBroadcastResult } from '@/scripts/broadcastPublish';

jest.mock('@/scripts/broadcastDispatcher', () => ({
    publishDisplayCommand: jest.fn(),
}));

const publish = publishDisplayCommand as jest.Mock;
const i18n = { t: (key: string) => key };

function result(partial: Partial<PublishDisplayCommandResult> = {}): PublishDisplayCommandResult {
    return {
        aws: 'skipped',
        hymnSign: 'skipped',
        errors: [],
        ...partial,
    };
}

describe('broadcast results', () => {
    beforeEach(() => {
        jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
        publish.mockReset();
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('alerts when a bible command skips HymnSign', () => {
        const skipped = result({ hymnSignSkippedReason: 'bible' });

        reportBroadcastResult(skipped, i18n, 'hymnsign');
        reportBroadcastResult(skipped, i18n, 'both');

        expect(Alert.alert).toHaveBeenCalledTimes(2);
        expect(Alert.alert).toHaveBeenNthCalledWith(1, 'broadcastBibleHymnSignSkipped');
        expect(Alert.alert).toHaveBeenNthCalledWith(2, 'broadcastBibleHymnSignSkipped');
    });

    it('does not alert the bible skip for an aws-only target', () => {
        reportBroadcastResult(
            result({ hymnSignSkippedReason: 'bible' }),
            i18n,
            'aws',
        );

        expect(Alert.alert).not.toHaveBeenCalled();
    });

    it('joins publish errors under broadcastFailed', () => {
        reportBroadcastResult(result({
            aws: 'failed',
            errors: [new Error('aws down'), new Error('iot down')],
        }), i18n, 'aws');

        expect(Alert.alert).toHaveBeenCalledWith('broadcastFailed', 'aws down\niot down');
    });

    it('does not alert when nothing failed and bible was not skipped', () => {
        reportBroadcastResult(result({
            aws: 'success',
            hymnSign: 'success',
        }), i18n, 'both');

        expect(Alert.alert).not.toHaveBeenCalled();
    });

    it('publishes with context options and reports the result', async () => {
        const command = createSongCommand({
            number: '8',
            bookMedium: 'Hymns',
            verses: [1],
            bookColor: '#fff',
        });
        const published = result({
            aws: 'failed',
            errors: [new Error('offline'), new Error('timeout')],
        });
        publish.mockResolvedValue(published);
        const context = { broadcastingChurch: 'church-1' } as HymnalContextType;

        await expect(publishFromContext(context, command, i18n)).resolves.toBe(published);
        expect(publish).toHaveBeenCalledWith(command, {
            churchId: 'church-1',
            target: 'aws',
        });
        expect(Alert.alert).toHaveBeenCalledWith('broadcastFailed', 'offline\ntimeout');
    });
});
