import type { ReactNode } from "react";
import { NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useIsAuthenticated, useMsal } from "@azure/msal-react";
import { InteractionStatus } from "@azure/msal-browser";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import BookingsPage from "./pages/BookingsPage";
import CatalogPage from "./pages/CatalogPage";
import ReportsPage from "./pages/ReportsPage";
import AuditPage from "./pages/AuditPage";
import { getUserRoles, hasAnyRole } from "./auth/roles";
import type { Role } from "./auth/roles";
import { Icon } from "./components/Icon";
import type { IconName } from "./components/Icon";
import { EmptyState } from "./components/ui";

function ProtectedRoute({
    allowedRoles,
    children,
}: {
    allowedRoles?: Role[];
    children: ReactNode;
}) {
    const isAuthenticated = useIsAuthenticated();
    const { accounts, inProgress } = useMsal();

    if (!isAuthenticated) {
        if (inProgress !== InteractionStatus.None) {
            return <EmptyState title="Cargando sesión..." />;
        }
        return <Navigate to="/login" replace />;
    }

    if (allowedRoles) {
        const roles = getUserRoles(accounts[0]);
        if (!hasAnyRole(roles, allowedRoles)) {
            return (
                <div className="card">
                    <EmptyState title="Sin acceso">
                        Tu rol no tiene permiso para ver esta página.
                    </EmptyState>
                </div>
            );
        }
    }

    return <>{children}</>;
}

interface NavItem {
    to: string;
    label: string;
    icon: IconName;
    roles?: Role[];
}

const NAV_ITEMS: NavItem[] = [
    { to: "/dashboard", label: "Inicio", icon: "dashboard" },
    { to: "/bookings", label: "Reservas", icon: "calendar", roles: ["ADMIN", "TECNICO", "ESTUDIANTE"] },
    { to: "/catalog", label: "Catálogo", icon: "box", roles: ["ADMIN", "TECNICO"] },
    { to: "/reports", label: "Reportería", icon: "chart", roles: ["ADMIN"] },
    { to: "/audit", label: "Auditoría", icon: "shield", roles: ["ADMIN", "AUDITOR"] },
];

function initials(name: string): string {
    return name
        .split(/[\s@.]+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]!.toUpperCase())
        .join("");
}

function Layout({ children }: { children: ReactNode }) {
    const isAuthenticated = useIsAuthenticated();
    const { instance, accounts } = useMsal();
    const location = useLocation();

    if (location.pathname === "/login" || !isAuthenticated) {
        return <>{children}</>;
    }

    const account = accounts[0];
    const roles = getUserRoles(account);
    const displayName = account?.name || account?.username || "Usuario";

    const handleLogout = () => {
        instance.logoutRedirect({ postLogoutRedirectUri: "/" }).catch((e) => console.error(e));
    };

    return (
        <div className="app-shell">
            <aside className="sidebar">
                <div className="brand">
                    <span className="brand-mark">
                        <Icon name="flask" size={18} />
                    </span>
                    CampusLab
                </div>

                <nav className="nav" aria-label="Principal">
                    <span className="nav-label">Menú</span>
                    {NAV_ITEMS.filter((item) => !item.roles || hasAnyRole(roles, item.roles)).map(
                        (item) => (
                            <NavLink
                                key={item.to}
                                to={item.to}
                                className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
                            >
                                <Icon name={item.icon} size={18} />
                                {item.label}
                            </NavLink>
                        ),
                    )}
                </nav>

                <div className="sidebar-user">
                    <span className="avatar" aria-hidden="true">
                        {initials(displayName)}
                    </span>
                    <div className="sidebar-user-info">
                        <div className="sidebar-user-name" title={displayName}>
                            {displayName}
                        </div>
                        <div className="sidebar-user-role">{roles.join(", ")}</div>
                    </div>
                    <button
                        className="icon-btn"
                        onClick={handleLogout}
                        title="Cerrar sesión"
                        aria-label="Cerrar sesión"
                    >
                        <Icon name="logout" size={18} />
                    </button>
                </div>
            </aside>

            <main className="main">
                <div className="page">{children}</div>
            </main>
        </div>
    );
}

export default function AppRouter() {
    const isAuthenticated = useIsAuthenticated();

    return (
        <Layout>
            <Routes>
                <Route path="/login" element={<LoginPage />} />

                <Route
                    path="/dashboard"
                    element={
                        <ProtectedRoute>
                            <DashboardPage />
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/bookings"
                    element={
                        <ProtectedRoute allowedRoles={["ADMIN", "TECNICO", "ESTUDIANTE"]}>
                            <BookingsPage />
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/catalog"
                    element={
                        <ProtectedRoute allowedRoles={["ADMIN", "TECNICO"]}>
                            <CatalogPage />
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/reports"
                    element={
                        <ProtectedRoute allowedRoles={["ADMIN"]}>
                            <ReportsPage />
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/audit"
                    element={
                        <ProtectedRoute allowedRoles={["ADMIN", "AUDITOR"]}>
                            <AuditPage />
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/"
                    element={<Navigate to={isAuthenticated ? "/dashboard" : "/login"} replace />}
                />
                <Route
                    path="*"
                    element={<Navigate to={isAuthenticated ? "/dashboard" : "/login"} replace />}
                />
            </Routes>
        </Layout>
    );
}
