import { CalendarDays, LogOut, Menu, Moon, Sun, Ticket, X } from "lucide-react";
import { useState } from "react";
import { Link, NavLink } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/hooks/useTheme";
import { cn } from "@/lib/utils";

const linkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    "rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150 hover:bg-muted",
    isActive ? "text-foreground" : "text-muted-foreground",
  );

export function Navbar() {
  const { user, status, isAdmin, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);

  const authenticated = status === "authenticated";

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background">
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link
            to="/"
            className="flex items-center gap-2 font-display text-lg font-extrabold tracking-tight"
            data-testid="nav-wordmark"
          >
            <span
              aria-hidden="true"
              className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground"
            >
              <Ticket className="h-4 w-4" />
            </span>
            Seatwise
          </Link>

          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            <NavLink to="/events" className={linkClass} data-testid="nav-events-link">
              Events
            </NavLink>
            {authenticated && (
              <NavLink to="/bookings" className={linkClass} data-testid="nav-bookings-link">
                My bookings
              </NavLink>
            )}
            {isAdmin && (
              <NavLink to="/admin" className={linkClass} data-testid="nav-admin-link">
                Admin
              </NavLink>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={toggle}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            data-testid="theme-toggle"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>

          {status === "loading" ? (
            <Skeleton className="h-8 w-24" />
          ) : authenticated ? (
            <div className="hidden items-center gap-2 md:flex">
              <span
                className="max-w-40 truncate font-mono text-xs text-muted-foreground"
                title={user?.email}
                data-testid="nav-user-email"
              >
                {user?.email}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={logout}
                data-testid="auth-logout-button"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign out
              </Button>
            </div>
          ) : (
            <div className="hidden items-center gap-2 md:flex">
              <Button variant="ghost" size="sm" asChild>
                <Link to="/login" data-testid="auth-login-link">
                  Sign in
                </Link>
              </Button>
              <Button size="sm" asChild>
                <Link to="/register" data-testid="auth-register-link">
                  Create account
                </Link>
              </Button>
            </div>
          )}

          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            onClick={() => setMenuOpen((open) => !open)}
            data-testid="nav-mobile-toggle"
          >
            {menuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </Button>
        </div>
      </div>

      {menuOpen && (
        <div id="mobile-menu" className="border-t border-border md:hidden">
          <nav aria-label="Mobile" className="container-page flex flex-col gap-1 py-3">
            <NavLink
              to="/events"
              className={linkClass}
              onClick={() => setMenuOpen(false)}
              data-testid="mobile-events-link"
            >
              <CalendarDays className="mr-2 inline h-4 w-4" aria-hidden="true" />
              Events
            </NavLink>
            {authenticated && (
              <NavLink
                to="/bookings"
                className={linkClass}
                onClick={() => setMenuOpen(false)}
                data-testid="mobile-bookings-link"
              >
                My bookings
              </NavLink>
            )}
            {isAdmin && (
              <NavLink
                to="/admin"
                className={linkClass}
                onClick={() => setMenuOpen(false)}
                data-testid="mobile-admin-link"
              >
                Admin
              </NavLink>
            )}
            <div className="mt-2 flex flex-col gap-2 border-t border-border pt-3">
              {authenticated ? (
                <>
                  <span className="font-mono text-xs text-muted-foreground">{user?.email}</span>
                  <Button variant="outline" size="sm" onClick={logout} data-testid="mobile-logout-button">
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Sign out
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="outline" size="sm" asChild>
                    <Link to="/login" onClick={() => setMenuOpen(false)} data-testid="mobile-login-link">
                      Sign in
                    </Link>
                  </Button>
                  <Button size="sm" asChild>
                    <Link
                      to="/register"
                      onClick={() => setMenuOpen(false)}
                      data-testid="mobile-register-link"
                    >
                      Create account
                    </Link>
                  </Button>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
