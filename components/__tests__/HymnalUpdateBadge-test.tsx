jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

jest.mock('@/hooks/useHymnalUpdates', () => ({
    useHymnalUpdates: jest.fn(() => ({ data: { outdatedHymnals: [] } })),
}));

import HymnalUpdateBadge from '@/components/HymnalUpdateBadge';
import { useHymnalUpdates } from '@/hooks/useHymnalUpdates';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

const useHymnalUpdatesMock = useHymnalUpdates as jest.Mock;

function outdated(count: number) {
    useHymnalUpdatesMock.mockReturnValue({
        data: { outdatedHymnals: Array.from({ length: count }, (_, index) => ({ id: String(index) })) },
    });
}

describe('HymnalUpdateBadge', () => {
    it('renders nothing when there are no updates', async () => {
        outdated(0);
        const view = await render(<HymnalUpdateBadge />);
        expect(view.toJSON()).toBeNull();
    });

    it('shows the count and caps it at 9+', async () => {
        outdated(3);
        await render(<HymnalUpdateBadge />);
        expect(screen.getByText('3')).toBeTruthy();

        outdated(12);
        await render(<HymnalUpdateBadge />);
        expect(screen.getByText('9+')).toBeTruthy();
    });

    it('uses the medium text style', async () => {
        outdated(3);
        await render(<HymnalUpdateBadge size="medium" />);
        expect(StyleSheet.flatten(screen.getByText('3').props.style).fontSize).toBe(12);
    });
});
