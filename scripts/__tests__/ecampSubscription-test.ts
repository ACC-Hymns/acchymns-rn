jest.mock('mqtt', () => {
    const connect = jest.fn(() => {
        const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
        const client = {
            connected: false,
            on: jest.fn((event: string, handler: (...args: unknown[]) => void) => {
                const handlers = listeners.get(event) ?? new Set();
                handlers.add(handler);
                listeners.set(event, handlers);
                return client;
            }),
            off: jest.fn((event: string, handler: (...args: unknown[]) => void) => {
                listeners.get(event)?.delete(handler);
                return client;
            }),
            once: jest.fn((event: string, handler: (...args: unknown[]) => void) => {
                const wrapped = (...args: unknown[]) => {
                    listeners.get(event)?.delete(wrapped);
                    handler(...args);
                };
                const handlers = listeners.get(event) ?? new Set();
                handlers.add(wrapped);
                listeners.set(event, handlers);
                if (event === 'connect') {
                    queueMicrotask(() => {
                        client.connected = true;
                        const callbacks = [...(listeners.get('connect') ?? [])];
                        callbacks.forEach((callback) => callback());
                    });
                }
                return client;
            }),
            end: jest.fn(() => {
                client.connected = false;
                return client;
            }),
            subscribe: jest.fn((_topic: string, optionsOrCallback?: unknown, maybeCallback?: unknown) => {
                const callback = typeof optionsOrCallback === 'function' ? optionsOrCallback : maybeCallback;
                if (typeof callback === 'function') {
                    callback(null, []);
                }
                return client;
            }),
            publish: jest.fn(),
            removeAllListeners: jest.fn(() => {
                listeners.clear();
                return client;
            }),
        };
        return client;
    });

    return {
        __esModule: true,
        default: { connect },
        connect,
    };
});

jest.mock('@/scripts/iotCredentials', () => ({
    getIotCredentialsProvider: jest.fn(() => async () => ({
        accessKeyId: 'AKIATEST',
        secretAccessKey: 'secret',
        sessionToken: 'session-token',
    })),
    getIotEndpoint: jest.fn(() => 'iot.example.com'),
    IOT_REGION: 'us-east-2',
}));

jest.mock('@/scripts/iotIdentityPolicy', () => ({
    ensureIotIdentityPolicyAttached: jest.fn(async () => undefined),
}));

jest.mock('@/scripts/iotPublish', () => ({
    hymnSignCommandTopic: (churchId: string) => `hymnsign/${churchId}/command`,
}));

jest.mock('@aws-crypto/sha256-js', () => ({
    Sha256: class Sha256 {},
}));

jest.mock('@smithy/protocol-http', () => ({
    HttpRequest: jest.fn().mockImplementation(function HttpRequest(input: unknown) {
        return input;
    }),
}));

jest.mock('@smithy/querystring-builder', () => ({
    buildQueryString: jest.fn(() => 'X-Amz-Algorithm=AWS4-HMAC-SHA256'),
}));

jest.mock('@smithy/signature-v4', () => ({
    SignatureV4: jest.fn().mockImplementation(function SignatureV4() {
        return {
            presign: jest.fn(async () => ({
                query: { 'X-Amz-Algorithm': 'AWS4-HMAC-SHA256' },
            })),
        };
    }),
}));

jest.mock('@smithy/util-uri-escape', () => ({
    escapeUri: jest.fn((value: string) => value),
}));

const GLOBAL_MQTT_CLIENT_KEY = '__acchymnsEcampMqttClient';

function clearGlobalClient() {
    delete (globalThis as Record<string, unknown>)[GLOBAL_MQTT_CLIENT_KEY];
}

function loadSubscription() {
    return require('../ecampDisplaySubscription') as typeof import('@/scripts/ecampDisplaySubscription');
}

function loadMqttConnect(): jest.Mock {
    const mqttModule = require('mqtt') as {
        connect?: jest.Mock;
        default?: { connect?: jest.Mock };
    };
    const connect = mqttModule.default?.connect ?? mqttModule.connect;
    if (!connect) {
        throw new Error('mqtt connect mock missing');
    }
    return connect;
}

describe('ecamp display subscription', () => {
    beforeEach(() => {
        clearGlobalClient();
        jest.resetModules();
    });

    afterEach(() => {
        clearGlobalClient();
    });

    it('seeds the listener and stops notifying after unsubscribe', () => {
        const { subscribeEcampDisplayState, applyLocalEcampDisplayState } = loadSubscription();
        const listener = jest.fn();
        const unsubscribe = subscribeEcampDisplayState(listener);

        expect(listener).toHaveBeenCalledTimes(1);
        expect(listener).toHaveBeenCalledWith(null);

        unsubscribe();
        listener.mockClear();
        applyLocalEcampDisplayState({
            songNumber: '4',
            bookMedium: 'Hymns',
            verses: [1],
        });

        expect(listener).not.toHaveBeenCalled();
    });

    it('notifies listeners when local state is cleared', () => {
        const { subscribeEcampDisplayState, applyLocalEcampDisplayState } = loadSubscription();
        const listener = jest.fn();
        subscribeEcampDisplayState(listener);
        applyLocalEcampDisplayState({
            songNumber: '4',
            bookMedium: 'Hymns',
            verses: [1],
        });
        listener.mockClear();

        applyLocalEcampDisplayState(null);

        expect(listener).toHaveBeenCalledTimes(1);
        expect(listener).toHaveBeenCalledWith(null);
    });

    it('notifies listeners with the merged song state', () => {
        const { subscribeEcampDisplayState, applyLocalEcampDisplayState } = loadSubscription();
        const listener = jest.fn();
        subscribeEcampDisplayState(listener);

        applyLocalEcampDisplayState({
            songNumber: '4',
            bookMedium: 'Gospel Hymns',
            verses: [1],
        });
        applyLocalEcampDisplayState({
            songNumber: '5',
            bookMedium: '',
            verses: [2, 3],
        });

        expect(listener).toHaveBeenLastCalledWith({
            songNumber: '5',
            bookMedium: 'Gospel Hymns',
            verses: [2, 3],
        });
    });

    it('starts one connection and releases it when every subscriber is gone', async () => {
        const subscription = loadSubscription();
        const policy = require('../iotIdentityPolicy') as typeof import('@/scripts/iotIdentityPolicy');
        const connect = loadMqttConnect();

        const releaseA = await subscription.startEcampDisplaySubscription();
        const releaseB = await subscription.startEcampDisplaySubscription();
        const client = connect.mock.results[0]?.value as { end: jest.Mock };

        expect(connect).toHaveBeenCalledTimes(1);
        expect(connect).toHaveBeenCalledWith(
            'wss://iot.example.com/mqtt',
            expect.objectContaining({
                reconnectPeriod: 0,
                connectTimeout: 30_000,
                keepalive: 30,
            }),
        );
        expect(policy.ensureIotIdentityPolicyAttached).toHaveBeenCalledTimes(1);
        expect(client.end).not.toHaveBeenCalled();

        releaseA();
        expect(client.end).not.toHaveBeenCalled();

        releaseB();
        expect(client.end).toHaveBeenCalledWith(true);
        expect(connect).toHaveBeenCalledTimes(1);
    });
});
