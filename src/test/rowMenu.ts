import { fireEvent, screen } from "@testing-library/react";

/** A transaction row's actions live in a "..." menu: open it, then pick the item. */
export async function openRowAction(txId: string, action: "edit" | "delete") {
  fireEvent.click(screen.getByTestId(`tx-actions-${txId}`));
  const item = await screen.findByTestId(`tx-${action}-${txId}`);
  fireEvent.click(item);
}
