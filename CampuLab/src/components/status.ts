import type { BookingStatus } from "../api/types";
import type { Tone } from "./ui";

/** Texto legible para cada estado del ciclo de vida de una reserva. */
export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
    SOLICITADA: "Solicitada",
    APROBADA: "Aprobada",
    EN_PREPARACION: "En preparación",
    EN_USO: "En uso",
    DEVUELTA: "Devuelta",
    CANCELADA: "Cancelada",
};

/**
 * Color del badge por estado:
 * - warning: espera una acción (alguien tiene que aprobarla)
 * - info / primary: avanzando en el flujo
 * - success: ciclo cerrado bien
 * - neutral: cancelada (cerrada sin uso)
 */
export function bookingStatusTone(status: BookingStatus): Tone {
    switch (status) {
        case "SOLICITADA":
            return "warning";
        case "APROBADA":
        case "EN_PREPARACION":
            return "info";
        case "EN_USO":
            return "primary";
        case "DEVUELTA":
            return "success";
        case "CANCELADA":
            return "neutral";
        default:
            return "neutral";
    }
}

/**
 * Acciones posibles desde cada estado. Refleja la máquina de estados de
 * ms-campuslab-bookings (BookingService.TRANSITIONS); el backend la valida igual.
 */
export const NEXT_ACTIONS: Record<BookingStatus, { to: BookingStatus; label: string; danger?: boolean }[]> = {
    SOLICITADA: [
        { to: "APROBADA", label: "Aprobar" },
        { to: "CANCELADA", label: "Cancelar", danger: true },
    ],
    APROBADA: [
        { to: "EN_PREPARACION", label: "Preparar" },
        { to: "CANCELADA", label: "Cancelar", danger: true },
    ],
    EN_PREPARACION: [{ to: "EN_USO", label: "Entregar" }],
    EN_USO: [{ to: "DEVUELTA", label: "Recibir devolución" }],
    DEVUELTA: [],
    CANCELADA: [],
};
