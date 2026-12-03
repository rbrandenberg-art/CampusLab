import { Link } from "react-router-dom";
import { useMsal } from "@azure/msal-react";
import { getUserRoles } from "../auth/roles";
import type { Role } from "../auth/roles";
import { Icon } from "../components/Icon";
import type { IconName } from "../components/Icon";

interface QuickLink {
    to: string;
    icon: IconName;
    title: string;
    text: string;
    roles: Role[];
}

const QUICK_LINKS: QuickLink[] = [
    {
        to: "/reports",
        icon: "chart",
        title: "Ocupación de labs",
        text: "Indicadores de uso y reservas por hora.",
        roles: ["ADMIN"],
    },
    {
        to: "/bookings",
        icon: "calendar",
        title: "Reservas por preparar",
        text: "Reservas aprobadas que requieren preparar sala o equipo.",
        roles: ["ADMIN", "TECNICO"],
    },
    {
        to: "/catalog",
        icon: "box",
        title: "Catálogo de recursos",
        text: "Laboratorios, equipos e insumos con su stock.",
        roles: ["ADMIN", "TECNICO"],
    },
    {
        to: "/bookings",
        icon: "calendar",
        title: "Tus próximas reservas",
        text: "Revisa el estado de tus solicitudes.",
        roles: ["ESTUDIANTE"],
    },
    {
        to: "/audit",
        icon: "shield",
        title: "Timeline de auditoría",
        text: "Acceso de solo lectura a los eventos del sistema.",
        roles: ["ADMIN", "AUDITOR"],
    },
];

function greeting(): string {
    const h = new Date().getHours();
    if (h < 12) return "Buenos días";
    if (h < 20) return "Buenas tardes";
    return "Buenas noches";
}

export default function DashboardPage() {
    const { accounts } = useMsal();
    const roles = getUserRoles(accounts[0]);
    const firstName = (accounts[0]?.name || "").split(" ")[0];
    const links = QUICK_LINKS.filter((l) => l.roles.some((r) => roles.includes(r)));

    return (
        <>
            <section className="welcome">
                <div>
                    <h1>
                        {greeting()}
                        {firstName ? `, ${firstName}` : ""}
                    </h1>
                    <p>Esto es lo que puedes hacer hoy en CampusLab.</p>
                </div>
            </section>

            {links.length > 0 ? (
                <div className="grid grid-cards">
                    {links.map((l) => (
                        <Link key={l.title} to={l.to} className="card quick-link">
                            <span className="quick-link-icon">
                                <Icon name={l.icon} />
                            </span>
                            <div>
                                <h3>{l.title}</h3>
                                <p>{l.text}</p>
                            </div>
                        </Link>
                    ))}
                </div>
            ) : (
                <div className="card">
                    <div className="state">
                        <h3>Tu cuenta no tiene un rol asignado</h3>
                        <p>Pide a un administrador que te asigne un rol en Azure AD.</p>
                    </div>
                </div>
            )}
        </>
    );
}
