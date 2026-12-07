# Crease: team conventions

Crease is a static web app that finds and visualizes a local min/max with the derivative-based
Bisection Method. Grading is 70% functionality and accuracy, so correct math comes first.

## Commands

- `npm run dev`: start the app
- `npm run typecheck`, `npm test`, `npm run build`: all three must pass before opening a PR
- `npm run format`: format with Prettier

## File ownership

Edit only the files you own. If you need a change in someone else's file, ask them.

| Owner                 | Files                                                                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Tina (athenavillarin) | `src/engine/*`, `src/store/useCreaseStore.ts`, `LabSheetModal`                                                                              |
| Shin (shanecanabo)    | `src/styles/tokens.css`, `index.html`, `SidebarNav`, `SolverToolbar`, `MathAnnotationBar`, `SolverView`, `FieldGuideView`                   |
| Myrr (mirai-belle)    | `TimelineDock`, `GraphControls`, `PaperHingeFlap`, `ReferenceView`, `panViewport` / `zoomViewport` in `viewport.ts`, shortcuts in `App.tsx` |
| Kye (ajileyk)         | `GraphPaperCanvas`, `src/utils/viewport.ts` (except `panViewport` / `zoomViewport`)                                                         |
| Meydj (meagenotmage)  | `src/utils/formatters.ts`, `MarginNotes`, `IterationLedger`, `ResultsSummary`, `PracticeView`                                               |

## Rules

- `src/engine/types.ts` is the shared contract. Don't change it without asking Tina.
- Only Tina edits the store. Ask for any new state or setter.
- `src/engine` must not import React.
- Parse expressions with the math.js AST only. Never use `eval()` or `Function`.
- Run the real solver through the store: `solve()` for the Solve button, `loadPreset(id)` for a
  Field Guide lesson, `setCoefficients` for the polynomial builder. Read f, f′ and their LaTeX
  from `parsed` (null while `parseError` is set). `selectIsStale` is true once the input changes
  after a Solve.
- The store starts with `MOCK_RESULT` in dev only. To test other states, call `setResult` with
  `MOCK_STATIONARY` (exact stationary hit; also `setInput(MOCK_STATIONARY_INPUT)`),
  `MOCK_WARNING` (warning shown), `MOCK_ERROR` (failed run) or `null` (before Solve).
- Import across folders through `@/`, e.g. `import { solve } from '@/engine/bisection'`. Files in
  the same folder use `./`.
- Use tabular numerals (`tabular` class) for every number shown in the UI.

## Git

- One branch per task, e.g. `feat/graph-render`. Pull `main` before starting each day.
- Small commits with short messages: `feat(graph): draw midpoint crease`.
- Open a PR into `main`. Tina reviews and merges.
- Comments are for documentation only. No notes about fixes or AI tools.
- No "Co-Authored-By" or "Generated with" lines in commits or PRs.
