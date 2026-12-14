const mockIotIdentity = {
    cognitoSend: jest.fn(),
    iotSend: jest.fn(),
};

jest.mock('@/scripts/iotCredentials', () => {
    class HymnSignConnectionError extends Error {
        constructor(message: string) {
            super(message);
            this.name = 'HymnSignConnectionError';
        }
    }

    return {
        COGNITO_IDENTITY_POOL_ID: 'us-east-2:b4399f56-af48-4544-b368-31e6701d544c',
        IOT_REGION: 'us-east-2',
        formatIotPublishError: jest.fn((error: unknown) => (
            `formatted:${error instanceof Error ? error.message : String(error)}`
        )),
        getIotCredentialsProvider: jest.fn(() => async () => ({
            accessKeyId: 'a',
            secretAccessKey: 'b',
        })),
        HymnSignConnectionError,
    };
});

jest.mock('@aws-sdk/client-cognito-identity', () => ({
    CognitoIdentityClient: jest.fn().mockImplementation(function CognitoIdentityClient() {
        return {
            send: (...args: unknown[]) => mockIotIdentity.cognitoSend(...args),
        };
    }),
    GetIdCommand: jest.fn().mockImplementation(function GetIdCommand(input: unknown) {
        return { input };
    }),
}));

jest.mock('@aws-sdk/client-iot', () => ({
    IoTClient: jest.fn().mockImplementation(function IoTClient() {
        return {
            send: (...args: unknown[]) => mockIotIdentity.iotSend(...args),
        };
    }),
    AttachPolicyCommand: jest.fn().mockImplementation(function AttachPolicyCommand(input: unknown) {
        return { input };
    }),
}));

function loadPolicy() {
    const credentials = require('../iotCredentials') as typeof import('@/scripts/iotCredentials');
    const cognito = require('@aws-sdk/client-cognito-identity') as typeof import('@aws-sdk/client-cognito-identity');
    const iot = require('@aws-sdk/client-iot') as typeof import('@aws-sdk/client-iot');
    const policy = require('../iotIdentityPolicy') as typeof import('@/scripts/iotIdentityPolicy');

    (credentials.formatIotPublishError as jest.Mock).mockClear();
    (credentials.getIotCredentialsProvider as jest.Mock).mockClear();
    (cognito.CognitoIdentityClient as unknown as jest.Mock).mockClear();
    (cognito.GetIdCommand as unknown as jest.Mock).mockClear();
    (iot.IoTClient as unknown as jest.Mock).mockClear();
    (iot.AttachPolicyCommand as unknown as jest.Mock).mockClear();
    mockIotIdentity.cognitoSend.mockReset();
    mockIotIdentity.iotSend.mockReset();

    return { credentials, cognito, iot, policy };
}

async function waitFor(predicate: () => boolean) {
    for (let attempt = 0; attempt < 40; attempt += 1) {
        if (predicate()) {
            return;
        }
        await new Promise((resolve) => setTimeout(resolve, 0));
    }

    throw new Error('timed out waiting for IoT attach');
}

describe('ensureIotIdentityPolicyAttached', () => {
    beforeEach(() => {
        jest.resetModules();
    });

    it('attaches HymnSignAppPublish to the Cognito identity', async () => {
        const { cognito, iot, policy } = await loadPolicy();
        mockIotIdentity.cognitoSend.mockResolvedValue({ IdentityId: 'identity-123' });
        mockIotIdentity.iotSend.mockResolvedValue({});

        await policy.ensureIotIdentityPolicyAttached();

        expect(cognito.GetIdCommand).toHaveBeenCalledWith({
            IdentityPoolId: 'us-east-2:b4399f56-af48-4544-b368-31e6701d544c',
        });
        expect(cognito.CognitoIdentityClient).toHaveBeenCalledWith(expect.objectContaining({
            region: 'us-east-2',
            credentials: { accessKeyId: 'a', secretAccessKey: 'b' },
        }));
        expect(iot.IoTClient).toHaveBeenCalledWith(expect.objectContaining({
            region: 'us-east-2',
            credentials: { accessKeyId: 'a', secretAccessKey: 'b' },
        }));
        expect(iot.AttachPolicyCommand).toHaveBeenCalledWith({
            policyName: policy.IOT_APP_POLICY_NAME,
            target: 'identity-123',
        });
        expect(policy.IOT_APP_POLICY_NAME).toBe('HymnSignAppPublish');
        expect(mockIotIdentity.iotSend).toHaveBeenCalledTimes(1);
    });

    it('throws when IdentityId is missing and retries after the cache is cleared', async () => {
        const { credentials, iot, policy } = await loadPolicy();
        mockIotIdentity.cognitoSend.mockResolvedValueOnce({});
        mockIotIdentity.iotSend.mockResolvedValue({});

        const caught = await policy.ensureIotIdentityPolicyAttached().catch((error: unknown) => error);

        expect(caught).toBeInstanceOf(credentials.HymnSignConnectionError);
        expect(caught).toMatchObject({
            message: 'Could not resolve Cognito identity for IoT access.',
        });
        expect(credentials.formatIotPublishError).not.toHaveBeenCalled();
        expect(mockIotIdentity.iotSend).not.toHaveBeenCalled();

        mockIotIdentity.cognitoSend.mockResolvedValueOnce({ IdentityId: 'identity-2' });
        await expect(policy.ensureIotIdentityPolicyAttached()).resolves.toBeUndefined();
        expect(mockIotIdentity.cognitoSend).toHaveBeenCalledTimes(2);
        expect(iot.AttachPolicyCommand).toHaveBeenCalledWith({
            policyName: 'HymnSignAppPublish',
            target: 'identity-2',
        });
    });

    it('swallows ResourceAlreadyExistsException and keeps the cached success', async () => {
        const { credentials, policy } = await loadPolicy();
        const already = new Error('exists');
        already.name = 'ResourceAlreadyExistsException';
        mockIotIdentity.cognitoSend.mockResolvedValue({ IdentityId: 'identity-1' });
        mockIotIdentity.iotSend.mockRejectedValueOnce(already);

        await expect(policy.ensureIotIdentityPolicyAttached()).resolves.toBeUndefined();
        expect(credentials.formatIotPublishError).not.toHaveBeenCalled();

        mockIotIdentity.cognitoSend.mockClear();
        mockIotIdentity.iotSend.mockClear();
        await policy.ensureIotIdentityPolicyAttached();

        expect(mockIotIdentity.cognitoSend).not.toHaveBeenCalled();
        expect(mockIotIdentity.iotSend).not.toHaveBeenCalled();
    });

    it('wraps other errors and clears the cache so the next call retries', async () => {
        const { credentials, policy } = await loadPolicy();
        const failure = new Error('throttled');
        mockIotIdentity.cognitoSend.mockResolvedValue({ IdentityId: 'identity-1' });
        mockIotIdentity.iotSend.mockRejectedValueOnce(failure);

        const caught = await policy.ensureIotIdentityPolicyAttached().catch((error: unknown) => error);

        expect(caught).toBeInstanceOf(credentials.HymnSignConnectionError);
        expect(credentials.formatIotPublishError).toHaveBeenCalledWith(failure);
        expect((caught as Error).message).toBe('formatted:throttled');

        mockIotIdentity.iotSend.mockResolvedValue({});
        await expect(policy.ensureIotIdentityPolicyAttached()).resolves.toBeUndefined();
        expect(mockIotIdentity.iotSend).toHaveBeenCalledTimes(2);
    });

    it('returns the in-flight attach promise to a second concurrent caller', async () => {
        const { policy } = await loadPolicy();
        let resolveAttach: (value: unknown) => void = () => undefined;
        mockIotIdentity.cognitoSend.mockResolvedValue({ IdentityId: 'id-concurrent' });
        mockIotIdentity.iotSend.mockImplementation(() => new Promise((resolve) => {
            resolveAttach = resolve;
        }));

        const first = policy.ensureIotIdentityPolicyAttached();
        const second = policy.ensureIotIdentityPolicyAttached();

        await waitFor(() => mockIotIdentity.iotSend.mock.calls.length === 1);
        expect(mockIotIdentity.cognitoSend).toHaveBeenCalledTimes(1);
        expect(mockIotIdentity.iotSend).toHaveBeenCalledTimes(1);

        resolveAttach({});
        await Promise.all([first, second]);
        expect(mockIotIdentity.iotSend).toHaveBeenCalledTimes(1);
    });
});
