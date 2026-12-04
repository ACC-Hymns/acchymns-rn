import { DynamoDBClient, GetItemCommand, ScanCommand, UpdateItemCommand } from '@aws-sdk/client-dynamodb';
import { fromCognitoIdentityPool } from '@aws-sdk/credential-providers';
import axios from 'axios';

import { get, request_client, scan, set, set_bg_color, validate_token } from '@/scripts/broadcast';

const mockDynamoSend = jest.fn();

jest.mock('axios', () => ({
    __esModule: true,
    default: {
        post: jest.fn(),
    },
}));

jest.mock('@aws-sdk/credential-providers', () => ({
    fromCognitoIdentityPool: jest.fn(() => 'cognito-credentials'),
}));

jest.mock('@aws-sdk/client-dynamodb', () => ({
    DynamoDBClient: jest.fn(() => ({ send: mockDynamoSend })),
    ScanCommand: jest.fn((input: unknown) => ({ input })),
    UpdateItemCommand: jest.fn((input: unknown) => ({ input })),
    GetItemCommand: jest.fn((input: unknown) => ({ input })),
}));

const post = axios.post as jest.Mock;
const identityPool = fromCognitoIdentityPool as jest.Mock;
const DynamoClient = DynamoDBClient as unknown as jest.Mock;
const Scan = ScanCommand as unknown as jest.Mock;
const Update = UpdateItemCommand as unknown as jest.Mock;
const Get = GetItemCommand as unknown as jest.Mock;

describe('broadcast client', () => {
    beforeEach(() => {
        mockDynamoSend.mockReset();
        mockDynamoSend.mockResolvedValue({});
        post.mockReset();
        identityPool.mockClear();
        DynamoClient.mockClear();
        Scan.mockClear();
        Update.mockClear();
        Get.mockClear();
    });

    it('posts the auth code to the token lambda', async () => {
        const payload = { data: { church_id: 'c1' } };
        post.mockResolvedValue(payload);

        await expect(validate_token('pin-code')).resolves.toBe(payload);
        expect(post).toHaveBeenCalledWith(
            'https://iahifuumb7zasmzuv5xqpmi7fu0pwtkt.lambda-url.us-east-2.on.aws/',
            { code: 'pin-code' },
        );
    });

    it('constructs a DynamoDB client in us-east-2', () => {
        const client = request_client();

        expect(jest.isMockFunction(client.send)).toBe(true);
        expect(identityPool).toHaveBeenCalledWith({
            identityPoolId: 'us-east-2:b4399f56-af48-4544-b368-31e6701d544c',
            clientConfig: { region: 'us-east-2' },
        });
        expect(DynamoClient).toHaveBeenCalledWith({
            region: 'us-east-2',
            credentials: 'cognito-credentials',
        });
    });

    it('scans ACCHYMNS_DISPLAY_DATA and returns Items', async () => {
        const items = [{ CHURCH_ID: { S: 'c1' } }];
        mockDynamoSend.mockResolvedValue({ Items: items });
        const client = request_client();

        await expect(scan(client)).resolves.toBe(items);
        expect(Scan).toHaveBeenCalledWith({ TableName: 'ACCHYMNS_DISPLAY_DATA' });
        expect(client.send).toHaveBeenCalledTimes(1);
    });

    it('writes an empty verse list as [-1] and maps verse numbers to strings', async () => {
        const client = request_client();

        await set(client, 'c1', '10', 'GH', [], '#abc');
        expect(Update).toHaveBeenCalledWith(expect.objectContaining({
            TableName: 'ACCHYMNS_DISPLAY_DATA',
            Key: { CHURCH_ID: { S: 'c1' } },
            ExpressionAttributeValues: expect.objectContaining({
                ':book_id': { S: 'GH' },
                ':song_number': { S: '10' },
                ':verses': { NS: ['-1'] },
                ':book_color': { S: '#abc' },
            }),
        }));

        await set(client, 'c1', '10', 'GH', [1, 3], '#abc');
        expect(Update).toHaveBeenLastCalledWith(expect.objectContaining({
            Key: { CHURCH_ID: { S: 'c1' } },
            ExpressionAttributeValues: expect.objectContaining({
                ':verses': { NS: ['1', '3'] },
                ':book_id': { S: 'GH' },
                ':song_number': { S: '10' },
                ':book_color': { S: '#abc' },
            }),
        }));
        expect(client.send).toHaveBeenCalledTimes(2);
    });

    it('updates BG_COLOR for the church', async () => {
        const client = request_client();

        await set_bg_color(client, 'c1', '#000000');

        expect(Update).toHaveBeenCalledWith(expect.objectContaining({
            TableName: 'ACCHYMNS_DISPLAY_DATA',
            Key: { CHURCH_ID: { S: 'c1' } },
            UpdateExpression: 'SET #BG = :bg_color',
            ExpressionAttributeNames: { '#BG': 'BG_COLOR' },
            ExpressionAttributeValues: {
                ':bg_color': { S: '#000000' },
            },
        }));
        expect(client.send).toHaveBeenCalledTimes(1);
    });

    it('gets the display item for a church id', async () => {
        const response = { Item: { CHURCH_ID: { S: 'c1' } } };
        mockDynamoSend.mockResolvedValue(response);
        const client = request_client();

        await expect(get(client, 'c1')).resolves.toBe(response);
        expect(Get).toHaveBeenCalledWith({
            TableName: 'ACCHYMNS_DISPLAY_DATA',
            Key: { CHURCH_ID: { S: 'c1' } },
        });
        expect(client.send).toHaveBeenCalledTimes(1);
    });
});
