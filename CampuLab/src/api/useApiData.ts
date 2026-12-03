import { useCallback, useEffect, useState } from "react";
import { useMsal } from "@azure/msal-react";
import { apiFetch } from "./client";

export interface ApiState<T> {
    data: T | null;
    loading: boolean;
    error: string | null;
    reload: () => void;
}

interface Result<T> {
    key: string;
    data: T | null;
    error: string | null;
}

/**
 * Hace GET a un endpoint del BFF con el token de MSAL y expone
 * { data, loading, error, reload }. Reemplaza el useEffect repetido
 * que tenía cada página.
 *
 * "loading" se deriva: estamos cargando mientras el último resultado
 * guardado no corresponda a la petición actual (path + recargas).
 */
export function useApiData<T>(path: string | null): ApiState<T> {
    const { instance, accounts } = useMsal();
    const account = accounts[0];
    const [tick, setTick] = useState(0);
    const [result, setResult] = useState<Result<T> | null>(null);

    const key = `${path}#${tick}`;
    const reload = useCallback(() => setTick((t) => t + 1), []);

    useEffect(() => {
        // path null = no consultar (p. ej. el rol no tiene acceso a ese endpoint)
        if (path === null) return;
        let cancelled = false;

        apiFetch(path, { instance, account })
            .then(async (res) => {
                // apiFetch ya lanza error si la respuesta no es 2xx
                const json = (await res.json()) as T;
                if (!cancelled) setResult({ key, data: json, error: null });
            })
            .catch((err: unknown) => {
                const message = err instanceof Error ? err.message : "Error desconocido";
                if (!cancelled) setResult({ key, data: null, error: message });
            });

        return () => {
            cancelled = true;
        };
    }, [key, path, instance, account]);

    if (path === null) {
        return { data: null, error: null, loading: false, reload };
    }

    const loading = result?.key !== key;
    return {
        data: loading ? null : result.data,
        error: loading ? null : result.error,
        loading,
        reload,
    };
}
