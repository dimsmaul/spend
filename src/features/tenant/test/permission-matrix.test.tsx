import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import React, { useState } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { useLocaleStore } from "@/stores/localeStore";
import { PermissionMatrix } from "../components/roles-tab";
import { CATALOGUE, toggleBox as toggle } from "./harness";

const Harness = ({ initial, ...rest }: { initial: string[]; readOnly?: boolean; locked?: boolean }) => {
  const [value, setValue] = useState(initial);
  return (
    <>
      <PermissionMatrix catalogue={CATALOGUE} value={value} onChange={setValue} {...rest} />
      <output data-testid="value">{value.join(",")}</output>
    </>
  );
};

beforeEach(() => useLocaleStore.setState({ locale: "en" }));
afterEach(cleanup);

describe("PermissionMatrix", () => {
  it("groups permissions under Company and Finance", () => {
    render(<Harness initial={[]} />);
    const text = screen.getByTestId("permission-matrix").textContent!;
    expect(text.indexOf("Company")).toBeLessThan(text.indexOf("Finance"));
    expect(text).toContain("Edit company profile");
    expect(text).toContain("finance.reports.read");
  });

  it("toggles a permission on and off", () => {
    render(<Harness initial={["finance.accounts.read"]} />);
    toggle("perm-finance.reports.read");
    expect(screen.getByTestId("value").textContent).toBe("finance.accounts.read,finance.reports.read");
    toggle("perm-finance.accounts.read");
    expect(screen.getByTestId("value").textContent).toBe("finance.reports.read");
  });

  it("read-only and locked matrices cannot be changed", () => {
    const { unmount } = render(<Harness initial={["finance.accounts.read"]} readOnly />);
    toggle("perm-finance.reports.read");
    expect(screen.getByTestId("value").textContent).toBe("finance.accounts.read");
    unmount();

    render(<Harness initial={[]} locked />);
    expect(screen.getByTestId("perm-finance.reports.read").getAttribute("aria-checked")).toBe("true");
    toggle("perm-finance.reports.read");
    expect(screen.getByTestId("value").textContent).toBe("");
  });
});
