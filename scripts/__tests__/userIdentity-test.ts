import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { getOrCreateStableUserId, STABLE_USER_ID_KEY } from '@/scripts/userIdentity';

jest.mock('@react-native-async-storage/async-storage', () =>
    require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-crypto', () => ({
    randomUUID: jest.fn(() => 'generated-user-id'),
}));

describe('getOrCreateStableUserId', () => {
    beforeEach(async () => {
        await AsyncStorage.clear();
        jest.mocked(Crypto.randomUUID).mockClear();
        jest.mocked(Crypto.randomUUID).mockReturnValue('generated-user-id');
    });

    it('returns a stored id without writing a new one', async () => {
        await AsyncStorage.setItem(STABLE_USER_ID_KEY, 'existing-user');
        jest.mocked(AsyncStorage.setItem).mockClear();

        await expect(getOrCreateStableUserId()).resolves.toBe('existing-user');
        expect(Crypto.randomUUID).not.toHaveBeenCalled();
        expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    });

    it('creates, stores, and returns a uuid when none is stored', async () => {
        await expect(getOrCreateStableUserId()).resolves.toBe('generated-user-id');
        await expect(AsyncStorage.getItem(STABLE_USER_ID_KEY)).resolves.toBe('generated-user-id');
        expect(Crypto.randomUUID).toHaveBeenCalledTimes(1);
    });
});
