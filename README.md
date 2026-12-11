# Linguistic Forge

Linguistic Forge is a specialized AI-driven localization ecosystem designed for high-precision translation of structured data, with a focus on Swiss-localized languages.

## Quick Start

### 1. Configure Environment
Create a `.env` file in the root directory:
```env
GEMINI_API_KEY=your_google_ai_studio_api_key
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Launch Development Server
```bash
npm run dev
```
The application will be available at `http://localhost:3000`.

### 4. Build for Production
```bash
npm run build
npm run start
```

## Core Features
- **AI Translation**: Leveraging Gemini Pro for context-aware translations.
- **Translation Memory (TM)**: persistent storage of verified translations via SQLite.
- **Semantic Search**: Vector embeddings for finding "fuzzy" matches in memory.
- **Health Checks**: Automated diagnostics for trailing punctuation, casing, and untranslated strings.

## Documentation
Comprehensive end-user and architectural documentation is available within the application's "Docs" tab.
