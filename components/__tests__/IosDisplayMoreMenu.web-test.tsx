jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

import { IosDisplayMoreMenu } from '@/components/IosDisplayMoreMenu.web';
import { render } from '@testing-library/react-native';

describe('IosDisplayMoreMenu web', () => {
    it('renders null', async () => {
        const view = await render(
            <IosDisplayMoreMenu
                nativeMenuKey={1}
                iconColor="#000"
                bookmarkLabel="Bookmark"
                reportIssueLabel="Report"
                shareLabel="Share"
                moreOptionsLabel="More options"
                onToggleBookmark={jest.fn()}
                onShare={jest.fn()}
                onReportIssue={jest.fn()}
            />,
        );
        expect(view.toJSON()).toBeNull();
    });
});
