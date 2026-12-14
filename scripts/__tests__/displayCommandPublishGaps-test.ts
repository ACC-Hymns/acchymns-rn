import {
    createBibleCommand,
    createBrightnessCommand,
    createSongCommand,
} from '@/scripts/displayCommand';
import { runDisplayCommandPublish } from '@/scripts/displayCommandPublish';
import { HymnSignConnectionError } from '@/scripts/iotCredentials';

function song() {
    return createSongCommand({
        number: '15',
        bookMedium: 'Gospel Hymns',
        verses: [1],
        bookColor: '#fff',
    });
}

describe('runDisplayCommandPublish gaps', () => {
    const publishers = {
        publishAws: jest.fn(async () => undefined),
        publishHymnSign: jest.fn(async () => undefined),
        applyLocalState: jest.fn(),
    };

    beforeEach(() => {
        publishers.publishAws.mockReset();
        publishers.publishHymnSign.mockReset();
        publishers.applyLocalState.mockReset();
        publishers.publishAws.mockResolvedValue(undefined);
        publishers.publishHymnSign.mockResolvedValue(undefined);
    });

    it('fails an aws target when the church id is missing', async () => {
        const result = await runDisplayCommandPublish(
            createBibleCommand('John', '3:16'),
            { churchId: null, target: 'aws' },
            publishers,
        );

        expect(result.aws).toBe('failed');
        expect(result.errors.map((error) => error.message)).toEqual([
            'Church is not configured for AWS broadcast',
        ]);
        expect(publishers.publishAws).not.toHaveBeenCalled();
    });

    it('wraps a non-Error thrown by the aws publisher', async () => {
        publishers.publishAws.mockRejectedValueOnce('aws offline');

        const result = await runDisplayCommandPublish(
            song(),
            { churchId: 'church-1', target: 'aws' },
            publishers,
        );

        expect(result.aws).toBe('failed');
        expect(result.errors).toHaveLength(1);
        expect(result.errors[0]).toBeInstanceOf(Error);
        expect(result.errors[0].message).toBe('aws offline');
    });

    it('skips HymnSign when a non-bible command has no church id', async () => {
        const result = await runDisplayCommandPublish(
            createBrightnessCommand(80, 40),
            { churchId: null, target: 'hymnsign' },
            publishers,
        );

        expect(result.hymnSign).toBe('skipped');
        expect(result.hymnSignSkippedReason).toBe('not_configured');
        expect(result.errors[0]).toBeInstanceOf(HymnSignConnectionError);
        expect(result.errors[0].message).toBe('Church is not configured for HymnSign');
        expect(publishers.publishHymnSign).not.toHaveBeenCalled();
    });

    it('applies local state after a HymnSign song publish', async () => {
        const command = song();
        const result = await runDisplayCommandPublish(
            command,
            { churchId: 'church-1', target: 'hymnsign' },
            publishers,
        );

        expect(result.hymnSign).toBe('success');
        expect(publishers.publishHymnSign).toHaveBeenCalledWith('church-1', command);
        expect(publishers.applyLocalState).toHaveBeenCalledTimes(1);
        expect(publishers.applyLocalState).toHaveBeenCalledWith(command);
    });

    it('wraps a non-Error thrown by the HymnSign publisher', async () => {
        publishers.publishHymnSign.mockRejectedValueOnce('sign offline');

        const result = await runDisplayCommandPublish(
            song(),
            { churchId: 'church-1', target: 'hymnsign' },
            publishers,
        );

        expect(result.hymnSign).toBe('failed');
        expect(result.errors).toHaveLength(1);
        expect(result.errors[0]).toBeInstanceOf(Error);
        expect(result.errors[0].message).toBe('sign offline');
        expect(publishers.applyLocalState).not.toHaveBeenCalled();
    });

    it('records aws and HymnSign success for target both', async () => {
        const command = song();
        const result = await runDisplayCommandPublish(
            command,
            { churchId: 'church-1', target: 'both' },
            publishers,
        );

        expect(result.aws).toBe('success');
        expect(result.hymnSign).toBe('success');
        expect(result.errors).toEqual([]);
        expect(publishers.publishAws).toHaveBeenCalledWith('church-1', command);
        expect(publishers.publishHymnSign).toHaveBeenCalledWith('church-1', command);
        expect(publishers.applyLocalState).toHaveBeenCalledWith(command);
    });
});
