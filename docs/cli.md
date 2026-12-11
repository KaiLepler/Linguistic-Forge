# CLI Reference

Linguistic Forge uses standard `npm` scripts to manage the application lifecycle.

## Primary Commands

### `npm run dev`
Starts the Express server using `tsx`. In development mode, Vite is mounted as middleware, providing fast development feedback.

### `npm run build`
Processes the frontend assets through Vite and bundles the backend `server.ts` into `dist/server.cjs` using `esbuild`. This ensures a standalone, deployable unit.

### `npm run start`
Launches the compiled production server.

## Maintenance Commands

### `npm run test`
Executes the test suite using Vitest.

### `npm run lint`
Performs static type checking via TypeScript (`tsc --noEmit`).

### `npm run clean`
Removes build artifacts and temporary files.
