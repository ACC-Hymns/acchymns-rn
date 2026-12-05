let renderSerial = 0;

export function nextSongLoadRender(): number {
    renderSerial += 1;
    return renderSerial;
}

export function logSongLoad(step: string, details?: Record<string, unknown>): void {
    const entry = { ms: Date.now(), ...details };
    console.log(`[song-load] ${step}`, entry);
}
