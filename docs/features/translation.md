# AI Translation

The core engine of Linguistic Forge utilizes a "Memory-First" approach to translation.

## How it Works
1. **Text Extraction**: The system parses the uploaded JSON and extracts all string values.
2. **TM Lookup**: For each string, the system searches the Translation Memory for a matching source string and language pair.
3. **Similarity Search**: If an exact match isn't found, the system uses Vector Embeddings to find semantically similar entries.
4. **AI Generation**: If no suitable memory entry exists, the Gemini AI model generates a translation based on the provided context and active linguistic rules.

## Translation Memory Hits
High efficiency is achieved when the "Efficiency Hits" percentage is high, indicating that the system is reusing existing translations rather than consuming AI tokens.
