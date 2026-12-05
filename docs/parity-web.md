# Web ↔ mobile parity: what mobile has that web lacks

Compared against `spend-mobile` (branch `feat/advisor-proposals`, 3805eaa) on 2026-12-05.
The opposite direction (web features missing on mobile) is tracked by the `mobile-parity` session in the mobile repo.

## Mobile has, web lacks → built here

| # | Feature | Mobile | Web before | Server used |
|---|---------|--------|------------|-------------|
| 1 | **Bots**: connect Telegram / Discord / WhatsApp, first-time setup with pasted tokens, manual steps, disconnect | `features/bots`, Profile → Bots | Server code only (`supabase/functions/bot`), no screen | `bot` edge function: `status`, `setup`, `connect`, `disconnect` |
| 2 | **Inbox draft review**: receipt photo sent to a bot, "date was guessed" warning, pick wallet + category before approving | `inbox-item/[id]` | Approve uses the draft's wallet (or the first one) and its category as-is; no photo | `bot` action `photo` (signed link, 5 min); `transaction_inbox.raw_data.photo` / `date_guessed` |
| 3 | **Categories page**: list, add, rename, delete; `Lainnya` locked | `categories`, `category/[id]` | Add/delete only inside the budget category picker; no rename | Tables only. Rename rewrites `category` text in `transactions`, `recurring_rules`, `transaction_inbox`, then the category row, then recomputes linked budgets (same order as mobile) |
| 4 | **Recurring catch-up on return**: due rules run again when the app comes back | `use-recurring-runner` (AppState active) | Runs once after login/load | Client runner, unchanged |

## Already at parity (different shape)

- Budget history → web budget page period picker (12 periods).
- Calendar day screen → web day breakdown dialog.
- Score history → web score history dialog.
- Advisor history → web chat history (advisor work lives on `claude/advisor-upgrade-36a93a`).
- Transaction detail screen → web edit dialog shows the same fields.
- Language screen → web header/preferences.
- Receipt scan (smart / local) → web scan modal has both modes.
- Calculator on amount fields → web `CalculatorModal`.

## Skipped: phone-only

| Feature | Why |
|---------|-----|
| Share sheet → inbox (`share`, expo-sharing) | Needs the OS share sheet. The web equivalent (Web Share Target) needs an installable PWA manifest; the scan modal already covers receipts on web. |
| Pull-to-refresh | Touch gesture; react-query refetches on window focus. |
| Welcome / onboarding hero | Web has its own auth page. |
| Draggable sheets, native dialogs | Platform UI; web uses dialogs. |
| Home menu grid, bottom tabs | Phone navigation; web has the sidebar. |
| On-device ML Kit OCR | Native module; web uses its own OCR in the scan modal. |
| EAS builds / OTA updates | Mobile delivery only. |

## Out of scope here

- Advisor actions from mobile `feat/advisor-proposals` (import, move, change records): covered by web branch `claude/advisor-upgrade-36a93a`.
