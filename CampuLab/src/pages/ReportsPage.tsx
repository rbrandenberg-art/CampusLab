import { useState } from "react";
import { useApiData } from "../api/useApiData";
import type { Kpis } from "../api/types";
import {
    EmptyState,
    ErrorState,
    LoadingRows,
    PageHeader,
    StatCard,
} from "../components/ui";

type Range = "last24h" | "last7d";

const RANGE_LABEL: Record<Range, string> = {
    last24h: "Últimas 24 h",
    last7d: "Últimos 7 días",
};

interface TopResource {
    resourceId: number;
    cantidadReservas: number;
}

/** "2026-12-03T14:00:00Z" → "14:00"; si no es fecha, devuelve el texto tal cual. */
function hourLabel(hour: string): string {
    const d = new Date(hour);
    if (Number.isNaN(d.getTime())) return hour;
    return d.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
}

function HourlyChart({ points }: { points: Kpis["reservasPorHora"] }) {
    const max = Math.max(1, ...points.map((p) => p.count));
    // Con muchas barras, mostramos sólo algunas etiquetas para que no se encimen.
    const every = Math.ceil(points.length / 12);

    return (
        <>
            <div className="bar-chart">
                {points.map((p) => (
                    <div key={p.hour} className="bar-col" title={`${hourLabel(p.hour)} · ${p.count} reservas`}>
                        <div className="bar-col-fill" style={{ height: `${(p.count / max) * 100}%` }} />
                    </div>
                ))}
            </div>
            <div className="bar-axis" aria-hidden="true">
                {points.map((p, i) => (
                    <span key={p.hour}>{i % every === 0 ? hourLabel(p.hour) : ""}</span>
                ))}
            </div>
        </>
    );
}

export default function ReportsPage() {
    const [range, setRange] = useState<Range>("last24h");
    const kpis = useApiData<Kpis>(`/api/report/kpis?range=${range}`);
    const top = useApiData<TopResource[]>(`/api/report/top-resources?range=${range}`);

    const total = kpis.data?.reservasPorHora.reduce((s, p) => s + p.count, 0) ?? 0;
    const ciclo = kpis.data?.tiempoCicloPromedioMinutos;

    return (
        <>
            <PageHeader
                title="Reportería"
                subtitle="Indicadores de uso de laboratorios y equipos."
                actions={
                    <div className="chips" role="group" aria-label="Rango">
                        {(Object.keys(RANGE_LABEL) as Range[]).map((r) => (
                            <button key={r} className="chip" aria-pressed={range === r} onClick={() => setRange(r)}>
                                {RANGE_LABEL[r]}
                            </button>
                        ))}
                    </div>
                }
            />

            {kpis.error ? (
                <div className="card">
                    <ErrorState
                        message={kpis.error}
                        hint="Revisa que ms-campuslab-report esté disponible detrás del BFF."
                        onRetry={kpis.reload}
                    />
                </div>
            ) : (
                <>
                    <div className="grid grid-stats">
                        <StatCard
                            label="Reservas en el período"
                            value={kpis.loading ? "—" : total.toLocaleString("es-CL")}
                            hint={RANGE_LABEL[range]}
                        />
                        <StatCard
                            label="Equipos ocupados ahora"
                            value={kpis.loading ? "—" : kpis.data?.equiposOcupados ?? 0}
                        />
                        <StatCard
                            label="Tiempo de ciclo promedio"
                            value={kpis.loading || ciclo == null ? "—" : `${Math.round(ciclo)} min`}
                            hint="Desde la solicitud hasta la devolución"
                        />
                    </div>

                    <div className="card">
                        <div className="card-header">
                            <h2>Reservas por hora</h2>
                        </div>
                        {kpis.loading ? (
                            <LoadingRows rows={4} />
                        ) : kpis.data && kpis.data.reservasPorHora.length > 0 ? (
                            <HourlyChart points={kpis.data.reservasPorHora} />
                        ) : (
                            <EmptyState title="Sin reservas en este período" />
                        )}
                    </div>
                </>
            )}

            <div className="card">
                <div className="card-header">
                    <h2>Recursos más reservados</h2>
                </div>
                {top.loading ? (
                    <LoadingRows rows={3} />
                ) : top.error ? (
                    <ErrorState message={top.error} onRetry={top.reload} />
                ) : !top.data || top.data.length === 0 ? (
                    <EmptyState title="Sin datos todavía" />
                ) : (
                    <div className="table-wrap">
                        <table className="table">
                            <thead>
                                <tr>
                                    <th>Recurso</th>
                                    <th className="num">Reservas</th>
                                </tr>
                            </thead>
                            <tbody>
                                {top.data.map((t) => (
                                    <tr key={t.resourceId}>
                                        <td>Recurso #{t.resourceId}</td>
                                        <td className="num">{t.cantidadReservas}</td>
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
