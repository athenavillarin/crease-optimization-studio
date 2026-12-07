# Crease: Interactive Bisection Optimization Studio

Crease is a client-side web app that finds and visualizes the local minimum or maximum of a
one-variable function using the derivative-based Bisection Method. Each iteration draws a crease at
the midpoint c, checks the sign of f'(c), and folds away the half of the bracket that cannot contain
the optimum. It stops once the interval width satisfies |b − a| ≤ ε.

## Stack

- Vite, React 18, TypeScript (strict)
- Tailwind CSS v4 (theme tokens in `src/styles/tokens.css`)
- math.js (AST parsing and symbolic derivatives), KaTeX (typesetting)
- d3-scale (graph coordinates), Zustand (state), Framer Motion, lucide-react
- Vitest (tests), Prettier (formatting)

## Getting started

```bash
npm install
npm run dev
```

| Script               | Purpose                           |
| -------------------- | --------------------------------- |
| `npm run dev`        | Start the dev server              |
| `npm run build`      | Typecheck and build to `dist/`    |
| `npm run preview`    | Serve the production build        |
| `npm test`           | Run the test suite once           |
| `npm run test:watch` | Run tests in watch mode           |
| `npm run typecheck`  | Typecheck without emitting        |
| `npm run format`     | Format the codebase with Prettier |

## Project structure

```
src/
├── engine/        Pure TypeScript math core (no React)
│   ├── types.ts       Shared type contract used across the app
│   ├── parser.ts      Expression parsing and symbolic derivative
│   ├── bisection.ts   Solver and theoretical bound
│   ├── presets.ts     Field Guide lessons
│   └── bisection.test.ts
├── store/         Zustand store (view, inputs, result, playback, layers, practice)
├── utils/         Viewport math and number/text formatters
├── styles/        Design tokens
└── components/
    ├── layout/    SidebarNav, SolverToolbar, MathAnnotationBar
    ├── graph/     GraphPaperCanvas, PaperHingeFlap, GraphControls, TimelineDock
    ├── panels/    MarginNotes, IterationLedger, ResultsSummary, LabSheetModal
    └── views/     SolverView, PracticeView, FieldGuideView, ReferenceView
```

## Conventions

- `src/engine` must not import React, so the solver stays unit-testable on its own.
- User expressions are parsed with the math.js AST only. Never use `eval()` or `Function`.
- Import from `src` through the `@/` alias, e.g. `import { solve } from '@/engine/bisection'`.
