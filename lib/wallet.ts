export function formatEurFromCredits(credits: number): string {
    return ((credits || 0) / 10000).toFixed(2);
}

export function formatEurFromCredits4(credits: number): string {
    return ((credits || 0) / 10000).toFixed(4);
}
