import { AlertCircle, ArrowRight } from "lucide-react";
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

export default function RegisterPage() {
  const { register, status } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnTo = searchParams.get("returnTo") ?? "/events";

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (status === "authenticated") {
      navigate(returnTo, { replace: true });
    }
  }, [status, navigate, returnTo]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (fullName.trim().length < 2) nextErrors.fullName = "Enter your full name.";
    if (!EMAIL_PATTERN.test(email.trim())) nextErrors.email = "Enter a valid email address.";
    if (password.length < 8) nextErrors.password = "Use at least 8 characters.";
    if (password !== confirmPassword) nextErrors.confirmPassword = "Passwords do not match.";
    setErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    setPending(true);
    try {
      await register({ full_name: fullName.trim(), email: email.trim(), password });
      toast.success("Account created", { description: "You are signed in and ready to book." });
      navigate(returnTo, { replace: true });
    } catch (cause) {
      const apiError = toApiError(cause);
      if (apiError.code === "EMAIL_ALREADY_REGISTERED") {
        setErrors({ email: "An account with this email already exists." });
      } else if (apiError.code === "VALIDATION_ERROR") {
        setFormError(apiError.message);
      } else {
        setFormError(apiError.message);
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <p className="label-caps">Join Seatwise</p>
      <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight">Create account</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        One account for every event you book, with your references kept in one place.
      </p>

      <Card className="mt-8">
        <CardHeader>
          <CardTitle>Your details</CardTitle>
          <CardDescription>Passwords are hashed with Argon2id before they are stored.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4" data-testid="register-form" noValidate>
            <Field label="Full name" required error={errors.fullName}>
              {(props) => (
                <Input
                  {...props}
                  autoComplete="name"
                  value={fullName}
                  onChange={(change) => setFullName(change.target.value)}
                  placeholder="Ada Lovelace"
                  data-testid="register-name-input"
                />
              )}
            </Field>

            <Field label="Email" required error={errors.email}>
              {(props) => (
                <Input
                  {...props}
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(change) => setEmail(change.target.value)}
                  placeholder="you@example.com"
                  data-testid="register-email-input"
                />
              )}
            </Field>

            <Field
              label="Password"
              required
              error={errors.password}
              hint="At least 8 characters."
            >
              {(props) => (
                <Input
                  {...props}
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(change) => setPassword(change.target.value)}
                  placeholder="Choose a password"
                  data-testid="register-password-input"
                />
              )}
            </Field>

            <Field label="Confirm password" required error={errors.confirmPassword}>
              {(props) => (
                <Input
                  {...props}
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(change) => setConfirmPassword(change.target.value)}
                  placeholder="Repeat your password"
                  data-testid="register-confirm-input"
                />
              )}
            </Field>

            {formError && (
              <p
                role="alert"
                data-testid="register-error"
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
              data-testid="register-submit"
            >
              {pending ? "Creating account…" : "Create account"}
              {!pending && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
            </Button>
          </form>

          <p className="mt-4 text-sm text-muted-foreground">
            Already registered?{" "}
            <Link
              to={`/login?returnTo=${encodeURIComponent(returnTo)}`}
              className="font-medium text-foreground underline underline-offset-4"
              data-testid="register-login-link"
            >
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
