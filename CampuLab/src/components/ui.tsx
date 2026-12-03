import type { ReactNode } from "react";
import { Icon } from "./Icon";

export function PageHeader({
    title,
    subtitle,
    actions,
}: {
    title: string;
    subtitle?: string;
    actions?: ReactNode;
}) {
    return (
        <header className="page-header">
            <div>
                <h1>{title}</h1>
                {subtitle && <p>{subtitle}</p>}
            </div>
            {actions}
        </header>
    );
}

export type Tone = "success" | "warning" | "danger" | "info" | "primary" | "neutral";

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
    return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function StatCard({
    label,
    value,
    hint,
}: {
    label: string;
    value: ReactNode;
    hint?: string;
}) {
    return (
        <div className="card stat">
            <span className="stat-label">{label}</span>
            <span className="stat-value">{value}</span>
            {hint && <span className="stat-hint">{hint}</span>}
        </div>
    );
}

/** Filas "fantasma" mientras carga una tabla o lista. */
export function LoadingRows({ rows = 5 }: { rows?: number }) {
    return (
        <div style={{ display: "grid", gap: 12, padding: 20 }} aria-busy="true" aria-label="Cargando">
            {Array.from({ length: rows }, (_, i) => (
                <div key={i} className="skeleton" style={{ height: 18, width: `${90 - i * 7}%` }} />
            ))}
        </div>
    );
}

export function ErrorState({
    message,
    hint,
    onRetry,
}: {
    message: string;
    hint?: string;
    onRetry?: () => void;
}) {
    return (
        <div className="state state-error" role="alert">
            <div className="state-icon">
                <Icon name="alert" />
            </div>
            <h3>No se pudieron cargar los datos</h3>
            <p>
                {hint ?? "Revisa que el BFF y los microservicios estén levantados."}{" "}
                <span className="mono">({message})</span>
            </p>
            {onRetry && (
                <button className="btn btn-ghost" onClick={onRetry}>
                    <Icon name="refresh" size={16} /> Reintentar
                </button>
            )}
        </div>
    );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
    return (
        <div className="state">
            <div className="state-icon">
                <Icon name="inbox" />
            </div>
            <h3>{title}</h3>
            {children && <p>{children}</p>}
        </div>
    );
}
