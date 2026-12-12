import { ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";

export default function ForbiddenPage() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-4 py-16">
      <p className="font-mono text-sm text-muted-foreground">403</p>
      <h1 className="flex items-center gap-2 font-display text-3xl font-extrabold tracking-tight">
        <ShieldAlert className="h-7 w-7" aria-hidden="true" />
        Administrator access required
      </h1>
      <p className="text-sm text-muted-foreground">
        This area is limited to administrators. Your account does not have that role, and the
        API enforces the same rule independently of this page.
      </p>
      <Button asChild>
        <Link to="/events" data-testid="forbidden-events-link">
          Back to events
        </Link>
      </Button>
    </div>
  );
}
