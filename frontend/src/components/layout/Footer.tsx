import { Link } from "react-router-dom";

import { useAuth } from "@/context/AuthContext";

export function Footer() {
  const { status, user, logout } = useAuth();
  const authenticated = status === "authenticated";

  return (
    <footer className="mt-auto border-t border-border">
      <div className="container-page flex flex-col gap-6 py-10 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-sm">
          <p className="font-display text-base font-extrabold tracking-tight">Seatwise</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Every seat. Every event. Seamlessly booked.
          </p>
        </div>

        <div className="flex gap-12">
          <div>
            <p className="label-caps mb-3">Discover</p>
            <ul className="space-y-2 text-sm">
              <li>
                <Link
                  to="/events"
                  className="text-muted-foreground transition-colors duration-150 hover:text-foreground"
                  data-testid="footer-events-link"
                >
                  Upcoming events
                </Link>
              </li>
              <li>
                <Link
                  to={authenticated ? "/bookings" : "/login?returnTo=%2Fbookings"}
                  className="text-muted-foreground transition-colors duration-150 hover:text-foreground"
                  data-testid="footer-bookings-link"
                >
                  My bookings
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="label-caps mb-3">Account</p>
            {authenticated ? (
              <ul className="space-y-2 text-sm">
                <li className="max-w-48 truncate font-mono text-xs text-muted-foreground">
                  {user?.email}
                </li>
                <li>
                  <button
                    type="button"
                    onClick={logout}
                    className="text-muted-foreground transition-colors duration-150 hover:text-foreground"
                    data-testid="footer-logout-button"
                  >
                    Sign out
                  </button>
                </li>
              </ul>
            ) : (
              <ul className="space-y-2 text-sm">
                <li>
                  <Link
                    to="/login"
                    className="text-muted-foreground transition-colors duration-150 hover:text-foreground"
                    data-testid="footer-login-link"
                  >
                    Sign in
                  </Link>
                </li>
                <li>
                  <Link
                    to="/register"
                    className="text-muted-foreground transition-colors duration-150 hover:text-foreground"
                    data-testid="footer-register-link"
                  >
                    Create account
                  </Link>
                </li>
              </ul>
            )}
          </div>
        </div>
      </div>

      <div className="border-t border-border">
        <div className="container-page flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">
            © {new Date().getFullYear()} Seatwise. Ticket booking without the guesswork.
          </p>
          <p className="font-mono text-xs text-muted-foreground">FastAPI · React · PostgreSQL</p>
        </div>
      </div>
    </footer>
  );
}
