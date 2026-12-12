import {
  ArrowRight,
  CalendarCheck,
  QrCode,
  ShieldCheck,
  Ticket,
  Users,
  XCircle,
} from "lucide-react";
import { Link } from "react-router-dom";

import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";

const FEATURES = [
  {
    icon: Ticket,
    title: "Live seat inventory",
    body: "Every booking decrements real inventory inside a transaction, so the count you see is the count that exists.",
  },
  {
    icon: ShieldCheck,
    title: "Accounts that hold up",
    body: "Argon2id password hashing and signed access tokens. Roles are read from the server, never from the browser.",
  },
  {
    icon: Users,
    title: "Built for administrators",
    body: "Publish events, adjust pricing, extend capacity and watch availability — without touching the database.",
  },
  {
    icon: XCircle,
    title: "Cancellation that restores seats",
    body: "Cancel before the event starts and the tickets return to inventory immediately and exactly once.",
  },
];

const STEPS = [
  {
    icon: CalendarCheck,
    title: "Find your event",
    body: "Search by name or venue, filter by category, date or price, and check the seats still available.",
  },
  {
    icon: Ticket,
    title: "Choose your seats",
    body: "Pick a quantity, see the total before you confirm, and book in one step — no payment forms, no surprises.",
  },
  {
    icon: QrCode,
    title: "Keep your reference",
    body: "Every booking gets a reference such as SW-7K3M9QX2. Manage or cancel it any time before the doors open.",
  },
];

export default function LandingPage() {
  const { status } = useAuth();
  const authenticated = status === "authenticated";

  return (
    <div className="space-y-20">
      <section className="grid gap-10 border-b border-border pb-14 lg:grid-cols-[1.5fr_1fr] lg:items-end">
        <div>
          <p className="label-caps">Event ticketing, without the guesswork</p>
          <h1 className="mt-4 font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
            Every seat.
            <br />
            Every event.
            <br />
            Seamlessly booked.
          </h1>
          <p className="mt-5 max-w-xl text-base text-muted-foreground">
            Seatwise is a ticket booking platform for concerts, conferences, sports and theatre.
            Browse what is on, book the seats you want, and manage the reservation yourself — with
            inventory that is always accurate.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button size="lg" asChild>
              <Link to="/events" data-testid="hero-browse-link">
                Browse events
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            {!authenticated && (
              <Button size="lg" variant="outline" asChild>
                <Link to="/register" data-testid="hero-register-link">
                  Create an account
                </Link>
              </Button>
            )}
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-8 border-l border-border pl-6">
          {[
            ["01", "Seat inventory", "Counted, locked and committed per booking"],
            ["02", "Booking reference", "Quotable, unique, printed for support"],
            ["03", "Cancellation", "Owner only, before the start, seats restored"],
            ["04", "Administration", "Create, edit, extend capacity, delete safely"],
          ].map(([number, term, description]) => (
            <div key={number}>
              <dt className="font-mono text-xs text-muted-foreground">{number}</dt>
              <dd className="mt-1 font-display text-sm font-semibold">{term}</dd>
              <dd className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="features-heading">
        <p className="label-caps">What makes it work</p>
        <h2
          id="features-heading"
          className="mt-2 font-display text-2xl font-extrabold tracking-tight sm:text-3xl"
        >
          Booking that behaves like a ledger
        </h2>
        <div className="mt-8 grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2">
          {FEATURES.map((feature) => (
            <article key={feature.title} className="bg-background p-6">
              <feature.icon className="h-5 w-5" aria-hidden="true" />
              <h3 className="mt-4 font-display text-base font-semibold">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{feature.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="how-heading" className="border-t border-border pt-14">
        <p className="label-caps">How booking works</p>
        <h2
          id="how-heading"
          className="mt-2 font-display text-2xl font-extrabold tracking-tight sm:text-3xl"
        >
          Three steps, no dead ends
        </h2>
        <ol className="mt-8 grid gap-8 sm:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title} className="border-t border-foreground pt-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-muted-foreground">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <step.icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 font-display text-base font-semibold">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-col items-start justify-between gap-6 rounded-xl border border-border bg-card p-8 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-xl font-extrabold tracking-tight">
            Ready when you are
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Upcoming events are listed with live availability. No account needed to look.
          </p>
        </div>
        <Button asChild data-testid="landing-cta-browse">
          <Link to="/events">
            See what is on
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
      </section>
    </div>
  );
}
