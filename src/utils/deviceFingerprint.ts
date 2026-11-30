// src/utils/deviceFingerprint.ts
const STORAGE_KEY = 'sekolah_erp_device_fp_v1';
const IDB_NAME = 'sekolah_erp_security_db';
const IDB_STORE = 'device_meta';

export interface ClientDeviceTelemetry {
    deviceFingerprint: string;
    deviceName: string;
    deviceType: 'DESKTOP' | 'MOBILE';
    os: string;
    browser: string;
    userAgent: string;
    isCapacitorNative: boolean;
}

export interface ClientMetaResponse {
    ipAddress: string | null;
    userAgent: string | null;
}

interface HighEntropyValues {
    model?: string;
    platform?: string;
    platformVersion?: string;
}

interface NavigatorWithClientHints extends Navigator {
    userAgentData?: {
        mobile?: boolean;
        platform?: string;
        getHighEntropyValues?: (hints: string[]) => Promise<HighEntropyValues>;
    };
}

function generateUuidV4(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
        const rand = Math.floor(Math.random() * 16);
        const value = char === 'x' ? rand : (rand & 0x3) | 0x8;
        return value.toString(16);
    });
}

async function hashSha256Hex(input: string): Promise<string> {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
        const encoded = new TextEncoder().encode(input);
        const digest = await crypto.subtle.digest('SHA-256', encoded);
        return Array.from(new Uint8Array(digest))
            .map((b) => b.toString(16).padStart(2, '0'))
            .join('');
    }
    let hash = 0;
    for (let i = 0; i < input.length; i += 1) {
        hash = (hash << 5) - hash + input.charCodeAt(i);
        hash |= 0;
    }
    return Math.abs(hash).toString(16);
}

function readFromIndexedDb(): Promise<string | null> {
    return new Promise((resolve) => {
        if (typeof indexedDB === 'undefined') {
            resolve(null);
            return;
        }
        try {
            const req = indexedDB.open(IDB_NAME, 1);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains(IDB_STORE)) {
                    db.createObjectStore(IDB_STORE);
                }
            };
            req.onsuccess = () => {
                const db = req.result;
                const tx = db.transaction(IDB_STORE, 'readonly');
                const store = tx.objectStore(IDB_STORE);
                const getReq = store.get(STORAGE_KEY);
                getReq.onsuccess = () => {
                    resolve(typeof getReq.result === 'string' ? getReq.result : null);
                };
                getReq.onerror = () => resolve(null);
            };
            req.onerror = () => resolve(null);
        } catch {
            resolve(null);
        }
    });
}

function writeToIndexedDb(value: string): Promise<void> {
    return new Promise((resolve) => {
        if (typeof indexedDB === 'undefined') {
            resolve();
            return;
        }
        try {
            const req = indexedDB.open(IDB_NAME, 1);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains(IDB_STORE)) {
                    db.createObjectStore(IDB_STORE);
                }
            };
            req.onsuccess = () => {
                const db = req.result;
                const tx = db.transaction(IDB_STORE, 'readwrite');
                tx.objectStore(IDB_STORE).put(value, STORAGE_KEY);
                tx.oncomplete = () => resolve();
                tx.onerror = () => resolve();
            };
            req.onerror = () => resolve();
        } catch {
            resolve();
        }
    });
}

export function detectCapacitorNative(): boolean {
    if (typeof window === 'undefined') return false;
    const win = window as unknown as {
        Capacitor?: { isNativePlatform?: () => boolean };
    };
    return Boolean(win.Capacitor?.isNativePlatform?.());
}

/**
 * Mengambil tipe/model perangkat & versi OS asli melalui User-Agent Client Hints
 * untuk mengatasi User-Agent Reduction ("Android 10; K") di Chrome/Edge Android.
 * Hanya bekerja pada konteks aman (HTTPS / localhost).
 */
async function resolveClientHintsMeta(): Promise<{
    model: string;
    platformVersion: string;
}> {
    if (typeof navigator === 'undefined') {
        return { model: '', platformVersion: '' };
    }

    const nav = navigator as NavigatorWithClientHints;
    if (!nav.userAgentData?.getHighEntropyValues) {
        return { model: '', platformVersion: '' };
    }

    try {
        const hints = await nav.userAgentData.getHighEntropyValues([
            'model',
            'platform',
            'platformVersion',
        ]);
        const model =
            typeof hints.model === 'string' &&
            hints.model.trim() !== '' &&
            hints.model.trim().toLowerCase() !== 'k'
                ? hints.model.trim()
                : '';

        const platformVersion =
            typeof hints.platformVersion === 'string' && hints.platformVersion.trim() !== ''
                ? hints.platformVersion.trim()
                : '';

        return { model, platformVersion };
    } catch {
        return { model: '', platformVersion: '' };
    }
}

export function parseUserAgentSummary(
    userAgent: string,
    overrideHints?: { model?: string; platformVersion?: string }
): {
    deviceType: 'DESKTOP' | 'MOBILE';
    os: string;
    browser: string;
    deviceName: string;
} {
    const ua = userAgent || '';
    const isAndroid = /Android/i.test(ua);
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    const isMobile = isAndroid || isIos || /Mobile|Tablet/i.test(ua);

    let os = 'OS Tidak Dikenal';
    if (isAndroid) {
        if (overrideHints?.platformVersion) {
            const majorVer = overrideHints.platformVersion.split('.')[0];
            os = majorVer ? `Android ${majorVer}` : 'Android';
        } else {
            const match = ua.match(/Android\s+([0-9.]+)/i);
            os = match ? `Android ${match[1]}` : 'Android';
        }
    } else if (/iPhone/i.test(ua)) {
        os = 'iOS (iPhone)';
    } else if (/iPad/i.test(ua)) {
        os = 'iPadOS';
    } else if (/Windows NT 10\.0/i.test(ua)) {
        os = 'Windows 10/11';
    } else if (/Mac OS X/i.test(ua)) {
        os = 'macOS';
    } else if (/Linux/i.test(ua)) {
        os = 'Linux';
    }

    let browser = 'Browser';
    if (/wv\)/i.test(ua) && isAndroid) {
        browser = 'APK Android (WebView)';
    } else if (/SamsungBrowser\//i.test(ua)) {
        browser = 'Samsung Internet';
    } else if (/EdgA?\//i.test(ua)) {
        browser = 'Microsoft Edge';
    } else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) {
        browser = 'Google Chrome';
    } else if (/Firefox\//i.test(ua)) {
        browser = 'Mozilla Firefox';
    } else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) {
        browser = 'Safari';
    }

    // Prioritaskan model asli dari Client Hints, fallback ke regex User-Agent
    let hardwareModel = '';
    if (overrideHints?.model) {
        hardwareModel = ` (${overrideHints.model})`;
    } else if (isAndroid) {
        const modelMatch = ua.match(/Android\s+[0-9.]+;\s*([^;)]+?)\s*(?:Build\/|\))/i);
        if (modelMatch && modelMatch[1]) {
            const cleaned = modelMatch[1].trim();
            if (cleaned && cleaned.toLowerCase() !== 'k') {
                hardwareModel = ` (${cleaned})`;
            }
        }
    }

    return {
        deviceType: isMobile ? 'MOBILE' : 'DESKTOP',
        os,
        browser,
        deviceName: `${os}${hardwareModel} · ${browser}`,
    };
}

export async function getPersistentDeviceFingerprint(): Promise<string> {
    if (typeof window === 'undefined') return 'server-env';

    let storedId: string | null = null;
    try {
        storedId = window.localStorage.getItem(STORAGE_KEY);
    } catch {
        storedId = null;
    }

    if (!storedId) {
        storedId = await readFromIndexedDb();
    }

    if (!storedId) {
        const rawEntropy = [
            generateUuidV4(),
            navigator.platform || '',
            String(screen.width || 0),
            String(screen.height || 0),
            String(navigator.hardwareConcurrency || 0),
        ].join('|');
        const digest = await hashSha256Hex(rawEntropy);
        storedId = `dev_${digest.slice(0, 32)}`;
    }

    try {
        window.localStorage.setItem(STORAGE_KEY, storedId);
    } catch {
        // Abaikan jika private mode memblokir localStorage
    }
    await writeToIndexedDb(storedId);

    return storedId;
}

export async function collectClientDeviceTelemetry(): Promise<ClientDeviceTelemetry> {
    const rawUserAgent =
        typeof navigator !== 'undefined' ? navigator.userAgent : 'Unknown';
    const [fingerprint, clientHints] = await Promise.all([
        getPersistentDeviceFingerprint(),
        resolveClientHintsMeta(),
    ]);
    const parsed = parseUserAgentSummary(rawUserAgent, clientHints);
    const isCapacitorNative = detectCapacitorNative();

    // Sisipkan model HP asli ke string userAgent jika browser menyamarkannya sebagai "Android 10; K"
    let enrichedUserAgent = rawUserAgent;
    if (clientHints.model && /Android\s+10;\s*K\b/i.test(rawUserAgent)) {
        const androidVer = clientHints.platformVersion
            ? clientHints.platformVersion.split('.')[0]
            : '10';
        enrichedUserAgent = rawUserAgent.replace(
            /Android\s+10;\s*K\b/i,
            `Android ${androidVer}; ${clientHints.model}`
        );
    }

    const deviceName = isCapacitorNative
        ? `${parsed.os}${clientHints.model ? ` (${clientHints.model})` : ''} · APK Sekolah ERP`
        : parsed.deviceName;

    return {
        deviceFingerprint: fingerprint,
        deviceName,
        deviceType: parsed.deviceType,
        os: parsed.os,
        browser: parsed.browser,
        userAgent: enrichedUserAgent,
        isCapacitorNative,
    };
}

export async function fetchClientMeta(timeoutMs = 2500): Promise<ClientMetaResponse> {
    const fallbackUa =
        typeof navigator !== 'undefined' ? navigator.userAgent : null;

    try {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), timeoutMs);

        const res = await fetch('/api/client-meta', {
            method: 'GET',
            cache: 'no-store',
            signal: controller.signal,
        });
        window.clearTimeout(timer);

        if (!res.ok) {
            return { ipAddress: null, userAgent: fallbackUa };
        }

        const json = (await res.json()) as {
            ipAddress?: unknown;
            userAgent?: unknown;
        };

        return {
            ipAddress:
                typeof json.ipAddress === 'string' && json.ipAddress.trim()
                    ? json.ipAddress.trim()
                    : null,
            userAgent:
                typeof json.userAgent === 'string' && json.userAgent.trim()
                    ? json.userAgent.trim()
                    : fallbackUa,
        };
    } catch {
        return { ipAddress: null, userAgent: fallbackUa };
    }
}