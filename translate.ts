#!/usr/bin/env tsx
/**
 * Linguistic Forge CLI Utility
 * Usage: npx tsx translate.ts --lang <target_lang> --file <json_file_path> --agent <agent_name>
 */

import fs from 'fs';
import path from 'path';

async function run() {
  const args = process.argv.slice(2);
  const langArgIdx = args.indexOf('--lang');
  const fileArgIdx = args.indexOf('--file');
  const agentArgIdx = args.indexOf('--agent');

  if (langArgIdx === -1 || fileArgIdx === -1) {
    console.error('Usage: npx tsx translate.ts --lang <target_lang> --file <json_file_path> [--agent <agent_name>]');
    process.exit(1);
  }

  const targetLang = args[langArgIdx + 1];
  const filePath = args[fileArgIdx + 1];
  const agentName = agentArgIdx !== -1 ? args[agentArgIdx + 1] : 'CLI Agent';

  if (!fs.existsSync(filePath)) {
    console.error(`File not found: ${filePath}`);
    process.exit(1);
  }

  try {
    const content = fs.readFileSync(filePath, 'utf8');
    const jsonContent = JSON.parse(content);

    console.log(`[LF] Requesting translation for ${filePath} to ${targetLang}...`);

    // Using localhost since it's meant to run in the same container or accessible env
    const response = await fetch('http://localhost:3000/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonContent,
        targetLang,
        agentName
      })
    });

    const data = await response.json();

    if (data.error) {
      throw new Error(data.error);
    }

    const outputFileName = `${path.basename(filePath, '.json')}.${targetLang}.json`;
    const outputPath = path.join(path.dirname(filePath), outputFileName);

    fs.writeFileSync(outputPath, JSON.stringify(data.translated, null, 2));

    console.log(`[LF] SUCCESS`);
    console.log(`[LF] TM Hits: ${data.stats.tmHits}`);
    console.log(`[LF] AI Translations: ${data.stats.aiTranslations}`);
    console.log(`[LF] Output saved to: ${outputPath}`);

  } catch (err: any) {
    console.error(`[LF] ERROR: ${err.message}`);
    process.exit(1);
  }
}

run();
