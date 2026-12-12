import { ArrowRight, AlertCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";

import { Field } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/context/AuthContext";
import { toApiError } from "@/services/api";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginPage() {
  const { login, status } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnTo = searchParams.get("returnTo") ?? "/events";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (status === "authenticated") {
      navigate(returnTo, { replace: true });
    }
  }, [status, navigate, returnTo]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const nextErrors: { email?: string; password?: string } = {};
    if (!EMAIL_PATTERN.test(email.trim())) nextErrors.email = "Enter a valid email address.";
    if (!password) nextErrors.password = "Enter your password.";
    setErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    setPending(true);
    try {
      await login(email.trim(), password);
      toast.success("Signed in", { description: "Welcome back to Seatwise." });
      navigate(returnTo, { replace: true });
    } catch (cause) {
      const apiError = toApiError(cause);
      setFormError(
        apiError.code === "ACCOUNT_INACTIVE"
          ? "This account has been deactivated."
          : "Email or password is incorrect.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <p className="label-caps">Welcome back</p>
      <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight">Sign in</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Access your bookings and reserve seats for upcoming events.
      </p>

      <Card className="mt-8">
        <CardHeader>
          <CardTitle>Account details</CardTitle>
          <CardDescription>Use the email address you registered with.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4" data-testid="login-form" noValidate>
            <Field label="Email" required error={errors.email}>
              {(props) => (
                <Input
                  {...props}
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(change) => setEmail(change.target.value)}
                  placeholder="you@example.com"
                  data-testid="login-email-input"
                />
              )}
            </Field>

            <Field label="Password" required error={errors.password}>
              {(props) => (
                <Input
                  {...props}
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(change) => setPassword(change.target.value)}
                  placeholder="Your password"
                  data-testid="login-password-input"
                />
              )}
            </Field>

            {formError && (
              <p
                role="alert"
                data-testid="login-error"
                className="flex items-start gap-2 rounded-md border border-border p-3 text-sm text-status-danger"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {formError}
              </p>
            )}

            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={pending}
              data-testid="login-submit"
            >
              {pending ? "Signing in…" : "Sign in"}
              {!pending && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
            </Button>
          </form>

          <p className="mt-4 text-sm text-muted-foreground">
            No account yet?{" "}
            <Link
              to={`/register?returnTo=${encodeURIComponent(returnTo)}`}
              className="font-medium text-foreground underline underline-offset-4"
              data-testid="login-register-link"
            >
              Create one
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
