import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import LoginPage from "@/pages/LoginPage";
import * as authService from "@/services/authService";
import { apiError, makeUser, renderWithProviders } from "@/test/helpers";

vi.mock("@/services/authService", () => ({
  login: vi.fn(),
  register: vi.fn(),
  me: vi.fn(),
}));

function renderLogin(route = "/login") {
  return renderWithProviders(
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/events" element={<h1>Events destination</h1>} />
      <Route path="/bookings" element={<h1>Bookings destination</h1>} />
    </Routes>,
    { route },
  );
}

async function submitCredentials(email = "user@example.com", password = "Secret123!") {
  const user = userEvent.setup();
  await user.type(screen.getByTestId("login-email-input"), email);
  await user.type(screen.getByTestId("login-password-input"), password);
  await user.click(screen.getByTestId("login-submit"));
}

describe("LoginPage", () => {
  beforeEach(() => {
    vi.mocked(authService.login).mockRejectedValue(
      apiError(401, "INVALID_CREDENTIALS", "Invalid email or password."),
    );
  });

  it("validates the email and password before calling the API", async () => {
    const user = userEvent.setup();
    renderLogin();

    await user.click(screen.getByTestId("login-submit"));

    expect(await screen.findByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByText("Enter your password.")).toBeInTheDocument();
    expect(authService.login).not.toHaveBeenCalled();
  });

  it("rejects a malformed email address", async () => {
    const user = userEvent.setup();
    renderLogin();

    await user.type(screen.getByTestId("login-email-input"), "not-an-email");
    await user.type(screen.getByTestId("login-password-input"), "Secret123!");
    await user.click(screen.getByTestId("login-submit"));

    expect(await screen.findByText("Enter a valid email address.")).toBeInTheDocument();
  });

  it("shows the server message for invalid credentials", async () => {
    renderLogin();

    await submitCredentials();

    expect(await screen.findByTestId("login-error")).toHaveTextContent(
      "Email or password is incorrect.",
    );
  });

  it("explains a deactivated account instead of blaming the password", async () => {
    vi.mocked(authService.login).mockRejectedValue(
      apiError(403, "ACCOUNT_INACTIVE", "This account has been deactivated."),
    );
    renderLogin();

    await submitCredentials();

    expect(await screen.findByTestId("login-error")).toHaveTextContent(
      "This account has been deactivated.",
    );
  });

  it("stores the token and navigates on success", async () => {
    vi.mocked(authService.login).mockResolvedValue({
      access_token: "signed-token",
      token_type: "bearer",
      expires_in: 3600,
      user: makeUser(),
    });
    renderLogin();

    await submitCredentials();

    expect(await screen.findByText("Events destination")).toBeInTheDocument();
    expect(localStorage.getItem("seatwise.token")).toBe("signed-token");
  });

  it("respects the returnTo parameter after signing in", async () => {
    vi.mocked(authService.login).mockResolvedValue({
      access_token: "signed-token",
      token_type: "bearer",
      expires_in: 3600,
      user: makeUser(),
    });
    renderLogin("/login?returnTo=%2Fbookings");

    await submitCredentials();

    expect(await screen.findByText("Bookings destination")).toBeInTheDocument();
  });
});
