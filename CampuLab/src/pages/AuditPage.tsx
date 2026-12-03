import { useState } from "react";
import { useApiData } from "../api/useApiData";
import type { AuditEvent, Page } from "../api/types";
import {
    Badge,
    EmptyState,
    ErrorState,
    LoadingRows,
    PageHeader,
} from "../components/ui";
import { formatDate } from "../components/format";
import type { Tone } from "../components/ui";
import { Icon } from "../components/Icon";

const PAGE_SIZE = 20;

/** Color según el tipo de evento (p. ej. "booking.cancelled" → danger). */
function eventTone(type: string): Tone {
    const t = type.toLowerCase();
    if (t.includes("cancel") || t.includes("reject") || t.includes("error")) return "danger";
    if (t.includes("approv") || t.includes("return") || t.includes("devuel")) return "success";
    if (t.includes("creat") || t.includes("request") || t.includes("solicit")) return "info";
    return "neutral";
}

export default function AuditPage() {
    const [page, setPage] = useState(0);
    const { data, loading, error, reload } = useApiData<Page<AuditEvent>>(
        `/api/audit/events?page=${page}&size=${PAGE_SIZE}&sort=occurredAt,desc`,
    );

    return (
        <>
            <PageHeader
                title="Auditoría"
                subtitle="Timeline de eventos del sistema (solo lectura)."
                actions={
                    <button className="btn btn-ghost" onClick={reload} disabled={loading}>
                        <Icon name="refresh" size={16} /> Actualizar
                    </button>
                }
            />

            <div className="card">
                {loading ? (
                    <LoadingRows rows={8} />
                ) : error ? (
                    <ErrorState
                        message={error}
                        hint="Revisa que ms-campuslab-audit esté disponible detrás del BFF."
                        onRetry={reload}
                    />
                ) : !data || data.content.length === 0 ? (
                    <EmptyState title="Sin eventos registrados" />
                ) : (
                    <>
                        <div className="table-wrap">
                            <table className="table">
                                <thead>
                                    <tr>
                                        <th>Fecha</th>
                                        <th>Evento</th>
                                        <th>Reserva</th>
                                        <th>Recurso</th>
                                        <th>Actor</th>
                                        <th>Trace</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {data.content.map((e) => (
                                        <tr key={e.id}>
                                            <td style={{ whiteSpace: "nowrap" }}>{formatDate(e.occurredAt)}</td>
                                            <td>
                                                <Badge tone={eventTone(e.eventType)}>{e.eventType}</Badge>
                                            </td>
                                            <td className="mono">{e.bookingId ?? "—"}</td>
                                            <td className="mono">{e.resourceId ?? "—"}</td>
                                            <td className="truncate" title={e.actorId ?? ""}>
                                                {e.actorId ?? "—"}
                                            </td>
                                            <td className="mono muted truncate" title={e.traceId ?? ""}>
                                                {e.traceId ?? "—"}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <div className="card-header" style={{ borderBottom: 0, borderTop: "1px solid var(--border)" }}>
                            <span className="muted" style={{ fontSize: "0.85rem" }}>
                                Página {data.page + 1} de {Math.max(1, data.totalPages)} · {data.totalElements} eventos
                            </span>
                            <div style={{ display: "flex", gap: 8 }}>
                                <button
                                    className="btn btn-ghost"
                                    disabled={page === 0}
                                    onClick={() => setPage((p) => p - 1)}
                                >
                                    Anterior
                                </button>
                                <button
                                    className="btn btn-ghost"
                                    disabled={page + 1 >= data.totalPages}
                                    onClick={() => setPage((p) => p + 1)}
                                >
                                    Siguiente
                                </button>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </>
    );
}
