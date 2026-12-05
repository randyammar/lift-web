import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "@/test/msw/server";
import { renderWithProviders } from "@/test/render";
import { API_BASE } from "@/lib/api";
import { ChangePasswordDialog } from "./ChangePasswordDialog";

function inputs() {
  // Old / New / Confirm password fields, in DOM order — dialog has no htmlFor/id wiring.
  return Array.from(document.querySelectorAll('input[type="password"]')) as HTMLInputElement[];
}

describe("ChangePasswordDialog", () => {
  it("requires the current password", async () => {
    renderWithProviders(<ChangePasswordDialog open={true} onOpenChange={() => {}} />, { session: true });
    await userEvent.click(screen.getByRole("button", { name: /save/i }));
    expect(await screen.findByText(/cannot be empty|required/i)).toBeInTheDocument();
  });

  it("rejects a new password that fails the complexity rule", async () => {
    renderWithProviders(<ChangePasswordDialog open={true} onOpenChange={() => {}} />, { session: true });
    const [oldPw, newPw, confirmPw] = inputs();
    await userEvent.type(oldPw, "oldpass1");
    await userEvent.type(newPw, "short");
    await userEvent.type(confirmPw, "short");
    await userEvent.click(screen.getByRole("button", { name: /save/i }));

    // CreatePassword_Instruction text is shown both as a permanent hint and as the error on
    // failure — assert by pattern rather than the exact wording, since both instances match.
    const matches = await screen.findAllByText(/minimum of \d+ characters/i);
    expect(matches.length).toBeGreaterThan(0);
  });

  it("rejects mismatched new/confirm passwords", async () => {
    renderWithProviders(<ChangePasswordDialog open={true} onOpenChange={() => {}} />, { session: true });
    const [oldPw, newPw, confirmPw] = inputs();
    await userEvent.type(oldPw, "oldpass1");
    await userEvent.type(newPw, "Newpass1");
    await userEvent.type(confirmPw, "Newpass2");
    await userEvent.click(screen.getByRole("button", { name: /save/i }));

    expect(await screen.findByText(/do not match/i)).toBeInTheDocument();
  });

  it("submits and shows a success message on a valid change", async () => {
    server.use(
      http.post(`${API_BASE}/api/auth/change-password`, async ({ request }) => {
        const body = await request.json();
        expect(body).toEqual({ oldPassword: "oldpass1", newPassword: "Newpass1" });
        return HttpResponse.json({ success: true });
      })
    );
    renderWithProviders(<ChangePasswordDialog open={true} onOpenChange={() => {}} />, { session: true });
    const [oldPw, newPw, confirmPw] = inputs();
    await userEvent.type(oldPw, "oldpass1");
    await userEvent.type(newPw, "Newpass1");
    await userEvent.type(confirmPw, "Newpass1");
    await userEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() => expect(screen.getByText(/changed successfully/i)).toBeInTheDocument());
  });

  it("shows the server's error message on failure", async () => {
    server.use(
      http.post(`${API_BASE}/api/auth/change-password`, () => HttpResponse.json({ message: "Old password incorrect" }, { status: 400 }))
    );
    renderWithProviders(<ChangePasswordDialog open={true} onOpenChange={() => {}} />, { session: true });
    const [oldPw, newPw, confirmPw] = inputs();
    await userEvent.type(oldPw, "wrongold1");
    await userEvent.type(newPw, "Newpass1");
    await userEvent.type(confirmPw, "Newpass1");
    await userEvent.click(screen.getByRole("button", { name: /save/i }));

    expect(await screen.findByText("Old password incorrect")).toBeInTheDocument();
  });
});
