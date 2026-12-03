# Mobile layout verification

Direction: retain the existing MABAR student marketplace identity, teal navigation,
orange selling actions and Inter typography. ENERGY 2 / RHYTHM 2 / MOTION 1.
The scope is responsive layout and the interactions needed to use it.

## Layout decisions

- Navigation becomes a labelled Menu when the links and account actions stop fitting.
  Existing destinations remain available, including notifications and logout.
- Catalog filters collapse on narrow screens so products are reachable immediately.
  Product grids change between two and three columns according to available space.
- Chat shows either contacts or a conversation on mobile. Kembali restores the list
  and keyboard focus; direct conversation links open the conversation.
- Forms, transaction cards and admin panels stack with smaller spacing. Text and
  flex children can shrink and wrap, including long names and unbroken messages.
- Admin tables keep their column relationships in a labelled, keyboard-focusable
  horizontal scroll region. The page itself does not scroll sideways.
- Touch controls have a 44px minimum target on phones. Text inputs use 16px type,
  focused controls have a visible outline, and reduced motion is respected.
- Mobile chat uses dynamic viewport height and safe-area padding. Modal content
  scrolls within the viewport when the screen or keyboard reduces available space.

## Verification performed

PASS: all 20 HTML pages at widths 320, 375, 430, 600, 768, 860, 960, 1100,
1280 and 1440px: 200 checks, zero document horizontal overflow, zero uncaught
JavaScript errors with the test fixtures.

PASS: Menu opens, updates aria-expanded, closes with Escape and returns focus.
Filter opens/closes and its Apply action runs. Admin logout remains reachable.

PASS: contact selection opens the mobile conversation; Kembali returns to contacts;
direct chat links open the conversation; the landscape composer remains present.
Chat failure displays a retry button, retry loads contacts, and empty data displays
an explicit empty state.

PASS: existing modal layouts and the bank-payment tab fit at 375px. Catalog and
chat screenshots were visually inspected with long text fixtures.

PASS: changed JavaScript passes node --check; git diff --check is clean.

The checks use intercepted API responses and local fixtures, not a production
account or database. They do not verify real authentication, payment processing,
image upload, mobile OS keyboard behavior or every existing business operation.
They do not claim a full accessibility audit of pre-existing screens.

## Repeat the checks

Install Playwright in the development environment, install its Chromium browser,
then run `node scripts/check-mobile.cjs`. If using an already installed browser,
set `MABAR_BROWSER_PATH` to its executable. The script serves the existing public
directory locally on port 4173 and intercepts API requests; no database is needed.

After deployment, also check the app on a real phone with the on-screen keyboard,
open a populated admin table, and complete the normal login and transaction flows.
