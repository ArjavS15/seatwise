import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Navbar } from "@/components/layout/Navbar";
import * as authService from "@/services/authService";
import { TOKEN_KEY, makeUser, renderWithProviders, signIn } from "@/test/helpers";

vi.mock("@/services/authService", () => ({
  login: vi.fn(),
  register: vi.fn(),
  me: vi.fn(),
}));

describe("Navbar", () => {
  beforeEach(() => {
    vi.mocked(authService.me).mockRejectedValue(new Error("no session"));
  });

  it("offers sign in and registration to anonymous visitors", async () => {
    renderWithProviders(<Navbar />);

    expect(await screen.findByTestId("auth-login-link")).toBeInTheDocument();
    expect(screen.getByTestId("auth-register-link")).toBeInTheDocument();
    expect(screen.queryByTestId("nav-bookings-link")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-admin-link")).not.toBeInTheDocument();
  });

  it("shows the bookings link to a signed-in user", async () => {
    signIn(makeUser());
    renderWithProviders(<Navbar />);

    expect(await screen.findByTestId("nav-bookings-link")).toBeInTheDocument();
    expect(screen.getByTestId("nav-user-email")).toHaveTextContent("user@example.com");
    expect(screen.queryByTestId("nav-admin-link")).not.toBeInTheDocument();
  });

  it("shows the admin link only to administrators", async () => {
    signIn(makeUser({ role: "ADMIN", email: "admin@example.com" }));
    renderWithProviders(<Navbar />);

    expect(await screen.findByTestId("nav-admin-link")).toBeInTheDocument();
  });

  it("clears the session on sign out", async () => {
    signIn(makeUser());
    renderWithProviders(<Navbar />);
    await screen.findByTestId("auth-logout-button");

    await userEvent.setup().click(screen.getByTestId("auth-logout-button"));

    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(await screen.findByTestId("auth-login-link")).toBeInTheDocument();
  });

  it("toggles the theme and remembers the choice", async () => {
    const user = userEvent.setup();
    renderWithProviders(<Navbar />);
    await screen.findByTestId("theme-toggle");

    await user.click(screen.getByTestId("theme-toggle"));

    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem("seatwise.theme")).toBe("dark");
  });
});
