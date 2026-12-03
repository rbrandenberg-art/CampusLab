import { useMsal, useIsAuthenticated } from "@azure/msal-react";
import { InteractionStatus } from "@azure/msal-browser";
import { Navigate } from "react-router-dom";
import { loginRequest } from "../authConfig";
import { Icon } from "../components/Icon";

function MicrosoftLogo() {
    return (
        <svg width="18" height="18" viewBox="0 0 21 21" aria-hidden="true">
            <rect x="1" y="1" width="9" height="9" fill="#f25022" />
            <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
            <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
            <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
        </svg>
    );
}

export default function LoginPage() {
    const { instance, inProgress } = useMsal();
    const isAuthenticated = useIsAuthenticated();
    const busy = inProgress !== InteractionStatus.None;

    if (isAuthenticated) {
        return <Navigate to="/dashboard" replace />;
    }

    const handleLogin = () => {
        if (!busy) {
            // select_account: Microsoft siempre muestra el selector de cuentas
            // (incluye "Usar otra cuenta") en vez de entrar con la última usada.
            instance
                .loginRedirect({ ...loginRequest, prompt: "select_account" })
                .catch((e) => console.error(e));
        }
    };

    return (
        <div className="login">
            <section className="login-hero">
                <div className="brand" style={{ padding: 0 }}>
                    <span className="brand-mark">
                        <Icon name="flask" size={18} />
                    </span>
                    CampusLab
                </div>

                <div>
                    <h1>Reserva laboratorios y equipos en un solo lugar</h1>
                    <p>
                        Solicita recursos, sigue el estado de tus reservas y revisa la ocupación de los
                        laboratorios del campus en tiempo real.
                    </p>
                </div>

                <ul className="login-features">
                    <li><Icon name="calendar" size={18} /> Reservas con flujo de aprobación</li>
                    <li><Icon name="box" size={18} /> Catálogo con stock disponible</li>
                    <li><Icon name="chart" size={18} /> Indicadores de uso por hora</li>
                </ul>
            </section>

            <section className="login-panel">
                <div className="card login-card">
                    <div>
                        <h2>Iniciar sesión</h2>
                        <p className="muted" style={{ marginTop: 6 }}>
                            Usa tu cuenta institucional de Microsoft para continuar.
                        </p>
                    </div>

                    <button className="btn btn-primary btn-lg" onClick={handleLogin} disabled={busy}>
                        {busy ? "Conectando..." : (<><MicrosoftLogo /> Continuar con Microsoft</>)}
                    </button>

                    <p className="login-foot">
                        <Icon name="lock" size={14} /> Autenticación segura con Microsoft Entra ID
                    </p>
                </div>
            </section>
        </div>
    );
}
