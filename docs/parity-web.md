# Web ↔ mobile parity: what mobile has that web lacks

Compared against `spend-mobile` (branch `feat/advisor-proposals`, 3805eaa) on 2026-12-05.
The `mobile-parity` session tracks the other direction (web features that mobile lacks) in the mobile repo.

## Mobile has, web lacked → built on branch `claude/mobile-parity-features-436d1e`

| # | Feature | Mobile | Web before | Web now | Server used |
|---|---------|--------|------------|---------|-------------|
| 1 | **Bots**: connect Telegram / Discord / WhatsApp, first-time setup with pasted tokens, manual steps, disconnect | `features/bots`, Profile → Bots | Server code only (`supabase/functions/bot`), no screen | Settings → Bots card | `bot` edge function: `status`, `setup`, `connect`, `disconnect` |
| 2 | **Inbox draft review**: receipt photo sent to a bot, a warning when the date was guessed, pick wallet and category before approving | `inbox-item/[id]` | Approve used the draft's wallet (or the first one) and its category as they were; no photo | A "check" button on each draft opens a review dialog | `bot` action `photo` (signed link, 5 min); `raw_data.photo` / `date_guessed` |
| 3 | **Categories**: list, add, rename, delete; `Lainnya` locked | `categories`, `category/[id]` | Add/delete only inside the budget category picker; no rename; `Lainnya` could be deleted | Settings → Categories card; `Lainnya` is refused in the shared delete too | Tables only. Rename rewrites the `category` text in `transactions`, `recurring_rules` and `transaction_inbox`, then renames the category row, then recalculates linked budgets (same order as mobile). `category_rules` and `budget_categories` point at the category id, so they need no change. |
| 4 | **Recurring catch-up on return**: due rules run again when the app comes back | `use-recurring-runner` (when the app becomes active) | Ran once after login/load | Runs again when the tab becomes visible; a failure on that run shows nothing, as on mobile | Client runner, unchanged |
| 5 | **Accept an invitation with the emailed code** (email + code + new password) | `accept-invite` | Only the emailed link (`/auth/callback`). The `members` function's invite template sends a code, so an invited person could not join from the web. | `/accept-invite`, linked from login ("I have an invitation code") | `supabase.auth.verifyOtp({ type: "invite" })` + `updateUser({ password })` |
| 6 | **Bank CSV import**: whole file, finds the header row, real dates, money out only, skips rows imported before | `inbox-import` (`domain/csv.ts`) | Read the first 5 lines, columns 1–2, dated every row today, fell back to the first wallet | Same parser as mobile; wallet required; result shows added / already imported / incoming / unreadable | `transaction_inbox` only (one insert, `source: BANK_CSV`) |

## Open: Members (needs a decision)

| Mobile | Web |
|--------|-----|
| `members` edge function (service key): list the real Auth accounts, invite by email (code), resend an invitation, remove an account. All members are equal, with no roles. | `members/query/users.ts` calls `supabase.auth.admin.inviteUserByEmail` from the browser. That needs the service key, so with the publishable key it fails silently and the invite only lands in a local (localStorage) list. Web has roles, edit and disabled states that the server model does not have. |

**Risk on web today:** `removeUser` deletes the member's row from `profiles`. The `members` function's README says deleting a `profiles` row cascades to wallets, transactions and other records. This was not exercised here.

Options: (A) keep the web page and route invite, resend and remove through the `members` function; (B) replace it with mobile's server-backed page and drop roles. Both mean rewriting about 2,300 lines of members and auth tests, so neither was done here.

### Bank CSV import: how web now differs from before, and from mobile

- A wallet must be chosen; before, the import fell back to the bank-named or first wallet.
- The dialog stays open and shows the result (as the PDF import does) instead of closing.
- Rows with no matching category rule get `Lainnya` (was `Belanja`), as on mobile (both apply category rules).
- A row with a blank description is named after the chosen wallet and its place in the whole file (`inbox.defaultDesc`), the same as mobile, so both apps spot it as a repeat.
- The repeat check reads only drafts within the file's own date range, as on mobile, which keeps it well under the API row cap.
- Known difference: web keeps cents in CSV amounts, mobile rounds to whole numbers, so a row with cents imported on one app is not matched by the other. Rupiah statements rarely have cents.

## Already at parity (different shape)

- Budget history → web budget page period picker (12 periods).
- Calendar day screen → web day breakdown dialog.
- Score history → web score history dialog.
- Advisor history → web chat history (advisor work lives on `claude/advisor-upgrade-36a93a`).
- Transaction detail screen → web edit dialog shows the same fields.
- Debt detail (pay, settle, edit, delete), goal detail (deposit, edit, delete) and wallet detail → matching web pages and dialogs.
- Language screen → web header/preferences.
- Receipt scan (smart / local) → web scan modal has both modes.
- Calculator on amount fields → web `CalculatorModal`.
- Deleting a transfer puts both wallet balances back → web does this too (`walletDeltas` in the transaction delete path).

## Skipped: phone-only

| Feature | Why |
|---------|-----|
| Share sheet → inbox (`share`, expo-sharing) | Needs the OS share sheet. The web equivalent (Web Share Target) needs an installable PWA manifest, and the scan modal already covers receipts on web. |
| Pull-to-refresh | Touch gesture; on web the bots status refetches on window focus. |
| Welcome / onboarding hero | Web has its own auth page. |
| Draggable sheets, native dialogs | Platform UI; web uses dialogs. |
| Home menu grid, bottom tabs | Phone navigation; web has the sidebar. |
| On-device ML Kit OCR | Native module; web uses its own OCR in the scan modal. |
| Live camera receipt scan (`expo-camera` view) | The web scan dialog takes an image file (`accept="image/*"`); on a phone browser that picker already offers the camera, so a live preview adds little. |
| EAS builds / OTA updates | Mobile delivery only. |

## Out of scope here

- Advisor actions from mobile `feat/advisor-proposals` (import, move, change records): covered by web branch `claude/advisor-upgrade-36a93a`.
