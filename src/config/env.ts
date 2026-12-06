// src/config/env.ts
// Type-safe environment configuration
// All env vars are accessed through this module — NEVER use import.meta.env directly elsewhere

interface EnvConfig {
  appName: string;
  appVersion: string;
  enableDebug: boolean;
  isDev: boolean;
  isProd: boolean;
  supabaseUrl: string;
  supabaseAnonKey: string;
}

function getEnvVar(key: string, defaultValue?: string, required = false): string {
  const rawValue = import.meta.env[key] as string | undefined;
  const trimmedValue = typeof rawValue === 'string' ? rawValue.trim() : undefined;

  if (!trimmedValue) {
    if (required || defaultValue === undefined) {
      console.error(`[ENV] Missing required environment variable: ${key}`);
    }
    return defaultValue ?? '';
  }

  return trimmedValue;
}

function getBoolEnv(key: string, defaultValue = false): boolean {
  const value = getEnvVar(key, String(defaultValue)).toLowerCase();
  return value === 'true' || value === '1';
}

function getValidatedSupabaseUrl(): string {
  const url = getEnvVar('VITE_SUPABASE_URL', '', true).replace(/\/+$/, '');
  if (!url) return '';

  const isLocalHttp = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(url);
  const isHttps = /^https:\/\/[a-z0-9.-]+$/i.test(url);

  if (!isHttps && !isLocalHttp) {
    console.error('[ENV] VITE_SUPABASE_URL must use https:// (or http://localhost for local dev)');
  }

  return url;
}

const isDev = import.meta.env.DEV;
const isProd = import.meta.env.PROD;

export const env: EnvConfig = {
  appName: getEnvVar('VITE_APP_NAME', 'SekolahERP'),
  appVersion: getEnvVar('VITE_APP_VERSION', '1.0.0'),
  enableDebug: !isProd && getBoolEnv('VITE_ENABLE_DEBUG', false),
  isDev,
  isProd,
  supabaseUrl: getValidatedSupabaseUrl(),
  supabaseAnonKey: getEnvVar('VITE_SUPABASE_ANON_KEY', '', true),
};

// Freeze to prevent accidental mutation
Object.freeze(env);