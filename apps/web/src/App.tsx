import { Navigate, Outlet, Route, Routes, useNavigate } from "react-router-dom";
import { clearToken, getToken } from "./auth/auth";
import LoginPage from "./pages/LoginPage";
import ClaimsPage from "./pages/ClaimsPage";
import ClaimDetailPage from "./pages/ClaimDetailPage";

function ProtectedLayout() {
  const navigate = useNavigate();

  if (!getToken()) {
    return <Navigate to="/login" replace />;
  }

  function handleLogout() {
    clearToken();
    navigate("/login", { replace: true });
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-brand">
          <span className="brand-mark small">D</span>
          <span>DockClaim</span>
        </div>

        <div className="topbar-right">
          <span className="topbar-caption">Supplier recovery workspace</span>
          <button className="logout-button" onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </header>

      <Outlet />
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedLayout />}>
        <Route path="/" element={<Navigate to="/claims" replace />} />
        <Route path="/claims" element={<ClaimsPage />} />
        <Route path="/claims/:id" element={<ClaimDetailPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/claims" replace />} />
    </Routes>
  );
}