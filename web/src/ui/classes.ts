/*
 * Class lists shared by more than one component, so a change of look happens in
 * one place. Tailwind finds class names by scanning source text, so every name
 * must appear whole: never build one from pieces such as `bg-${color}`.
 */

/** Focus ring of every control: keyboard users must see where they are. */
const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** A titled block of the page. */
export const card = "rounded-2xl border border-line bg-surface p-4 shadow-sm";

/** Heading of a card. */
export const heading = "mb-3 text-lg font-semibold";

/** Visible label above a control. */
export const label = "mb-1 block text-sm font-medium text-muted";

/**
 * Text input and select. 44px high for a thumb; 16px text because iOS zooms
 * the page when a smaller input gets focus.
 */
export const control =
  "h-12 w-full rounded-xl border border-control bg-surface px-3 text-base " +
  focusRing +
  " " +
  // An attribute selector, not read-only: a <select> always matches :read-only.
  "aria-invalid:border-danger [&[readonly]]:opacity-60";

/** The main action of a form. */
export const primaryButton =
  "h-12 w-full rounded-xl bg-accent px-4 text-lg font-semibold text-on-accent motion-safe:active:scale-98 " +
  focusRing +
  " disabled:opacity-60";

/** Back, Skip, Cancel and other actions beside the main one. */
export const secondaryButton =
  "h-12 w-full rounded-xl border-2 border-accent bg-surface px-4 font-semibold motion-safe:active:scale-98 " + focusRing;

/** An action that destroys data. */
export const dangerButton =
  "h-12 w-full rounded-xl border-2 border-danger bg-surface px-4 font-semibold text-danger " + focusRing;

/** A checkbox with its text; the whole 44px row can be tapped. */
export const checkboxRow = "flex min-h-11 items-center gap-3";

/** The box itself. */
export const checkbox = "size-5 accent-accent " + focusRing;

/** Error text under a field or a form. */
export const errorText = "mt-1 block text-sm text-danger";

/** On the header bar the accent ring would not show, so the ring takes the text colour. */
const barFocusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-bar";

/** A button on the header bar. 44px for a thumb. */
export const headerButton = "h-11 min-w-11 rounded-full px-3 text-sm font-semibold " + barFocusRing;

/** One choice of a switch on the header bar; the pressed one is filled. */
export const toggleButton = headerButton + " aria-pressed:bg-on-bar aria-pressed:text-bar";

/** The account line under the header: the whole row opens the account. */
export const statusBar =
  "block min-h-11 w-full border-b border-line bg-surface px-4 py-2 text-sm font-semibold wrap-anywhere " + focusRing;

/** One theme in the settings panel. The pressed one has a thick accent border. */
export const themeOption =
  "flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border-2 border-line bg-surface font-semibold " +
  focusRing +
  " aria-pressed:border-accent";
