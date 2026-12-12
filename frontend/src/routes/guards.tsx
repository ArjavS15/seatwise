import { Navigate, Outlet, useLocation } from "react-router-dom";

import { LoadingState } from "@/components/common/States";
import { useAuth } from "@/context/AuthContext";

/** Redirects anonymous visitors to sign in, remembering where they were heading. */
export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return <LoadingState variant="detail" label="Checking your session" />;
  }

  if (status !== "authenticated") {
    const returnTo = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?returnTo=${encodeURIComponent(returnTo)}`} replace />;
  }

  return <Outlet />;
}

/** Frontend guard only; the backend independently enforces the ADMIN role. */
export function RequireAdmin() {
  const { status, isAdmin } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return <LoadingState variant="detail" label="Checking your permissions" />;
  }

  if (status !== "authenticated") {
    const returnTo = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?returnTo=${encodeURIComponent(returnTo)}`} replace />;
  }

  if (!isAdmin) {
    return <Navigate to="/forbidden" replace />;
  }

  return <Outlet />;
}
