import { useCallback, useMemo, useRef } from "react";
import { DynamoDBClient, PutItemCommand, type PutItemCommandInput } from "@aws-sdk/client-dynamodb";
import { fromCognitoIdentityPool } from "@aws-sdk/credential-provider-cognito-identity";
import type { SongReference } from "@/constants/types";

export function useReportAPI() {
  const client = useRef<DynamoDBClient | null>(null);
  const initPromise = useRef<Promise<DynamoDBClient> | null>(null);

  async function ensureClient(): Promise<DynamoDBClient | null> {
    if (client.current) return client.current;
    if (!initPromise.current) {
      initPromise.current = (async () => {
        const newClient = new DynamoDBClient({
          region: "us-east-2",
          credentials: fromCognitoIdentityPool({
            identityPoolId: "us-east-2:b4399f56-af48-4544-b368-31e6701d544c",
            clientConfig: { region: "us-east-2" },
          }),
        });
        await newClient.config.credentials();
        client.current = newClient;
        return newClient;
      })().catch((err) => {
        console.error("Failed to initialize client:", err);
        initPromise.current = null;
        throw err;
      });
    }
    try {
      return await initPromise.current;
    } catch {
      return null;
    }
  }

  const report = useCallback(async (song: SongReference, description: string) => {
    const readyClient = await ensureClient();
    if (!readyClient) {
      return null;
    }

    const data: PutItemCommandInput = {
      TableName: "ACC_HYMNS_SONG_ISSUES",
      Item: {
        SONG_BOOK: { S: song.book },
        SONG_NUMBER: { S: song.number },
        DESCRIPTION: { S: description },
      },
    };

    try {
      const command = new PutItemCommand(data);
      const response = await readyClient.send(command);
      return response;
    } catch (err) {
      console.error("Failed to send report:", err);
      return null;
    }
  }, []);

  return useMemo(() => ({ report }), [report]);
}