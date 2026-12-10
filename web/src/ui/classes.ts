/*
 * Class lists shared by more than one component, so a change of look happens in
 * one place. Tailwind finds class names by scanning source text, so every name
 * must appear whole: never build one from pieces such as `bg-${color}`.
 */

/** Focus ring of every control: keyboard users must see where they are. */
const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** A titled block of the page. */
export const card = "rounded-xl border border-line bg-surface p-4";

/** Heading of a card. */
export const heading = "mb-3 text-lg font-semibold";

/** Visible label above a control. */
export const label = "mb-1 block text-sm font-medium text-muted";

/**
 * Text input and select. 44px high for a thumb; 16px text because iOS zooms
 * the page when a smaller input gets focus.
 */
export const control =
  "h-11 w-full rounded-lg border border-control bg-surface px-3 text-base " +
  focusRing +
  " " +
  // An attribute selector, not read-only: a <select> always matches :read-only.
  "aria-invalid:border-danger [&[readonly]]:opacity-60";

/** The main action of a form. */
export const primaryButton =
  "h-11 w-full rounded-lg bg-accent px-4 font-semibold text-on-accent " +
  focusRing +
  " disabled:opacity-60";

/** Error text under a field or a form. */
export const errorText = "mt-1 block text-sm text-danger";

/** One choice of a small switch; the pressed one is filled. 44px for a thumb. */
export const toggleButton =
  "h-11 min-w-11 rounded-lg border border-control bg-surface px-3 text-sm font-medium " +
  focusRing +
  " aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-on-accent";
