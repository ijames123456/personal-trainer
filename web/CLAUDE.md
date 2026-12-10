# web/ rules

## UI
- Follow [DESIGN.md](../DESIGN.md): Tailwind v4, token colours, shared classes in `web/src/ui/classes.ts`. Update it when the look changes.

## SonarQube rules
`npm run lint` does not report these; only SonarQube in the editor does. Follow them when writing code.
- Component props are read-only: `Readonly<Props>`.
- A context `value` that is an object keeps its identity between renders: `useMemo`, with `useCallback` for its functions.
- Use `<output className="block …">`, not `role="status"`.
- A fixed list used only for membership checks is a `Set` with `has()`.
- Type form submit events as `SubmitEvent<HTMLFormElement>`, not the deprecated `FormEvent`.
- No `void` to discard a return value (use a block body). `void` on a promise nobody awaits is fine.
- Do not pass a possible plain object to `String()`, unless only primitives or Errors can arrive (then suppress it).
- URLs use `https://`, dummy base URLs in tests included.
- Suppress only when the fix would be wrong or the warning cannot apply: `NOSONAR <rule id>: reason` on the line Sonar reports.
