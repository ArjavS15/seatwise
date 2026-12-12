import { ArrowLeft, Compass } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-4 py-16">
      <p className="font-mono text-sm text-muted-foreground">404</p>
      <h1 className="font-display text-3xl font-extrabold tracking-tight">
        This page does not exist
      </h1>
      <p className="text-sm text-muted-foreground">
        The link may be out of date, or the event may have been removed by an administrator.
      </p>
      <div className="flex gap-2">
        <Button asChild>
          <Link to="/events" data-testid="not-found-events-link">
            <Compass className="h-4 w-4" aria-hidden="true" />
            Browse events
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link to="/" data-testid="not-found-home-link">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Home
          </Link>
        </Button>
      </div>
    </div>
  );
}
