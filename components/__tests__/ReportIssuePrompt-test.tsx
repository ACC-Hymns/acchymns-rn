jest.mock('@blazejkustra/react-native-alert', () => ({
    __esModule: true,
    default: {
        prompt: jest.fn(),
        alert: jest.fn(),
    },
}));

import { showReportIssuePrompt } from '@/components/ReportIssuePrompt';
import Alert from '@blazejkustra/react-native-alert';

const i18n = { t: (key: string) => key } as any;

function promptButtons() {
    return (Alert.prompt as jest.Mock).mock.calls[0][2] as {
        text: string;
        style?: string;
        onPress?: (value?: string) => void;
    }[];
}

describe('showReportIssuePrompt', () => {
    beforeEach(() => {
        (Alert.prompt as jest.Mock).mockClear();
        (Alert.alert as jest.Mock).mockClear();
    });

    it('requires a description, trims a real one, and ignores cancel', async () => {
        const onSubmit = jest.fn();
        showReportIssuePrompt(i18n, onSubmit);

        expect(Alert.prompt).toHaveBeenCalledWith(
            'reportIssue',
            'reportIssueMessage',
            expect.any(Array),
            'plain-text',
            '',
        );

        const [cancel, submit] = promptButtons();
        cancel.onPress?.();
        expect(onSubmit).not.toHaveBeenCalled();

        submit.onPress?.('');
        expect(Alert.alert).toHaveBeenCalledWith('reportIssue', 'reportIssueDescriptionRequired');
        expect(onSubmit).not.toHaveBeenCalled();

        submit.onPress?.('  broken image  ');
        expect(onSubmit).toHaveBeenCalledWith('broken image');
    });
});
