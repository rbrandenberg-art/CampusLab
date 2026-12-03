import { useState } from "react";
import type { FormEvent } from "react";
import { useMsal } from "@azure/msal-react";
import { useApiData } from "../api/useApiData";
import { useApiMutation } from "../api/useApiMutation";
import type { Resource, ResourceType } from "../api/types";
import { getUserRoles } from "../auth/roles";
import { Badge, EmptyState, ErrorState, FormError, LoadingRows, Modal, PageHeader } from "../components/ui";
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

function NewResourceForm({ onCreated, onCancel }: { onCreated: (r: Resource) => void; onCancel: () => void }) {
    const { send, pending, error } = useApiMutation();
    const [name, setName] = useState("");
    const [type, setType] = useState<ResourceType>("LABORATORIO");
    const [location, setLocation] = useState("");
    const [description, setDescription] = useState("");
    const [totalStock, setTotalStock] = useState("1");

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const { ok, data } = await send<Resource>("/api/catalog/resources", "POST", {
            name,
            type,
            location: location || null,
            description: description || null,
            totalStock: Number(totalStock),
            active: true,
        });
        if (ok && data) onCreated(data);
    };

    return (
        <form className="form" onSubmit={submit}>
            <label className="field">
                Nombre
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
            </label>
            <div className="form-row">
                <label className="field">
                    Tipo
                    <select className="input" value={type} onChange={(e) => setType(e.target.value as ResourceType)}>
                        {(Object.keys(TYPE_LABEL) as ResourceType[]).map((t) => (
                            <option key={t} value={t}>
                                {TYPE_LABEL[t]}
                            </option>
                        ))}
                    </select>
                </label>
                <label className="field">
                    Stock / cupos
                    <input
                        className="input"
                        type="number"
                        min={0}
                        value={totalStock}
                        onChange={(e) => setTotalStock(e.target.value)}
                        required
                    />
                </label>
            </div>
            <label className="field">
                Ubicación <small>(opcional)</small>
                <input className="input" value={location} onChange={(e) => setLocation(e.target.value)} />
            </label>
            <label className="field">
                Descripción <small>(opcional)</small>
                <textarea className="input" value={description} onChange={(e) => setDescription(e.target.value)} />
            </label>
            <FormError message={error} />
            <div className="form-actions">
                <button type="button" className="btn btn-ghost" onClick={onCancel}>
                    Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={pending}>
                    {pending ? "Guardando..." : "Crear recurso"}
                </button>
            </div>
        </form>
    );
}

export default function CatalogPage() {
    const { accounts } = useMsal();
    const isAdmin = getUserRoles(accounts[0]).includes("ADMIN");
    const { data, loading, error, reload } = useApiData<Resource[]>("/api/catalog/resources");
    const [type, setType] = useState<ResourceType | "TODOS">("TODOS");
    const [creating, setCreating] = useState(false);

    const items = (data ?? []).filter((r) => type === "TODOS" || r.type === type);

    return (
        <>
            <PageHeader
                title="Catálogo de recursos"
                subtitle="Laboratorios, equipos e insumos disponibles para reservar."
                actions={
                    <div style={{ display: "flex", gap: 8 }}>
                        <button className="btn btn-ghost" onClick={reload} disabled={loading}>
                            <Icon name="refresh" size={16} /> Actualizar
                        </button>
                        {isAdmin && (
                            <button className="btn btn-primary" onClick={() => setCreating(true)}>
                                <Icon name="box" size={16} /> Nuevo recurso
                            </button>
                        )}
                    </div>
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

            {creating && (
                <Modal title="Nuevo recurso" onClose={() => setCreating(false)}>
                    <NewResourceForm
                        onCancel={() => setCreating(false)}
                        onCreated={() => {
                            setCreating(false);
                            setType("TODOS");
                            reload();
                        }}
                    />
                </Modal>
            )}
        </>
    );
}
