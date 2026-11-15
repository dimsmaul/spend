import { describe, it, expect, afterEach, beforeEach } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n/I18nContext";
import { MembersPage } from "../view/members-page";
import { getAuthorizedUsers, updateUser, removeUser, resetUsersStore } from "../query/users";
import type { AuthorizedUser } from "@/types";

const user = (over: Partial<AuthorizedUser>): AuthorizedUser => ({
  id: "u1",
  name: "Admin Satu",
  email: "admin1@spend.local",
  role: "admin",
  status: "active",
  createdAt: "2026-11-01T00:00:00.000Z",
  ...over,
});

const seed = () =>
  resetUsersStore([
    user({}),
    user({ id: "u2", name: "Admin Dua", email: "admin2@spend.local" }),
    user({ id: "u3", name: "Budi", email: "budi@spend.local", role: "member" }),
    user({ id: "u4", name: "Siti", email: "siti@spend.local", role: "member", status: "invited" }),
  ]);

beforeEach(seed);
afterEach(() => {
  cleanup();
  resetUsersStore();
});

describe("updateUser API", () => {
  it("updates name, role and status and persists them", async () => {
    const res = await updateUser("budi@spend.local", {
      name: "  Budi Baru ",
      email: "budi@spend.local",
      role: "admin",
      status: "disabled",
    });
    expect(res.error).toBeNull();
    const saved = (await getAuthorizedUsers()).find((u) => u.id === "u3")!;
    expect(saved).toMatchObject({ name: "Budi Baru", role: "admin", status: "disabled", email: "budi@spend.local" });
  });

  it("changes the email (trimmed, lower-cased) and the user is then found under the new one", async () => {
    const res = await updateUser("budi@spend.local", {
      name: "Budi",
      email: "  Budi.Baru@Spend.Local ",
      role: "member",
      status: "active",
    });
    expect(res.error).toBeNull();
    const list = await getAuthorizedUsers();
    expect(list.find((u) => u.id === "u3")!.email).toBe("budi.baru@spend.local");
    expect(list.some((u) => u.email === "budi@spend.local")).toBe(false);
    expect((await updateUser("budi.baru@spend.local", { name: "B2", email: "budi.baru@spend.local", role: "member", status: "active" })).error).toBeNull();
  });

  it("rejects an invalid email and an email already used by someone else", async () => {
    const bad = await updateUser("u3", { name: "Budi", email: "not-an-email", role: "member", status: "active" });
    expect(bad.error?.message).toBe("members.emailInvalid");
    const empty = await updateUser("u3", { name: "Budi", email: "  ", role: "member", status: "active" });
    expect(empty.error?.message).toBe("members.emailRequired");
    const taken = await updateUser("u3", { name: "Budi", email: "ADMIN1@spend.local", role: "member", status: "active" });
    expect(taken.error?.message).toBe("members.errors.emailTaken");
    expect((await getAuthorizedUsers()).find((u) => u.id === "u3")!.email).toBe("budi@spend.local");
  });

  it("finds the user by id as well as by email", async () => {
    expect((await updateUser("u3", { name: "X", email: "budi@spend.local", role: "member", status: "active" })).error).toBeNull();
  });

  it("returns translated-key errors for unknown user and blank name", async () => {
    expect((await updateUser("nobody@x.com", { name: "A", email: "a@x.com", role: "member", status: "active" })).error?.message).toBe(
      "members.errors.userNotFound"
    );
    expect((await updateUser("u3", { name: "  ", email: "budi@spend.local", role: "member", status: "active" })).error?.message).toBe(
      "members.errors.nameRequired"
    );
  });

  it("cannot change the status of an invited user", async () => {
    const res = await updateUser("siti@spend.local", { name: "Siti", email: "siti@spend.local", role: "member", status: "active" });
    expect(res.error?.message).toBe("members.errors.invitedStatusLocked");
    expect((await updateUser("siti@spend.local", { name: "Siti 2", email: "siti@spend.local", role: "admin", status: "invited" })).error).toBeNull();
  });

  it("the last active admin can be neither demoted nor disabled; another admin can", async () => {
    expect((await updateUser("u2", { name: "Admin Dua", email: "admin2@spend.local", role: "member", status: "active" })).error).toBeNull();
    const demote = await updateUser("u1", { name: "Admin Satu", email: "admin1@spend.local", role: "member", status: "active" });
    expect(demote.error?.message).toBe("members.errors.lastAdmin");
    const disable = await updateUser("u1", { name: "Admin Satu", email: "admin1@spend.local", role: "admin", status: "disabled" });
    expect(disable.error?.message).toBe("members.errors.lastAdmin");
    expect((await getAuthorizedUsers()).find((u) => u.id === "u1")).toMatchObject({ role: "admin", status: "active" });
  });
});

function renderPage() {
  window.localStorage.setItem("spend_locale", "id");
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <MemoryRouter>
          <MembersPage />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>
  );
}

describe("removeUser guard", () => {
  it("removes a normal user and an invited one; the last active admin cannot be deleted", async () => {
    expect((await removeUser("budi@spend.local")).error).toBeNull();
    expect((await removeUser("siti@spend.local")).error).toBeNull();
    expect((await removeUser("u2")).error).toBeNull(); // another admin still exists
    expect((await removeUser("u1")).error?.message).toBe("members.errors.lastAdminDelete");
    expect((await getAuthorizedUsers()).map((u) => u.id)).toEqual(["u1"]);
  });
});

describe("MembersPage delete user", () => {
  it("asks for confirmation, deletes, and refreshes the list", async () => {
    renderPage();
    fireEvent.click(await screen.findByTestId("delete-user-budi@spend.local"));
    await screen.findByText(/Hapus Budi\?/);
    expect(await getAuthorizedUsers()).toHaveLength(4); // nothing deleted before confirming
    fireEvent.click(screen.getByTestId("confirm-delete-user"));
    await waitFor(async () => expect((await getAuthorizedUsers()).some((u) => u.id === "u3")).toBe(false));
    await waitFor(() => expect(screen.queryByTestId("confirm-delete-user")).toBeNull());
    await waitFor(() => expect(screen.queryByTestId("user-row-budi@spend.local")).toBeNull());
  });

  it("cancel keeps the user", async () => {
    renderPage();
    fireEvent.click(await screen.findByTestId("delete-user-budi@spend.local"));
    fireEvent.click(await screen.findByTestId("cancel-delete-user"));
    expect((await getAuthorizedUsers()).some((u) => u.id === "u3")).toBe(true);
    expect(screen.getByTestId("user-row-budi@spend.local")).toBeDefined();
  });

  it("shows the translated last-admin error and keeps the dialog open", async () => {
    resetUsersStore([user({}), user({ id: "u3", name: "Budi", email: "budi@spend.local", role: "member" })]);
    renderPage();
    fireEvent.click(await screen.findByTestId("delete-user-admin1@spend.local"));
    fireEvent.click(await screen.findByTestId("confirm-delete-user"));
    const alert = await screen.findByTestId("delete-user-error");
    expect(alert.textContent).toContain("Admin aktif terakhir tidak dapat dihapus");
    expect(screen.getByTestId("user-row-admin1@spend.local")).toBeDefined();
  });
});

describe("MembersPage edit user", () => {
  it("opens a prefilled dialog, Enter submits, list refreshes", async () => {
    renderPage();
    fireEvent.click(await screen.findByTestId("edit-user-budi@spend.local"));
    const name = (await screen.findByTestId("edit-user-name-input")) as HTMLInputElement;
    expect(name.value).toBe("Budi");
    const email = screen.getByTestId("edit-user-email-input") as HTMLInputElement;
    expect(email.value).toBe("budi@spend.local");
    expect(email.disabled).toBe(false);

    fireEvent.change(name, { target: { value: "Budi Santoso" } });
    fireEvent.change(email, { target: { value: "budi.santoso@spend.local" } });
    fireEvent.click(screen.getByTestId("edit-role-admin"));
    fireEvent.submit(name.closest("form")!); // Enter in the field = native form submit

    await waitFor(() => expect(screen.getByText("Budi Santoso")).toBeDefined());
    const saved = (await getAuthorizedUsers()).find((u) => u.id === "u3")!;
    expect(saved.role).toBe("admin");
    expect(saved.email).toBe("budi.santoso@spend.local");
    await screen.findByTestId("user-row-budi.santoso@spend.local");
  });

  it("an invalid or duplicate email shows its message and keeps the dialog open", async () => {
    renderPage();
    fireEvent.click(await screen.findByTestId("edit-user-budi@spend.local"));
    const email = await screen.findByTestId("edit-user-email-input");
    fireEvent.change(email, { target: { value: "bukan-email" } });
    fireEvent.submit(email.closest("form")!);
    await screen.findByText("Format email tidak valid");

    fireEvent.change(email, { target: { value: "admin1@spend.local" } });
    fireEvent.submit(email.closest("form")!);
    const alert = await screen.findByTestId("edit-user-error");
    expect(alert.textContent).toContain("Email ini sudah dipakai");
  });

  it("shows the invited user's status read-only", async () => {
    renderPage();
    fireEvent.click(await screen.findByTestId("edit-user-siti@spend.local"));
    await screen.findByTestId("edit-status-invited-readonly");
    expect(screen.queryByTestId("edit-status-active")).toBeNull();
  });

  it("shows a translated error for the last-admin guard and keeps the dialog open", async () => {
    resetUsersStore([user({}), user({ id: "u3", name: "Budi", email: "budi@spend.local", role: "member" })]);
    renderPage();
    fireEvent.click(await screen.findByTestId("edit-user-admin1@spend.local"));
    const name = await screen.findByTestId("edit-user-name-input");
    fireEvent.click(screen.getByTestId("edit-status-disabled"));
    fireEvent.submit(name.closest("form")!);
    const alert = await screen.findByTestId("edit-user-error");
    expect(alert.textContent).toContain("Admin aktif terakhir");
    expect(screen.getByTestId("edit-user-name-input")).toBeDefined();
  });

  it("blank name shows the validation message", async () => {
    renderPage();
    fireEvent.click(await screen.findByTestId("edit-user-budi@spend.local"));
    const name = await screen.findByTestId("edit-user-name-input");
    fireEvent.change(name, { target: { value: "  " } });
    fireEvent.submit(name.closest("form")!);
    await screen.findByText("Nama wajib diisi");
  });
});
