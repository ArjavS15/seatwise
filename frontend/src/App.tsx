import { Link, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";

/**
 * Application shell.
 *
 * Phase 2 delivers the design tokens, typography and routing skeleton. The landing
 * page, event discovery, booking flow and administration screens replace the
 * placeholder below in Phase 6.
 */
export default function App() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="hairline border-x-0 border-t-0">
        <div className="container-page flex h-16 items-center justify-between">
          <Link
            to="/"
            className="font-display text-lg font-extrabold tracking-tight"
            data-testid="nav-wordmark"
          >
            Seatwise
          </Link>
          <span className="label-caps hidden sm:block">Event ticketing</span>
        </div>
      </header>

      <main className="container-page flex-1 py-16">
        <Routes>
          <Route
            path="/"
            element={
              <section className="max-w-2xl">
                <p className="label-caps">Phase 2 · foundation</p>
                <h1 className="mt-4 font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
                  Every seat. Every event.
                </h1>
                <p className="mt-4 max-w-xl text-muted-foreground">
                  Seatwise is an event ticket booking platform. Discover events, book
                  seats transactionally, and manage your reservations from one place.
                </p>
              </section>
            }
          />
        </Routes>
      </main>

      <footer className="hairline border-x-0 border-b-0">
        <div className="container-page flex h-16 items-center justify-between">
          <span className="text-sm text-muted-foreground">Seatwise</span>
          <span className="font-mono text-xs text-muted-foreground">v0.1.0</span>
        </div>
      </footer>

      <Toaster position="top-right" closeButton />
    </div>
  );
}
