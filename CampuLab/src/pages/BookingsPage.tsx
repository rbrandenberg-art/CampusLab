import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useMsal } from "@azure/msal-react";
import { useApiData } from "../api/useApiData";
import { useApiMutation } from "../api/useApiMutation";
import type { Booking, BookingStatus, Resource } from "../api/types";
import { getUserRoles, hasAnyRole } from "../auth/roles";
import {
    Badge,
    EmptyState,
    ErrorState,
    FormError,
    LoadingRows,
    Modal,
    PageHeader,
} from "../components/ui";
import { formatDate } from "../components/format";
import { BOOKING_STATUS_LABEL, NEXT_ACTIONS, bookingStatusTone } from "../components/status";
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

/** "2026-12-04T10:30" (input datetime-local, hora local) → ISO-8601 UTC. */
function toIso(local: string): string | null {
    return local ? new Date(local).toISOString() : null;
}

function NewBookingForm({
    resources,
    requesterId,
    onCreated,
    onCancel,
}: {
    resources: Resource[] | null;
    requesterId: string;
    onCreated: (b: Booking) => void;
    onCancel: () => void;
}) {
    const { send, pending, error } = useApiMutation();
    const available = (resources ?? []).filter((r) => r.active && r.availableStock > 0);
    const [resourceId, setResourceId] = useState(available[0]?.id?.toString() ?? "");
    const [start, setStart] = useState("");
    const [end, setEnd] = useState("");
    const [notes, setNotes] = useState("");
    const [localError, setLocalError] = useState<string | null>(null);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setLocalError(null);
        if (start && end && new Date(end) <= new Date(start)) {
            setLocalError("La hora de término debe ser posterior a la de inicio.");
            return;
        }
        const { ok, data } = await send<Booking>("/api/bookings", "POST", {
            resourceId: Number(resourceId),
            requesterId,
            startTime: toIso(start),
            endTime: toIso(end),
            notes: notes || null,
        });
        if (ok && data) onCreated(data);
    };

    return (
        <form className="form" onSubmit={submit}>
            <label className="field">
                Recurso
                {resources ? (
                    <select
                        className="input"
                        value={resourceId}
                        onChange={(e) => setResourceId(e.target.value)}
                        required
                        autoFocus
                    >
                        {available.length === 0 && <option value="">No hay recursos disponibles</option>}
                        {available.map((r) => (
                            <option key={r.id} value={r.id}>
                                {r.name} — {r.location ?? "sin ubicación"} ({r.availableStock} disp.)
                            </option>
                        ))}
                    </select>
                ) : (
                    <>
                        <input
                            className="input"
                            type="number"
                            min={1}
                            value={resourceId}
                            onChange={(e) => setResourceId(e.target.value)}
                            required
                            autoFocus
                        />
                        <small>Tu rol no puede ver el catálogo: ingresa el ID del recurso.</small>
                    </>
                )}
            </label>

            <div className="form-row">
                <label className="field">
                    Inicio
                    <input className="input" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} required />
                </label>
                <label className="field">
                    Término
                    <input className="input" type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} required />
                </label>
            </div>

            <label className="field">
                Notas <small>(opcional)</small>
                <textarea className="input" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
            </label>

            <label className="field">
                Solicitante
                <input className="input" value={requesterId} disabled />
            </label>

            <FormError message={localError ?? error} />

            <div className="form-actions">
                <button type="button" className="btn btn-ghost" onClick={onCancel}>
                    Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={pending || !resourceId}>
                    {pending ? "Enviando..." : "Solicitar reserva"}
                </button>
            </div>
        </form>
    );
}

export default function BookingsPage() {
    const { accounts } = useMsal();
    const account = accounts[0];
    const roles = getUserRoles(account);
    const canManage = hasAnyRole(roles, ["ADMIN", "TECNICO"]);
    const canSeeCatalog = canManage;

    const { data, loading, error, reload } = useApiData<Booking[]>("/api/bookings");
    // ESTUDIANTE no tiene acceso al catálogo (403): en ese caso no se pide.
    const catalog = useApiData<Resource[]>(canSeeCatalog ? "/api/catalog/resources" : null);
    const resources = canSeeCatalog && !catalog.error ? catalog.data : null;
    const resourceName = useMemo(() => {
        const map = new Map<number, string>();
        for (const r of resources ?? []) map.set(r.id, r.name);
        return (id: number) => map.get(id) ?? `Recurso #${id}`;
    }, [resources]);

    const [filter, setFilter] = useState<BookingStatus | "TODAS">("TODAS");
    const [creating, setCreating] = useState(false);
    const [toast, setToast] = useState<string | null>(null);
    const transition = useApiMutation();
    const [busyId, setBusyId] = useState<number | null>(null);

    const showToast = (msg: string) => {
        setToast(msg);
        window.setTimeout(() => setToast(null), 3500);
    };

    const changeStatus = async (b: Booking, to: BookingStatus) => {
        setBusyId(b.id);
        const { ok } = await transition.send(`/api/bookings/${b.id}/status`, "PUT", { status: to });
        setBusyId(null);
        if (ok) {
            showToast(`Reserva #${b.id}: ${BOOKING_STATUS_LABEL[b.status]} → ${BOOKING_STATUS_LABEL[to]}`);
            reload();
            catalog.reload(); // el stock cambia al aprobar
        }
    };

    const counts = useMemo(() => {
        const c: Partial<Record<BookingStatus, number>> = {};
        for (const b of data ?? []) c[b.status] = (c[b.status] ?? 0) + 1;
        return c;
    }, [data]);

    const rows = (data ?? [])
        .filter((b) => filter === "TODAS" || b.status === filter)
        .sort((a, b) => b.id - a.id);

    return (
        <>
            <PageHeader
                title="Reservas"
                subtitle="Solicitudes de laboratorios y equipos y su estado actual."
                actions={
                    <div style={{ display: "flex", gap: 8 }}>
                        <button className="btn btn-ghost" onClick={reload} disabled={loading}>
                            <Icon name="refresh" size={16} /> Actualizar
                        </button>
                        <button className="btn btn-primary" onClick={() => setCreating(true)}>
                            <Icon name="calendar" size={16} /> Nueva reserva
                        </button>
                    </div>
                }
            />

            <div className="chips" role="group" aria-label="Filtrar por estado">
                {FILTERS.map((f) => {
                    const n = f === "TODAS" ? data?.length : counts[f];
                    return (
                        <button key={f} className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>
                            {f === "TODAS" ? "Todas" : BOOKING_STATUS_LABEL[f]}
                            {n ? ` · ${n}` : ""}
                        </button>
                    );
                })}
            </div>

            <FormError message={transition.error} />

            <div className="card">
                {loading ? (
                    <LoadingRows />
                ) : error ? (
                    <ErrorState message={error} onRetry={reload} />
                ) : rows.length === 0 ? (
                    <EmptyState title="No hay reservas">
                        {filter === "TODAS"
                            ? "Crea la primera con «Nueva reserva»."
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
                                    {canManage && <th>Acciones</th>}
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((b) => (
                                    <tr key={b.id}>
                                        <td className="mono muted">{b.id}</td>
                                        <td>
                                            {resourceName(b.resourceId)}
                                            {b.notes && (
                                                <div className="muted truncate" style={{ fontSize: "0.8rem" }} title={b.notes}>
                                                    {b.notes}
                                                </div>
                                            )}
                                        </td>
                                        <td className="truncate" title={b.requesterId}>
                                            {b.requesterId}
                                        </td>
                                        <td>
                                            <Badge tone={bookingStatusTone(b.status)}>
                                                {BOOKING_STATUS_LABEL[b.status] ?? b.status}
                                            </Badge>
                                        </td>
                                        <td style={{ whiteSpace: "nowrap" }}>{formatDate(b.startTime)}</td>
                                        <td style={{ whiteSpace: "nowrap" }}>{formatDate(b.endTime)}</td>
                                        {canManage && (
                                            <td>
                                                <div className="row-actions">
                                                    {(NEXT_ACTIONS[b.status] ?? []).map((a) => (
                                                        <button
                                                            key={a.to}
                                                            className={`btn btn-sm ${a.danger ? "btn-danger" : "btn-ghost"}`}
                                                            disabled={busyId === b.id}
                                                            onClick={() => changeStatus(b, a.to)}
                                                        >
                                                            {a.label}
                                                        </button>
                                                    ))}
                                                    {NEXT_ACTIONS[b.status]?.length === 0 && (
                                                        <span className="muted">—</span>
                                                    )}
                                                </div>
                                            </td>
                                        )}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {creating && (
                <Modal title="Nueva reserva" onClose={() => setCreating(false)}>
                    <NewBookingForm
                        resources={resources}
                        requesterId={account?.username ?? ""}
                        onCancel={() => setCreating(false)}
                        onCreated={(b) => {
                            setCreating(false);
                            setFilter("TODAS");
                            showToast(`Reserva #${b.id} creada (Solicitada)`);
                            reload();
                        }}
                    />
                </Modal>
            )}

            {toast && (
                <div className="toast" role="status">
                    <Icon name="check" size={16} /> {toast}
                </div>
            )}
        </>
    );
}
