import { useMemo, useState } from "react";
import { useApiData } from "../api/useApiData";
import type { Booking, BookingStatus } from "../api/types";
import {
    Badge,
    EmptyState,
    ErrorState,
    LoadingRows,
    PageHeader,
} from "../components/ui";
import { formatDate } from "../components/format";
import { BOOKING_STATUS_LABEL, bookingStatusTone } from "../components/status";
import { Icon } from "../components/Icon";

const FILTERS: (BookingStatus | "TODAS")[] = [
    "TODAS",
    "SOLICITADA",
    "APROBADA",
    "EN_PREPARACION",
    "EN_USO",
    "DEVUELTA",
    "CANCELADA",
];

export default function BookingsPage() {
    const { data, loading, error, reload } = useApiData<Booking[]>("/api/bookings");
    const [filter, setFilter] = useState<BookingStatus | "TODAS">("TODAS");

    const counts = useMemo(() => {
        const c: Partial<Record<BookingStatus, number>> = {};
        for (const b of data ?? []) c[b.status] = (c[b.status] ?? 0) + 1;
        return c;
    }, [data]);

    const rows = (data ?? []).filter((b) => filter === "TODAS" || b.status === filter);

    return (
        <>
            <PageHeader
                title="Reservas"
                subtitle="Solicitudes de laboratorios y equipos y su estado actual."
                actions={
                    <button className="btn btn-ghost" onClick={reload} disabled={loading}>
                        <Icon name="refresh" size={16} /> Actualizar
                    </button>
                }
            />

            <div className="chips" role="group" aria-label="Filtrar por estado">
                {FILTERS.map((f) => {
                    const n = f === "TODAS" ? data?.length : counts[f];
                    return (
                        <button
                            key={f}
                            className="chip"
                            aria-pressed={filter === f}
                            onClick={() => setFilter(f)}
                        >
                            {f === "TODAS" ? "Todas" : BOOKING_STATUS_LABEL[f]}
                            {n ? ` · ${n}` : ""}
                        </button>
                    );
                })}
            </div>

            <div className="card">
                {loading ? (
                    <LoadingRows />
                ) : error ? (
                    <ErrorState message={error} onRetry={reload} />
                ) : rows.length === 0 ? (
                    <EmptyState title="No hay reservas">
                        {filter === "TODAS"
                            ? "Aún no se ha registrado ninguna reserva."
                            : `No hay reservas en estado “${BOOKING_STATUS_LABEL[filter]}”.`}
                    </EmptyState>
                ) : (
                    <div className="table-wrap">
                        <table className="table">
                            <thead>
                                <tr>
                                    <th>#</th>
                                    <th>Recurso</th>
                                    <th>Solicitante</th>
                                    <th>Estado</th>
                                    <th>Inicio</th>
                                    <th>Término</th>
                                    <th>Notas</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((b) => (
                                    <tr key={b.id}>
                                        <td className="mono muted">{b.id}</td>
                                        <td>Recurso #{b.resourceId}</td>
                                        <td className="truncate" title={b.requesterId}>
                                            {b.requesterId}
                                        </td>
                                        <td>
                                            <Badge tone={bookingStatusTone(b.status)}>
                                                {BOOKING_STATUS_LABEL[b.status] ?? b.status}
                                            </Badge>
                                        </td>
                                        <td>{formatDate(b.startTime)}</td>
                                        <td>{formatDate(b.endTime)}</td>
                                        <td className="truncate muted" title={b.notes ?? ""}>
                                            {b.notes || "—"}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </>
    );
}
