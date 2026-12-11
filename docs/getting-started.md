# Getting Started

## Installation

Linguistic Forge is built with Node.js and requires a modern version of the runtime.

1. **Install Dependencies**:
   ```bash
   npm install
   ```
2. **Environment Configuration**:
   Create a `.env` file with your Gemini API key:
   ```env
   GEMINI_API_KEY=your_key_here
   ```

## Starting the Application

### Development Mode
To start the application with hot-reloading and development middleware:
```bash
npm run dev
```
The app will be accessible at `http://localhost:3000`.

### Production Build
To create a flattened, optimized production bundle:
1. Build the assets and server:
   ```bash
   npm run build
   ```
2. Start the production server:
   ```bash
   npm run start
   ```

## Database
The application uses **SQLite** (`lf_translate.db`) for persistent storage of Translation Memory and Rules. The database is automatically initialized on the first run.
