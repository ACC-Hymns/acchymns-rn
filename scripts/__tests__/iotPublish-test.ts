import { IoTDataPlaneClient, PublishCommand } from '@aws-sdk/client-iot-data-plane';

import { createBibleCommand, createSongCommand } from '@/scripts/displayCommand';
import { publishToHymnSign, testHymnSignConnection } from '@/scripts/hymnSign';
import {
    ensureIotCredentialsReady,
    formatIotPublishError,
    getIotCredentialsProvider,
    getIotEndpoint,
    HymnSignConnectionError,
    IOT_REGION,
} from '@/scripts/iotCredentials';
import { ensureIotIdentityPolicyAttached } from '@/scripts/iotIdentityPolicy';
import { hymnSignCommandTopic, testHymnSignIoTConnection } from '@/scripts/iotPublish';

const mockIotSend = jest.fn();

jest.mock('@aws-sdk/client-iot-data-plane', () => ({
    IoTDataPlaneClient: jest.fn(() => ({ send: mockIotSend })),
    PublishCommand: jest.fn((input: unknown) => ({ input })),
}));

jest.mock('@/scripts/iotCredentials', () => {
    class HymnSignConnectionError extends Error {
        constructor(message: string) {
            super(message);
            this.name = 'HymnSignConnectionError';
        }
    }

    return {
        ensureIotCredentialsReady: jest.fn(async () => undefined),
        formatIotPublishError: jest.fn((error: unknown) => (
            error instanceof Error ? error.message : String(error)
        )),
        getIotCredentialsProvider: jest.fn(),
        getIotEndpoint: jest.fn(() => 'iot.example.com'),
        HymnSignConnectionError,
        IOT_REGION: 'us-east-2',
    };
});

jest.mock('@/scripts/iotIdentityPolicy', () => ({
    ensureIotIdentityPolicyAttached: jest.fn(async () => undefined),
}));

const credentialsReady = ensureIotCredentialsReady as jest.Mock;
const formatError = formatIotPublishError as jest.Mock;
const credentialsProvider = getIotCredentialsProvider as jest.Mock;
const endpoint = getIotEndpoint as jest.Mock;
const policyReady = ensureIotIdentityPolicyAttached as jest.Mock;
const DataClient = IoTDataPlaneClient as unknown as jest.Mock;
const Publish = PublishCommand as unknown as jest.Mock;

function song() {
    return createSongCommand({
        number: '15',
        bookMedium: 'Gospel Hymns',
        verses: [1, 2],
        bookColor: '#112233',
    });
}

function decodePayload(payload: ArrayBufferView): unknown {
    return JSON.parse(new TextDecoder().decode(payload));
}

describe('iotPublish', () => {
    beforeEach(() => {
        mockIotSend.mockReset();
        mockIotSend.mockResolvedValue({});
        DataClient.mockClear();
        Publish.mockClear();
        credentialsReady.mockClear();
        formatError.mockClear();
        policyReady.mockClear();
        endpoint.mockClear();
        credentialsProvider.mockReset();
        credentialsProvider.mockReturnValue(jest.fn());
    });

    it('builds the HymnSign command topic', () => {
        expect(hymnSignCommandTopic('church-42')).toBe('hymnsign/church-42/command');
        expect(testHymnSignConnection).toBe(testHymnSignIoTConnection);
    });

    it('skips IoT publish when the command has no payload', async () => {
        await publishToHymnSign('church-42', createBibleCommand('John', '3:16'));

        expect(credentialsReady).not.toHaveBeenCalled();
        expect(policyReady).not.toHaveBeenCalled();
        expect(DataClient).not.toHaveBeenCalled();
        expect(Publish).not.toHaveBeenCalled();
        expect(mockIotSend).not.toHaveBeenCalled();
    });

    it('publishes a retained song command after credentials and policy are ready', async () => {
        const command = song();
        await publishToHymnSign('church-42', command);

        expect(credentialsReady.mock.invocationCallOrder[0]).toBeLessThan(
            policyReady.mock.invocationCallOrder[0],
        );
        expect(policyReady.mock.invocationCallOrder[0]).toBeLessThan(
            mockIotSend.mock.invocationCallOrder[0],
        );
        expect(DataClient).toHaveBeenCalledWith({
            region: IOT_REGION,
            endpoint: 'https://iot.example.com',
            credentials: credentialsProvider.mock.results.at(-1)?.value,
        });
        expect(Publish).toHaveBeenCalledWith(expect.objectContaining({
            topic: 'hymnsign/church-42/command',
            qos: 1,
            retain: true,
        }));
        expect(decodePayload(Publish.mock.calls[0][0].payload)).toEqual({
            action: 'song',
            number: '15',
            hymnal: 'Gospel Hymns',
            verses: [1, 2],
            bookColor: '#112233',
        });
        expect(mockIotSend).toHaveBeenCalledTimes(1);
    });

    it('wraps a rejected publish in HymnSignConnectionError', async () => {
        const failure = new Error('publish failed');
        mockIotSend.mockRejectedValueOnce(failure);

        const caught = await publishToHymnSign('church-42', song()).catch((error: unknown) => error);

        expect(caught).toBeInstanceOf(HymnSignConnectionError);
        expect((caught as Error).message).toBe('publish failed');
        expect(formatError).toHaveBeenCalledWith(failure);
    });

    it('publishes a ping with qos 0 and retain false', async () => {
        await testHymnSignConnection('church-42');

        expect(credentialsReady).toHaveBeenCalledTimes(1);
        expect(policyReady).toHaveBeenCalledTimes(1);
        expect(Publish).toHaveBeenCalledWith(expect.objectContaining({
            topic: 'hymnsign/church-42/command',
            qos: 0,
            retain: false,
        }));
        expect(decodePayload(Publish.mock.calls[0][0].payload)).toEqual({ action: 'ping' });
        expect(mockIotSend).toHaveBeenCalledTimes(1);
    });
});
