import { it, expect } from "bun:test";
import React from "react";
import { render, act } from "@testing-library/react";
import { Dialog as D } from "@base-ui/react/dialog";

// Minimal repro: a base-ui Dialog opened at mount should mount its popup content into the body.
// If this fails while plain ReactDOM.createPortal works, the base-ui popups are broken in the test env.
it("base-ui Dialog open at mount renders its popup", async () => {
  render(
    <D.Root open>
      <D.Portal>
        <D.Popup>
          <D.Title>hello-popup</D.Title>
        </D.Popup>
      </D.Portal>
    </D.Root>
  );
  await act(async () => {
    await new Promise((r) => setTimeout(r, 200));
  });
  expect(document.body.textContent).toContain("hello-popup");
});
