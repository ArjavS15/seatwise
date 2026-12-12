import { screen } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { RequireAdmin, RequireAuth } from "@/routes/guards";
import * as authService from "@/services/authService";
import { makeUser, renderWithProviders, signIn } from "@/test/helpers";

vi.mock("@/services/authService", () => ({
  login: vi.fn(),
  register: vi.fn(),
  me: vi.fn(),
}));

function renderGuarded(route: string) {
  return renderWithProviders(
    <Routes>
      <Route element={<RequireAuth />}>
        <Route path="/bookings" element={<h1>My bookings page</h1>} />
      </Route>
      <Route element={<RequireAdmin />}>
        <Route path="/admin" element={<h1>Admin page</h1>} />
      </Route>
      <Route path="/login" element={<h1>Login page</h1>} />
      <Route path="/forbidden" element={<h1>Forbidden page</h1>} />
    </Routes>,
    { route },
  );
}

describe("route guards", () => {
  beforeEach(() => {
    vi.mocked(authService.me).mockRejectedValue(new Error("no session"));
  });

  it("sends an anonymous visitor to the login page", async () => {
    renderGuarded("/bookings");

    expect(await screen.findByText("Login page")).toBeInTheDocument();
  });

  it("lets a signed-in user reach their bookings", async () => {
    signIn(makeUser());
    renderGuarded("/bookings");

    expect(await screen.findByText("My bookings page")).toBeInTheDocument();
  });

  it("keeps a normal user out of the administrator area", async () => {
    signIn(makeUser({ role: "USER" }));
    renderGuarded("/admin");

    expect(await screen.findByText("Forbidden page")).toBeInTheDocument();
  });

  it("lets an administrator into the admin area", async () => {
    signIn(makeUser({ role: "ADMIN", email: "admin@example.com" }));
    renderGuarded("/admin");

    expect(await screen.findByText("Admin page")).toBeInTheDocument();
  });

  it("sends an anonymous visitor to login rather than to forbidden", async () => {
    renderGuarded("/admin");

    expect(await screen.findByText("Login page")).toBeInTheDocument();
  });
});
