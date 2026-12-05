jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
}));

jest.mock('@kishannareshpal/expo-pdf', () => {
    const React = require('react');
    const { View } = require('react-native');
    const pdfApi = { scrollToTop: jest.fn() };
    const PdfView = React.forwardRef((props: any, ref: any) => {
        React.useImperativeHandle(ref, () => pdfApi);
        return React.createElement(View, {
            testID: 'pdf-view',
            accessibilityLabel: props.uri,
            pointerEvents: props.pointerEvents,
            onLoadComplete: props.onLoadComplete,
            onScroll: props.onScroll,
            onError: props.onError,
        });
    });
    return { PdfView, __pdfApi: pdfApi };
});

jest.mock('@/scripts/sheetMusicPdf', () => ({
    resolveSheetMusicPdf: jest.fn(async (document: { fileUri: string }) => ({
        uri: document.fileUri,
        cache: 'source',
    })),
}));

jest.mock('react-native-worklets', () => ({
    scheduleOnRN: (fn: (...args: any[]) => void, ...args: any[]) => fn(...args),
}));

jest.mock('react-native-gesture-handler', () => {
    const React = require('react');
    const { View } = require('react-native');
    const gestures: any[] = [];
    function chainable(kind: string) {
        const gesture: any = { kind, handlers: {} };
        const proxy = new Proxy(gesture, {
            get(target, prop) {
                if (prop === 'handlers' || prop === 'kind') return target[prop];
                if (prop === 'onEnd' || prop === 'onUpdate' || prop === 'onBegin') {
                    return (callback: any) => {
                        target.handlers[prop] = callback;
                        return proxy;
                    };
                }
                return () => proxy;
            },
        });
        gestures.push(gesture);
        return proxy;
    }
    return {
        GestureDetector: ({ children }: { children?: React.ReactNode }) => React.createElement(View, null, children),
        Gesture: { Tap: () => chainable('tap'), Pan: () => chainable('pan') },
        __gestures: gestures,
    };
});

import { ExpoPdfSheetMusicViewer } from '@/components/display/ExpoPdfSheetMusicViewer';
import { SheetMusicViewer, type SheetMusicViewerHandle } from '@/components/display/SheetMusicViewer';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Pdf from '@kishannareshpal/expo-pdf';
import * as GestureHandler from 'react-native-gesture-handler';
import { createRef } from 'react';

const pdfApi = (Pdf as any).__pdfApi as { scrollToTop: jest.Mock };
const gestures = (GestureHandler as any).__gestures as { kind: string; handlers: Record<string, () => void> }[];

const source = {
    kind: 'pdf' as const,
    fileUri: 'file:///sheets/grace.pdf',
    mimeType: 'application/pdf',
    fileExtension: 'pdf',
    songId: 'GH-1',
};

async function renderViewer(Component: typeof SheetMusicViewer) {
    const ref = createRef<SheetMusicViewerHandle>();
    const onToggleHeader = jest.fn();
    const onScrollPosition = jest.fn();
    const onZoomChange = jest.fn();
    await render(
        <Component
            ref={ref}
            source={source}
            theme="light"
            inverted={false}
            headerHeightRatio={0}
            contentInsets={{ top: 8, bottom: 12 }}
            onToggleHeader={onToggleHeader}
            onScrollPosition={onScrollPosition}
            onZoomChange={onZoomChange}
        />,
    );
    return { ref, onToggleHeader, onScrollPosition, onZoomChange };
}

describe('ExpoPdfSheetMusicViewer', () => {
    beforeEach(() => {
        pdfApi.scrollToTop.mockClear();
        gestures.length = 0;
        jest.spyOn(console, 'log').mockImplementation(() => undefined);
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('re-exports the pdf viewer', async () => {
        expect(SheetMusicViewer).toBe(ExpoPdfSheetMusicViewer);
    });

    it('renders a resolved pdf and exposes scroll and inset handles', async () => {
        const { ref, onToggleHeader, onScrollPosition, onZoomChange } = await renderViewer(SheetMusicViewer);

        await waitFor(() => expect(screen.getByTestId('pdf-view')).toBeTruthy());
        expect(screen.getByLabelText('file:///sheets/grace.pdf')).toBeTruthy();
        expect(onScrollPosition).toHaveBeenCalledWith({ atTop: true });
        expect(onZoomChange).toHaveBeenCalledWith({ isZoomedOut: true });

        await fireEvent(screen.getByTestId('pdf-view'), 'scroll', { atTop: false, zoomedOut: false });
        expect(onScrollPosition).toHaveBeenCalledWith({ atTop: false });
        expect(onZoomChange).toHaveBeenCalledWith({ isZoomedOut: false });

        await act(async () => {
            ref.current?.scrollToTop();
            ref.current?.setContentInsets({ top: 20, bottom: 4 });
        });
        expect(pdfApi.scrollToTop).toHaveBeenCalledWith(true);
        expect(onScrollPosition).toHaveBeenCalledWith({ atTop: true });

        const tap = [...gestures].reverse().find((gesture) => gesture.kind === 'tap');
        await act(async () => {
            tap?.handlers.onEnd?.();
        });
        expect(onToggleHeader).toHaveBeenCalledTimes(1);
    });
});
