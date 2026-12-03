import { useState } from "react";
import { useApiData } from "../api/useApiData";
import type { Resource, ResourceType } from "../api/types";
import { Badge, EmptyState, ErrorState, LoadingRows, PageHeader } from "../components/ui";
import type { Tone } from "../components/ui";
import { Icon } from "../components/Icon";

const TYPE_LABEL: Record<ResourceType, string> = {
    LABORATORIO: "Laboratorio",
    EQUIPO: "Equipo",
    INSUMO: "Insumo",
};

const TYPE_TONE: Record<ResourceType, Tone> = {
    LABORATORIO: "primary",
    EQUIPO: "info",
    INSUMO: "neutral",
};

function StockBar({ available, total }: { available: number; total: number }) {
    const pct = total > 0 ? Math.round((available / total) * 100) : 0;
    const level = available === 0 ? "empty" : pct <= 25 ? "low" : "";
    return (
        <div className="stock">
            <div className="stock-row">
                <span>Disponible</span>
                <strong>
                    {available} / {total}
                </strong>
            </div>
            <div
                className={`bar ${level}`}
                role="meter"
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={available}
                aria-label="Stock disponible"
            >
                <span style={{ width: `${pct}%` }} />
            </div>
        </div>
    );
}

export default function CatalogPage() {
    const { data, loading, error, reload } = useApiData<Resource[]>("/api/catalog/resources");
    const [type, setType] = useState<ResourceType | "TODOS">("TODOS");

    const items = (data ?? []).filter((r) => type === "TODOS" || r.type === type);

    return (
        <>
            <PageHeader
                title="Catálogo de recursos"
                subtitle="Laboratorios, equipos e insumos disponibles para reservar."
                actions={
                    <button className="btn btn-ghost" onClick={reload} disabled={loading}>
                        <Icon name="refresh" size={16} /> Actualizar
                    </button>
                }
            />

            <div className="chips" role="group" aria-label="Filtrar por tipo">
                {(["TODOS", "LABORATORIO", "EQUIPO", "INSUMO"] as const).map((t) => (
                    <button key={t} className="chip" aria-pressed={type === t} onClick={() => setType(t)}>
                        {t === "TODOS" ? "Todos" : TYPE_LABEL[t]}
                    </button>
                ))}
            </div>

            {loading ? (
                <div className="card">
                    <LoadingRows />
                </div>
            ) : error ? (
                <div className="card">
                    <ErrorState message={error} onRetry={reload} />
                </div>
            ) : items.length === 0 ? (
                <div className="card">
                    <EmptyState title="No hay recursos">
                        No se encontraron recursos para este filtro.
                    </EmptyState>
                </div>
            ) : (
                <div className="grid grid-cards">
                    {items.map((r) => (
                        <article key={r.id} className={`card resource-card${r.active ? "" : " inactive"}`}>
                            <div className="resource-top">
                                <h3>{r.name}</h3>
                                <Badge tone={TYPE_TONE[r.type]}>{TYPE_LABEL[r.type] ?? r.type}</Badge>
                            </div>
                            {r.location && (
                                <span className="resource-meta">
                                    <Icon name="pin" size={15} /> {r.location}
                                </span>
                            )}
                            {r.description && <p className="resource-desc">{r.description}</p>}
                            {!r.active && <Badge tone="neutral">Inactivo</Badge>}
                            <StockBar available={r.availableStock} total={r.totalStock} />
                        </article>
                    ))}
                </div>
            )}
        </>
    );
}
