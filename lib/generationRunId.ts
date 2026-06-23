/** Id único por navegación a `/generating` (evita doble ejecución / Strict Mode). */
export function newGenerationRunId(): string {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 11)}`;
}
