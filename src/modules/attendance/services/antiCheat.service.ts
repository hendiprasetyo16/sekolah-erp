// src/modules/attendance/services/antiCheat.service.ts
import {
  calculateDistance,
  MAX_GPS_ACCURACY_METERS_V23,
  MIN_GPS_ACCURACY_METERS_V23,
} from './gps.utils';
import { detectDevicePlatform } from '@/utils/devicePlatform';

// ============================================================================
// PARAMETER KEAMANAN (SELARAS SKEMA SQL v23.2.0)
// ============================================================================
export const SECURITY_CONFIG = {
  BLOCK_EMULATOR_SIGNATURES: true, // Tolak BlueStacks, Nox, LDPlayer, AVD, dll.
  BLOCK_VIRTUAL_CAMERA: true, // Tolak OBS Virtual Camera, ManyCam, DroidCam (kecuali SUPER_ADMIN)
  MAX_GPS_ACCURACY_METERS: MAX_GPS_ACCURACY_METERS_V23, // 85m selaras RPC server v23.2.0
  MIN_GPS_ACCURACY_METERS: MIN_GPS_ACCURACY_METERS_V23, // <= 1.0m = indikasi kuat Fake GPS
  GPS_SAMPLE_COUNT: 3, // Jumlah pengambilan sampel GPS beruntun
  GPS_SAMPLE_TIMEOUT_MS: 12000, // Batas waktu tunggu pengambilan sampel GPS (ms)
  MAX_HUMAN_SPEED_MPS: 35, // Kecepatan perpindahan maks antar sampel (~126 km/jam)
  COARSE_GPS_ACCURACY_THRESHOLD_METERS: 100, // Abaikan lompatan jarak saat sinyal masih kasar (Wi-Fi/Cell)
} as const;

export interface EnvironmentAuditResult {
  allowed: boolean;
  blockReason?: string;
  isSuspectedMock: boolean;
  flags: string[];
  telemetry: Record<string, unknown>;
}

export interface CameraValidationResult {
  valid: boolean;
  reason?: string;
  cameraLabel: string;
  cameraMetadata?: {
    facingMode: string;
    width: number;
    height: number;
    frameRate: number;
  };
}

export interface VerifiedGpsResult {
  latitude: number;
  longitude: number;
  accuracy: number;
  isSuspectedMock: boolean;
  flags: string[];
}

function detectWebglRendererSafe(): string {
  if (typeof document === 'undefined') return 'ssr';
  let canvas: HTMLCanvasElement | null = document.createElement('canvas');
  try {
    const gl =
      canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (gl && 'getExtension' in gl) {
      const webgl = gl as WebGLRenderingContext;
      const debugInfo = webgl.getExtension('WEBGL_debug_renderer_info');
      const renderer = debugInfo
        ? String(webgl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '')
        : 'unknown';

      webgl.getExtension('WEBGL_lose_context')?.loseContext();
      return renderer || 'unknown';
    }
    return 'unsupported';
  } catch {
    return 'blocked';
  } finally {
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
      canvas = null;
    }
  }
}

/**
 * 1. Memeriksa apakah perangkat adalah Emulator Android, Browser Otomasi, atau Komputer
 */
export function inspectDeviceEnvironment(
  isSuperAdmin: boolean = false,
  allowDesktopForTeacher: boolean = false,
  allowDesktopGlobal: boolean = false
): EnvironmentAuditResult {
  const flags: string[] = [];
  const platformInfo = detectDevicePlatform();
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const platform =
    typeof navigator !== 'undefined' ? navigator.platform || '' : '';
  const maxTouchPoints =
    typeof navigator !== 'undefined' ? (navigator.maxTouchPoints ?? 0) : 0;
  const isWebdriver =
    typeof navigator !== 'undefined' &&
    Boolean((navigator as Navigator & { webdriver?: boolean }).webdriver);

  const webglRenderer = detectWebglRendererSafe();
  const lowerRenderer = webglRenderer.toLowerCase();
  const lowerUa = ua.toLowerCase();
  const lowerPlatform = platform.toLowerCase();

  if (isWebdriver) {
    flags.push('AUTOMATED_WEBDRIVER');
  }

  const emulatorKeywords = [
    'bluestacks',
    'nox',
    'ldplayer',
    'memu',
    'genymotion',
    'droid4x',
    'andy',
    'sdk_gphone',
    'emulator',
    'android sdk built for x86',
  ];
  const virtualGpuKeywords = [
    'swiftshader',
    'llvmpipe',
    'virtualbox',
    'vmware',
    'parallels',
    'virgl',
    'google swiftshader',
  ];

  const hasEmulatorUa = emulatorKeywords.some((kw) => lowerUa.includes(kw));
  const hasVirtualGpu = virtualGpuKeywords.some((kw) =>
    lowerRenderer.includes(kw)
  );

  const claimsMobile = /android|iphone|ipad|ipod/i.test(lowerUa);
  const isPcArchitecture = /win32|win64|macintel|linux x86_64|linux i686/i.test(
    lowerPlatform
  );
  const hasUaPlatformMismatch =
    claimsMobile && (isPcArchitecture || maxTouchPoints === 0);

  if (hasEmulatorUa || hasVirtualGpu || hasUaPlatformMismatch) {
    flags.push('EMULATOR_OR_SPOOFED_DEVICE');
  }

  const isCapacitorNative =
    typeof window !== 'undefined' &&
    Boolean(
      (
        window as unknown as {
          Capacitor?: { isNativePlatform?: () => boolean };
        }
      ).Capacitor?.isNativePlatform?.()
    );

  const isAndroidApk = isCapacitorNative || platformInfo.isAndroidApk;

  const clientChannel = isAndroidApk
    ? 'APK_NATIVE'
    : platformInfo.isDesktop
      ? 'DESKTOP_WEB'
      : 'MOBILE_WEB';

  const screenStr =
    typeof window !== 'undefined' && window.screen?.width && window.screen?.height
      ? `${window.screen.width}x${window.screen.height}`
      : 'unknown';

  const telemetry: Record<string, unknown> = {
    deviceType: platformInfo.isDesktop ? 'DESKTOP' : 'MOBILE',
    clientChannel,
    deviceLabel: platformInfo.deviceLabel,
    isAndroidApk,
    ua: ua.slice(0, 180),
    platform,
    maxTouchPoints,
    webglRenderer: webglRenderer.slice(0, 100),
    screen: screenStr,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };

  const suspected = flags.length > 0;

  if (isSuperAdmin) {
    return {
      allowed: true,
      isSuspectedMock: suspected,
      flags,
      telemetry,
    };
  }

  if (isWebdriver) {
    return {
      allowed: false,
      blockReason: 'Akses ditolak: Terdeteksi browser otomasi / bot.',
      isSuspectedMock: true,
      flags,
      telemetry,
    };
  }

  if (
    SECURITY_CONFIG.BLOCK_EMULATOR_SIGNATURES &&
    flags.includes('EMULATOR_OR_SPOOFED_DEVICE')
  ) {
    return {
      allowed: false,
      blockReason:
        'Akses ditolak: Terdeteksi penggunaan Emulator atau manipulasi browser. Gunakan HP asli Anda.',
      isSuspectedMock: true,
      flags,
      telemetry,
    };
  }

  const canUseDesktop = allowDesktopForTeacher || allowDesktopGlobal;
  if (platformInfo.isDesktop && !canUseDesktop) {
    return {
      allowed: false,
      blockReason:
        'Presensi via komputer terkunci untuk akun Anda. Silakan gunakan HP / Aplikasi Android, atau hubungi Admin sekolah.',
      isSuspectedMock: suspected,
      flags,
      telemetry,
    };
  }

  return {
    allowed: true,
    isSuspectedMock: suspected,
    flags,
    telemetry,
  };
}

/**
 * 2. Memeriksa apakah kamera berasal dari perangkat fisik asli dan aktif
 * (bukan OBS / ManyCam / Virtual Cam / track mati).
 */
export function validateCameraStream(
  stream: MediaStream,
  isSuperAdmin: boolean = false
): CameraValidationResult {
  const track = stream.getVideoTracks()[0];
  if (!track) {
    return {
      valid: false,
      reason: 'Perangkat kamera tidak terdeteksi.',
      cameraLabel: 'none',
    };
  }

  const label = (track.label || '').trim();
  const settings =
    typeof track.getSettings === 'function' ? track.getSettings() : {};
  const cameraMetadata = {
    facingMode: settings.facingMode ?? 'unknown',
    width: settings.width ?? 0,
    height: settings.height ?? 0,
    frameRate: settings.frameRate ?? 0,
  };

  if (track.readyState !== 'live' || track.muted) {
    return {
      valid: false,
      reason:
        'Aliran video kamera terhenti atau diblokir aplikasi lain. Tutup aplikasi kamera lain lalu coba lagi.',
      cameraLabel: label || 'inactive-track',
      cameraMetadata,
    };
  }

  if (isSuperAdmin) {
    return {
      valid: true,
      cameraLabel: label || 'Kamera Pengujian Super Admin',
      cameraMetadata,
    };
  }

  const lowerLabel = label.toLowerCase();

  const virtualCamKeywords = [
    'obs',
    'virtual',
    'manycam',
    'snap camera',
    'youcam',
    'splitcam',
    'xsplit',
    'droidcam',
    'iriun',
    'epoccam',
    'ndi',
    'cyberlink',
    'vcam',
    'chromacam',
    'mmhmm',
    'fake',
  ];

  const isVirtual = virtualCamKeywords.some((kw) => lowerLabel.includes(kw));

  if (SECURITY_CONFIG.BLOCK_VIRTUAL_CAMERA && isVirtual) {
    return {
      valid: false,
      reason: `Kamera virtual (${label}) tidak diizinkan. Gunakan kamera asli perangkat Anda.`,
      cameraLabel: label,
      cameraMetadata,
    };
  }

  return {
    valid: true,
    cameraLabel: label || 'Kamera Perangkat',
    cameraMetadata,
  };
}

/**
 * 3. Mengambil beberapa sampel GPS beruntun untuk mendeteksi Fake GPS
 */
export function acquireVerifiedGpsPosition(
  isDevelopment: boolean = false
): Promise<VerifiedGpsResult> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Perangkat/browser tidak mendukung GPS.'));
      return;
    }

    const samples: Array<{
      lat: number;
      lng: number;
      accuracy: number;
      altitude: number | null;
      speed: number | null;
      timestamp: number;
    }> = [];

    let watchId: number | null = null;
    let settled = false;

    const cleanup = () => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
    };

    const evaluateAndResolve = () => {
      const latest = samples[samples.length - 1];
      const flags: string[] = [];

      if (
        !isDevelopment &&
        latest.accuracy > SECURITY_CONFIG.MAX_GPS_ACCURACY_METERS
      ) {
        reject(
          new Error(
            `Akurasi lokasi lemah (±${Math.round(latest.accuracy)}m). Pastikan Wi-Fi / GPS aktif.`
          )
        );
        return;
      }

      if (
        !isDevelopment &&
        Number.isFinite(latest.accuracy) &&
        latest.accuracy > 0 &&
        latest.accuracy <= SECURITY_CONFIG.MIN_GPS_ACCURACY_METERS
      ) {
        reject(
          new Error(
            'Terdeteksi sinyal GPS palsu (akurasi tidak wajar). Matikan aplikasi Fake GPS Anda.'
          )
        );
        return;
      }

      if (
        !isDevelopment &&
        typeof latest.speed === 'number' &&
        latest.speed < 0
      ) {
        reject(
          new Error(
            'Terdeteksi anomali sensor kecepatan GPS. Matikan aplikasi Fake GPS Anda.'
          )
        );
        return;
      }

      const latDecimals = latest.lat.toString().split('.')[1]?.length ?? 0;
      const lngDecimals = latest.lng.toString().split('.')[1]?.length ?? 0;
      if (!isDevelopment && latDecimals < 4 && lngDecimals < 4) {
        reject(
          new Error(
            'Koordinat GPS terdeteksi tidak alami. Gunakan GPS perangkat asli.'
          )
        );
        return;
      }

      for (let i = 1; i < samples.length; i++) {
        const prev = samples[i - 1];
        const curr = samples[i];

        if (
          prev.accuracy > SECURITY_CONFIG.COARSE_GPS_ACCURACY_THRESHOLD_METERS ||
          curr.accuracy > SECURITY_CONFIG.COARSE_GPS_ACCURACY_THRESHOLD_METERS
        ) {
          continue;
        }

        const dist = calculateDistance(prev.lat, prev.lng, curr.lat, curr.lng);
        const dtSec = Math.max(0.5, (curr.timestamp - prev.timestamp) / 1000);
        const speedMps = dist / dtSec;

        if (!isDevelopment && speedMps > SECURITY_CONFIG.MAX_HUMAN_SPEED_MPS) {
          reject(
            new Error(
              'Terdeteksi loncatan lokasi GPS tidak wajar. Harap nonaktifkan pemalsu lokasi.'
            )
          );
          return;
        }
      }

      if (samples.length >= 2) {
        const allIdenticalCoords = samples.every(
          (s) => s.lat === samples[0].lat && s.lng === samples[0].lng
        );
        const allIntegerAccuracy = samples.every((s) =>
          Number.isInteger(s.accuracy)
        );
        const noAltitude = samples.every(
          (s) => s.altitude === null || s.altitude === 0
        );

        if (allIdenticalCoords && allIntegerAccuracy && noAltitude) {
          flags.push('STATIC_GPS_ZERO_DRIFT');
        }
      }

      resolve({
        latitude: latest.lat,
        longitude: latest.lng,
        accuracy: latest.accuracy,
        isSuspectedMock: flags.length > 0,
        flags,
      });
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      if (samples.length > 0) {
        evaluateAndResolve();
      } else {
        reject(
          new Error(
            'Waktu pencarian sinyal GPS habis. Pastikan izin lokasi pada perangkat aktif.'
          )
        );
      }
    }, SECURITY_CONFIG.GPS_SAMPLE_TIMEOUT_MS);

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (settled) return;
        samples.push({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          altitude: pos.coords.altitude,
          speed: pos.coords.speed,
          timestamp: pos.timestamp || Date.now(),
        });

        if (samples.length >= SECURITY_CONFIG.GPS_SAMPLE_COUNT) {
          settled = true;
          window.clearTimeout(timer);
          cleanup();
          evaluateAndResolve();
        }
      },
      (err) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        if (err.code === 1) {
          reject(
            new Error(
              'Izin lokasi ditolak. Aktifkan izin lokasi pada browser Anda.'
            )
          );
        } else {
          reject(
            new Error(
              'Gagal mendeteksi titik lokasi. Pastikan GPS/Wi-Fi perangkat aktif.'
            )
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: SECURITY_CONFIG.GPS_SAMPLE_TIMEOUT_MS,
        maximumAge: 0,
      }
    );
  });
}