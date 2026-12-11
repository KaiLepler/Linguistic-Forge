# System Architecture

Linguistic Forge follows a modern full-stack architecture designed for performance, persistence, and AI-driven workflows.

## High-Level Diagram

```mermaid
graph TD
    User((User))
    Web[React Frontend]
    Server[Express Backend]
    DB[(SQLite: lf_translate.db)]
    Gemini[Gemini AI API]
    Embed[Embedding API]

    User <--> Web
    Web <--> Server
    Server <--> DB
    Server <--> Gemini
    Server <--> Embed
```

## Backend Components

### Express Server (`server.ts`)
The server acts as the central orchestrator. It handles:
- **API Routing**: REST endpoints for Translation Memory, Rules, Health Diagnostics, and Translation requests.
- **Vite Integration**: Serves the React frontend in both development (via middleware) and production (static).
- **AI Orchestration**: Manages batching and prompt construction for the Gemini API.

### SQLite Database (`lf_translate.db`)
Persistent storage is handled by `better-sqlite3`. The schema includes:
- `tm_entries`: Source/target pairs, language locales, and status.
- `rules`: Linguistic guidelines.
- `logs`: Audit trail of translation activity.
- `vectors`: (Managed via `tm_entries.embedding` JSON blob) Used for semantic similarity search.

#### Schema Overview
- **Table: `tm_entries`**
  - `id`: INTEGER PRIMARY KEY
  - `source`: TEXT (Original string)
  - `target`: TEXT (Translated string)
  - `source_lang`: TEXT (e.g., 'en-US')
  - `target_lang`: TEXT (e.g., 'de-CH')
  - `context`: TEXT (Optional JSON path)
  - `embedding`: TEXT (JSON array of floats)
  - `status`: 'pending' | 'review' | 'approved' | 'official'

## Frontend Components

### React Application
The UI is built with React 19, Tailwind CSS, and Framer Motion.
- **State Management**: React Hooks (`useState`, `useEffect`, `useMemo`).
- **Data Visualization**: Recharts for performance and hit-rate analytics.
- **Markdown Rendering**: `react-markdown` for the documentation system.

## Translation Workflow

1. **Upload**: User provides a JSON file.
2. **Analysis**: Server flattens the JSON and identifies translation units.
3. **TM Lookup**: 
   - **Exact Match**: Direct SQL query on `source`.
   - **Fuzzy Match**: Similarity check using Vector Embeddings.
4. **AI Fallback**: Gemini AI translates remaining units using context and active rules.
5. **Assembly**: Server reconstructs the original JSON structure with translations.
6. **Persistence**: New translations are stored as `pending` in the TM.
