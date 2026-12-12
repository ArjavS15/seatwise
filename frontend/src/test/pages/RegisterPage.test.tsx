import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import RegisterPage from "@/pages/RegisterPage";
import * as authService from "@/services/authService";
import { apiError, makeUser, renderWithProviders } from "@/test/helpers";

vi.mock("@/services/authService", () => ({
  login: vi.fn(),
  register: vi.fn(),
  me: vi.fn(),
}));

function renderRegister(route = "/register") {
  return renderWithProviders(
    <Routes>
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/events" element={<h1>Events destination</h1>} />
    </Routes>,
    { route },
  );
}

async function fillForm({
  name = "Ada Lovelace",
  email = "ada@example.com",
  password = "Secret123!",
  confirm,
}: {
  name?: string;
  email?: string;
  password?: string;
  confirm?: string;
} = {}) {
  const user = userEvent.setup();
  await user.type(screen.getByTestId("register-name-input"), name);
  await user.type(screen.getByTestId("register-email-input"), email);
  await user.type(screen.getByTestId("register-password-input"), password);
  await user.type(screen.getByTestId("register-confirm-input"), confirm ?? password);
  await user.click(screen.getByTestId("register-submit"));
  return user;
}

describe("RegisterPage", () => {
  beforeEach(() => {
    vi.mocked(authService.register).mockRejectedValue(
      apiError(500, "UNEXPECTED", "Registration failed."),
    );
  });

  it("requires a name, a valid email and a strong enough password", async () => {
    const user = userEvent.setup();
    renderRegister();

    await user.click(screen.getByTestId("register-submit"));

    expect(await screen.findByText("Enter your full name.")).toBeInTheDocument();
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByText("Use at least 8 characters.")).toBeInTheDocument();
    expect(authService.register).not.toHaveBeenCalled();
  });

  it("rejects a password confirmation that does not match", async () => {
    renderRegister();

    await fillForm({ password: "Secret123!", confirm: "Secret125!" });

    expect(await screen.findByText("Passwords do not match.")).toBeInTheDocument();
  });

  it("maps a duplicate email onto the email field", async () => {
    vi.mocked(authService.register).mockRejectedValue(
      apiError(
        409,
        "EMAIL_ALREADY_REGISTERED",
        "An account with this email address already exists.",
      ),
    );
    renderRegister();

    await fillForm();

    expect(
      await screen.findByText("An account with this email already exists."),
    ).toBeInTheDocument();
  });

  it("stores the token and navigates on success", async () => {
    vi.mocked(authService.register).mockResolvedValue({
      access_token: "registered-token",
      token_type: "bearer",
      expires_in: 3600,
      user: makeUser({ email: "ada@example.com", full_name: "Ada Lovelace" }),
    });
    renderRegister();

    await fillForm();

    expect(await screen.findByText("Events destination")).toBeInTheDocument();
    expect(localStorage.getItem("seatwise.token")).toBe("registered-token");
  });
});
