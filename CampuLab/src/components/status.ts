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
 * Color (tono) del badge para cada estado de reserva.
 * Tonos disponibles: "success" | "warning" | "danger" | "info" | "primary" | "neutral".
 *
 * Ciclo: SOLICITADA → APROBADA → EN_PREPARACION → EN_USO → DEVUELTA  (o CANCELADA)
 */
export function bookingStatusTone(status: BookingStatus): Tone {
    // TODO(tú): decide qué color comunica mejor cada estado.
    // Ejemplo: return status === "CANCELADA" ? "danger" : "neutral";
    void status;
    return "neutral";
}
