import { exec } from 'child_process';
import { promisify } from 'util';
import { ExecutorContext, workspaceRoot } from '@nx/devkit';
import { isAbsolute, join } from 'path';
import { existsSync } from 'fs';
import { config as dotenvConfig } from 'dotenv';

const execAsync = promisify(exec);

/**
 * Check if Docker daemon is running
 */
export async function isDockerRunning(): Promise<boolean> {
  try {
    await execAsync('docker info', { timeout: 10000 });
    return true;
  } catch {
    return false;
  }
}

/**
 * Get Docker version info
 */
export async function getDockerVersion(): Promise<string | null> {
  try {
    const { stdout } = await execAsync('docker --version');
    return stdout.trim();
  } catch {
    return null;
  }
}

/**
 * Read `supabase status` as JSON. The CLI prints JSON when stdout is not a TTY (CLI 3.x), so parsing
 * the human-readable table ("API URL: ...") fails; `-o json` gives the same shape on every version.
 * Keys are lower-cased (`API_URL` -> `api_url`) and empty values dropped. Null when not running.
 */
async function readSupabaseStatus(
  cwd: string
): Promise<Record<string, string> | null> {
  try {
    const { stdout } = await execAsync('npx supabase status -o json', {
      cwd,
      timeout: 10000,
    });

    const start = stdout.indexOf('{');
    if (start < 0) {
      return null;
    }

    const parsed: Record<string, unknown> = JSON.parse(
      stdout.slice(start, stdout.lastIndexOf('}') + 1)
    );
    const status: Record<string, string> = {};

    for (const [key, value] of Object.entries(parsed)) {
      if (value !== null && value !== undefined && value !== '') {
        status[key.toLowerCase()] = String(value);
      }
    }

    return status.api_url ? status : null;
  } catch {
    return null;
  }
}

/**
 * Check if Supabase containers are running for a specific directory
 */
export async function isSupabaseRunning(cwd: string): Promise<boolean> {
  return (await readSupabaseStatus(cwd)) !== null;
}

/**
 * Get Supabase container status
 */
export async function getSupabaseStatus(
  cwd: string
): Promise<Record<string, string> | null> {
  return readSupabaseStatus(cwd);
}

/**
 * Resolve the absolute path to supabase directory
 */
export function resolveSupabasePath(
  supabaseDirectory: string,
  _context?: ExecutorContext
): string {
  if (isAbsolute(supabaseDirectory)) {
    return supabaseDirectory;
  }
  return join(workspaceRoot, supabaseDirectory);
}

/**
 * Load environment variables from project and workspace .env files
 */
export function loadEnvFile(supabaseDir: string): Record<string, string> {
  const env: Record<string, string> = {};

  // Load workspace root .env
  const rootEnv = join(workspaceRoot, '.env');
  if (existsSync(rootEnv)) {
    const result = dotenvConfig({ path: rootEnv });
    Object.assign(env, result.parsed || {});
  }

  // Load workspace root .env.local (higher priority)
  const rootEnvLocal = join(workspaceRoot, '.env.local');
  if (existsSync(rootEnvLocal)) {
    const result = dotenvConfig({ path: rootEnvLocal });
    Object.assign(env, result.parsed || {});
  }

  // Load project-level .env (in parent of supabase folder)
  const projectEnv = join(supabaseDir, '..', '.env');
  if (existsSync(projectEnv)) {
    const result = dotenvConfig({ path: projectEnv });
    Object.assign(env, result.parsed || {});
  }

  // Load project-level .env.local (highest priority)
  const projectEnvLocal = join(supabaseDir, '..', '.env.local');
  if (existsSync(projectEnvLocal)) {
    const result = dotenvConfig({ path: projectEnvLocal });
    Object.assign(env, result.parsed || {});
  }

  return env;
}
