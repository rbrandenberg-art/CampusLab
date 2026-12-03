import { useCallback, useState } from "react";
import { useMsal } from "@azure/msal-react";
import { apiFetch } from "./client";

/**
 * Envía un POST/PUT al BFF con el token de MSAL. Expone `pending` y `error`
 * para deshabilitar botones y mostrar el motivo si el backend lo rechaza.
 */
export function useApiMutation() {
    const { instance, accounts } = useMsal();
    const account = accounts[0];
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const send = useCallback(
        async <T = unknown>(
            path: string,
            method: "POST" | "PUT",
            body: unknown,
        ): Promise<{ ok: boolean; data: T | null }> => {
            setPending(true);
            setError(null);
            try {
                const res = await apiFetch(path, {
                    instance,
                    account,
                    method,
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(body),
                });
                const text = await res.text();
                return { ok: true, data: text ? (JSON.parse(text) as T) : null };
            } catch (err) {
                setError(err instanceof Error ? err.message : "Error desconocido");
                return { ok: false, data: null };
            } finally {
                setPending(false);
            }
        },
        [instance, account],
    );

    return { send, pending, error, clearError: () => setError(null) };
}
