# Health & Integrity

Maintain a clean Translation Memory with automated diagnostics.

## Diagnosed Issues

### Integrity Sanity Warnings
Detects heuristic mismatches such as:
- Mismatched trailing punctuation.
- Inconsistent casing (e.g., source starts with uppercase, target doesn't).
- Unexpected whitespace variations.

### Untranslated Strings
Identifies records where the source and target are identical, which often indicates a copy-paste error or a placeholder that was missed.

### Near Duplicates
Finds entries that are semantically identical or nearly identical, helping you consolidate the memory and avoid ambiguity.
