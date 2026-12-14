import { fromCognitoIdentityPool } from '@aws-sdk/credential-providers';

import {
    COGNITO_IDENTITY_POOL_ID,
    ensureIotCredentialsReady,
    formatIotPublishError,
    getIotCredentialsProvider,
    getIotEndpoint,
    HymnSignConnectionError,
    IOT_REGION,
    normalizeIotEndpoint,
} from '@/scripts/iotCredentials';

jest.mock('@aws-sdk/credential-providers', () => ({
    fromCognitoIdentityPool: jest.fn(() => jest.fn()),
}));

const credentialProvider = fromCognitoIdentityPool as jest.Mock;
const endpointKey = 'EXPO_PUBLIC_AWS_IOT_ENDPOINT';
const originalEndpoint = process.env[endpointKey];

function restoreEndpoint() {
    if (originalEndpoint === undefined) {
        delete process.env[endpointKey];
        return;
    }

    process.env[endpointKey] = originalEndpoint;
}

describe('iotCredentials', () => {
    let provider: jest.Mock;

    beforeEach(() => {
        restoreEndpoint();
        provider = jest.fn();
        credentialProvider.mockReset();
        credentialProvider.mockReturnValue(provider);
    });

    afterAll(() => {
        restoreEndpoint();
    });

    it('names HymnSignConnectionError and keeps the message', () => {
        const error = new HymnSignConnectionError('endpoint missing');

        expect(error).toBeInstanceOf(Error);
        expect(error.name).toBe('HymnSignConnectionError');
        expect(error.message).toBe('endpoint missing');
    });

    it('trims the endpoint, strips http(s), and removes one trailing slash', () => {
        expect(normalizeIotEndpoint('  abc.iot.amazonaws.com  ')).toBe('abc.iot.amazonaws.com');
        expect(normalizeIotEndpoint('http://abc.iot.amazonaws.com')).toBe('abc.iot.amazonaws.com');
        expect(normalizeIotEndpoint('https://abc.iot.amazonaws.com')).toBe('abc.iot.amazonaws.com');
        expect(normalizeIotEndpoint('https://abc.iot.amazonaws.com/')).toBe('abc.iot.amazonaws.com');
        expect(normalizeIotEndpoint('abc.iot.amazonaws.com/path//')).toBe('abc.iot.amazonaws.com/path/');
    });

    it('throws when the IoT endpoint env var is missing or blank', () => {
        const message = 'AWS IoT endpoint is not configured. Add EXPO_PUBLIC_AWS_IOT_ENDPOINT to .env and restart the app.';

        delete process.env[endpointKey];
        expect(() => getIotEndpoint()).toThrow(HymnSignConnectionError);
        expect(() => getIotEndpoint()).toThrow(message);

        process.env[endpointKey] = '   ';
        expect(() => getIotEndpoint()).toThrow(message);

        process.env[endpointKey] = '';
        expect(() => getIotEndpoint()).toThrow(message);
    });

    it('returns the normalized endpoint when the env var is set', () => {
        process.env[endpointKey] = '  https://abc.iot.amazonaws.com/  ';

        expect(getIotEndpoint()).toBe('abc.iot.amazonaws.com');
    });

    it('builds a Cognito identity pool provider for us-east-2', () => {
        const result = getIotCredentialsProvider();

        expect(result).toBe(provider);
        expect(credentialProvider).toHaveBeenCalledWith({
            identityPoolId: COGNITO_IDENTITY_POOL_ID,
            clientConfig: { region: IOT_REGION },
        });
        expect(IOT_REGION).toBe('us-east-2');
    });

    it('resolves when Cognito returns an access key and a secret', async () => {
        provider.mockResolvedValue({
            accessKeyId: 'a',
            secretAccessKey: 'b',
            sessionToken: 't',
        });

        await expect(ensureIotCredentialsReady()).resolves.toBeUndefined();
        expect(provider).toHaveBeenCalledTimes(1);
    });

    it('throws when Cognito credentials are missing key fields', async () => {
        provider.mockResolvedValueOnce({ secretAccessKey: 'b' });
        await expect(ensureIotCredentialsReady()).rejects.toMatchObject({
            name: 'HymnSignConnectionError',
            message: 'Could not obtain AWS credentials from Cognito.',
        });

        provider.mockResolvedValueOnce({ accessKeyId: 'a' });
        await expect(ensureIotCredentialsReady()).rejects.toBeInstanceOf(HymnSignConnectionError);
    });

    it('rethrows HymnSignConnectionError without wrapping it', async () => {
        const error = new HymnSignConnectionError('already connected');
        provider.mockRejectedValue(error);

        await expect(ensureIotCredentialsReady()).rejects.toBe(error);
    });

    it('wraps a generic credential error with formatIotPublishError', async () => {
        const error = new Error('down');
        error.name = 'NetworkingError';
        provider.mockRejectedValue(error);

        const caught = await ensureIotCredentialsReady().catch((failure: unknown) => failure);

        expect(caught).toBeInstanceOf(HymnSignConnectionError);
        expect(caught).not.toBe(error);
        expect((caught as Error).message).toBe(formatIotPublishError(error));
        expect((caught as Error).message).toBe('NetworkingError: down');
    });

    describe('formatIotPublishError', () => {
        it('returns the HymnSignConnectionError message', () => {
            expect(formatIotPublishError(new HymnSignConnectionError('configured'))).toBe('configured');
        });

        it('prefixes a named Error and returns a plain Error message', () => {
            const named = new Error('denied');
            named.name = 'AccessDeniedException';

            expect(formatIotPublishError(named)).toBe('AccessDeniedException: denied');
            expect(formatIotPublishError(new Error('plain failure'))).toBe('plain failure');
        });

        it('returns strings and JSON for plain objects', () => {
            expect(formatIotPublishError('socket closed')).toBe('socket closed');
            expect(formatIotPublishError({ code: 7 })).toBe('{"code":7}');
        });

        it('falls through when the value cannot be serialized', () => {
            const circular: { self?: unknown } = {};
            circular.self = circular;

            expect(formatIotPublishError(circular)).toBe('Unknown AWS IoT error');
        });
    });
});
