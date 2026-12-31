// Checks Postgres and the model, then runs the API and web app together in watch mode.
// With --env-provider it uses LLM_PROVIDER from .env; without it, always Ollama.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import concurrently from 'concurrently';

const EXAMPLE_MODELS = ['qwen3:8b', 'qwen3:4b', 'llama3.2:3b'];

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
if (!existsSync('.env')) copyFileSync('.env.example', '.env');
process.loadEnvFile('.env');

const ollamaUrl = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
const model = process.env.OLLAMA_MODEL || EXAMPLE_MODELS[0];
const apiPort = process.env.API_PORT || '4000';
const webPort = process.env.WEB_PORT || '3000';

function fail(message) {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

function succeeds(command, args) {
  try {
    execFileSync(command, args, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function startDatabase() {
  if (!succeeds('docker', ['info'])) {
    console.log('Docker is not running, starting Docker Desktop...');
    if (!succeeds('docker', ['desktop', 'start'])) {
      fail('Docker is not available. Install or start Docker Desktop, then run this again.');
    }
  }
  // Does nothing if the database is already up and healthy.
  if (!succeeds('docker', ['compose', 'up', '-d', '--wait'])) {
    fail('Could not start PostgreSQL. Run "docker compose up" to see the error.');
  }
  console.log('✔ PostgreSQL is up');
}

async function checkOllama() {
  let installed;
  try {
    const res = await fetch(`${ollamaUrl}/api/tags`, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    installed = (await res.json()).models.map((m) => m.name);
  } catch {
    fail(
      `Ollama is not reachable at ${ollamaUrl}.\n` +
        '  Install it:  brew install ollama   (or https://ollama.com/download)\n' +
        '  Start it:    brew services start ollama',
    );
  }
  console.log('✔ Ollama is running');

  // Ollama lists untagged models as "name:latest".
  const wanted = model.includes(':') ? model : `${model}:latest`;
  if (installed.includes(wanted)) {
    console.log(`✔ Model ${model} is installed`);
    return;
  }

  const examples = EXAMPLE_MODELS.map((m) => `    ollama pull ${m}`).join('\n');
  const have = installed.length
    ? `  Installed models: ${installed.join(', ')}\n  Set OLLAMA_MODEL in .env to one of them, or install a model:\n`
    : '  No models are installed. Install one, for example:\n';
  fail(`Model "${model}" was not found.\n${have}${examples}`);
}

startDatabase();
const provider = process.argv.includes('--env-provider')
  ? process.env.LLM_PROVIDER || 'ollama'
  : 'ollama';
if (provider === 'ollama') await checkOllama();
else console.log(`✔ Using model provider: ${provider}`);

// Both apps import the contracts, so build them once before starting the watchers.
execFileSync('pnpm', ['--filter', '@ocr/contracts', 'run', 'build'], { stdio: 'inherit' });
// Creates any missing tables and sample cases.
execFileSync('pnpm', ['--filter', '@ocr/api', 'run', 'db:seed'], { stdio: 'inherit' });

console.log(`\nAPI: http://localhost:${apiPort}/health   Web: http://localhost:${webPort}\n`);

const shared = { ...process.env, LLM_PROVIDER: provider };
const { result } = concurrently(
  [
    { name: 'contracts', command: 'pnpm --filter @ocr/contracts run dev', env: shared },
    { name: 'api', command: 'pnpm --filter @ocr/api run dev', env: shared },
    { name: 'web', command: 'pnpm --filter @ocr/web run dev', env: { ...shared, PORT: webPort } },
  ],
  { prefixColors: ['yellow', 'cyan', 'magenta'], killOthersOn: ['failure', 'success'] },
);
result.catch(() => process.exit(1));
