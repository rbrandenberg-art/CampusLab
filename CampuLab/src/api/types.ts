// Tipos que reflejan los DTO de los microservicios (vía BFF).
// Los Instant de Java llegan como string ISO-8601.

export type BookingStatus =
    | "SOLICITADA"
    | "APROBADA"
    | "EN_PREPARACION"
    | "EN_USO"
    | "DEVUELTA"
    | "CANCELADA";

/** ms-campuslab-bookings → BookingResponse */
export interface Booking {
    id: number;
    resourceId: number;
    requesterId: string;
    status: BookingStatus;
    requestedAt: string | null;
    approvedAt: string | null;
    startTime: string | null;
    endTime: string | null;
    returnedAt: string | null;
    notes: string | null;
}

export type ResourceType = "LABORATORIO" | "EQUIPO" | "INSUMO";

/** ms-campuslab-catalog → ResourceResponse */
export interface Resource {
    id: number;
    name: string;
    type: ResourceType;
    description: string | null;
    location: string | null;
    totalStock: number;
    availableStock: number;
    active: boolean;
}

/** ms-campuslab-report → KpiResponseDto */
export interface Kpis {
    reservasPorHora: { hour: string; count: number }[];
    tiempoCicloPromedioMinutos: number | null;
    equiposOcupados: number;
}

/** ms-campuslab-audit → AuditEventDto */
export interface AuditEvent {
    id: number;
    eventType: string;
    bookingId: number | null;
    resourceId: number | null;
    actorId: string | null;
    occurredAt: string;
    traceId: string | null;
    correlationId: string | null;
    rawPayload: string | null;
}

/** ms-campuslab-audit → AuditEventPageDto */
export interface Page<T> {
    content: T[];
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
}
