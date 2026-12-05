import { describe, expect, it } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "@/test/msw/server";
import { renderWithProviders } from "@/test/render";
import { API_BASE, getSessionId, getUsername } from "@/lib/api";
import { Login } from "./Login";

async function fillCredentials(username: string, password: string) {
  await userEvent.type(screen.getByLabelText(/username/i), username);
  await userEvent.type(screen.getByLabelText(/password/i), password);
}

describe("Login", () => {
  it("preselects the last used server and merges it with the API's server list", async () => {
    localStorage.setItem("visionai_last_server", "myserver:9999");
    localStorage.setItem("visionai_server_history", JSON.stringify(["myserver:9999"]));

    renderWithProviders(<Login />, { route: "/login" });

    await waitFor(() => expect(screen.getByPlaceholderText("host:port")).toHaveValue("myserver:9999"));
  });

  it("falls back to local server history when /api/servers fails", async () => {
    server.use(http.get(`${API_BASE}/api/servers`, () => new HttpResponse(null, { status: 500 })));
    localStorage.setItem("visionai_server_history", JSON.stringify(["fallback:1234"]));

    renderWithProviders(<Login />, { route: "/login" });
    await userEvent.click(screen.getByPlaceholderText("host:port"));

    await waitFor(() => expect(screen.getByText("fallback:1234")).toBeInTheDocument());
  });

  it("shows WPF's Caps Lock indicator while Caps Lock is on in the password box", () => {
    renderWithProviders(<Login />);
    const password = document.getElementById("login-password")!;
    fireEvent.keyDown(password, { key: "A", modifierCapsLock: true });
    expect(screen.getByRole("status", { name: "Caps Lock is On" })).toBeInTheDocument();
    fireEvent.keyUp(password, { key: "CapsLock", modifierCapsLock: false });
    expect(screen.queryByRole("status", { name: "Caps Lock is On" })).toBeNull();
  });

  it("requires both username and password before submitting", async () => {
    renderWithProviders(<Login />, { route: "/login" });
    await userEvent.click(screen.getByRole("button", { name: "Login" }));
    expect(await screen.findByText(/username and password are required/i)).toBeInTheDocument();
  });

  it("logs in successfully: stores session/username and records server history", async () => {
    server.use(
      http.post(`${API_BASE}/api/auth/login`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        expect(body).toMatchObject({ username: "alice", password: "secret" });
        return HttpResponse.json({ success: true, sessionId: "new-session", username: "alice" });
      })
    );

    renderWithProviders(<Login />, { route: "/login", path: "/login" });
    await fillCredentials("alice", "secret");
    await userEvent.click(screen.getByRole("button", { name: "Login" }));

    await waitFor(() => expect(getSessionId()).toBe("new-session"));
    expect(getUsername()).toBe("alice");
    expect(localStorage.getItem("visionai_last_server")).not.toBeNull();
  });

  it("while the login runs it shows the WPF splash steps (progress bar + current step text), then completes", async () => {
    let attemptId = "";
    const steps = [
      { progress: 0.1, key: "SystemInit_InitializingAudience" },
      { progress: 0.3, key: "SystemInit_BuildingUserDataCenter" },
    ];
    let polls = 0;
    server.use(
      http.post(`${API_BASE}/api/auth/login`, async ({ request }) => {
        attemptId = ((await request.json()) as { attemptId: string }).attemptId;
        await new Promise((r) => setTimeout(r, 1500));
        return HttpResponse.json({ success: true, sessionId: "slow-session", username: "alice" });
      }),
      http.get(`${API_BASE}/api/auth/login-progress/:attemptId`, ({ params }) => {
        expect(params.attemptId).toBe(attemptId);
        return HttpResponse.json(steps[Math.min(polls++, steps.length - 1)]);
      }),
    );

    renderWithProviders(<Login />, { route: "/login", path: "/login" });
    await fillCredentials("alice", "secret");
    await userEvent.click(screen.getByRole("button", { name: "Login" }));

    expect(await screen.findByTestId("login-splash")).toBeInTheDocument();
    expect(await screen.findByText("Building User Data Center...", {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "30");
    expect(await screen.findByText("Completed initialization", {}, { timeout: 3000 })).toBeInTheDocument();
    await waitFor(() => expect(getSessionId()).toBe("slow-session"));
  });

  it("goes back to the form with the error when the login fails during the splash", async () => {
    server.use(http.post(`${API_BASE}/api/auth/login`, () => HttpResponse.json({ message: "Account disabled" }, { status: 401 })));
    renderWithProviders(<Login />, { route: "/login" });
    await fillCredentials("alice", "x");
    await userEvent.click(screen.getByRole("button", { name: "Login" }));

    expect(await screen.findByText("Account disabled")).toBeInTheDocument();
    expect(screen.queryByTestId("login-splash")).not.toBeInTheDocument();
    expect(screen.getByLabelText(/username/i)).toHaveValue("alice");
  });

  it("shows the invalid-credentials message when the gateway returns success:false", async () => {
    server.use(http.post(`${API_BASE}/api/auth/login`, () => HttpResponse.json({ success: false })));
    renderWithProviders(<Login />, { route: "/login" });

    await fillCredentials("alice", "wrong");
    await userEvent.click(screen.getByRole("button", { name: "Login" }));

    expect(await screen.findByText(/invalid username or password/i)).toBeInTheDocument();
  });

  it("surfaces the server's error message on a rejected login", async () => {
    server.use(
      http.post(`${API_BASE}/api/auth/login`, () => HttpResponse.json({ message: "Account disabled" }, { status: 401 }))
    );
    renderWithProviders(<Login />, { route: "/login" });

    await fillCredentials("alice", "whatever");
    await userEvent.click(screen.getByRole("button", { name: "Login" }));

    expect(await screen.findByText("Account disabled")).toBeInTheDocument();
  });

  it('shows the "logged out elsewhere" modal when api.ts flagged that reason before redirecting here, and clears the flag', async () => {
    sessionStorage.setItem("sessionExpired", "elsewhere");
    renderWithProviders(<Login />, { route: "/login" });

    expect(await screen.findByText(/logged out because your account was accessed from another device/i)).toBeInTheDocument();
    expect(sessionStorage.getItem("sessionExpired")).toBeNull();
  });

  it("shows the plain session-expired modal for a non-elsewhere flag", async () => {
    sessionStorage.setItem("sessionExpired", "1");
    renderWithProviders(<Login />, { route: "/login" });

    expect(await screen.findByText(/your session has expired/i)).toBeInTheDocument();
  });
});
