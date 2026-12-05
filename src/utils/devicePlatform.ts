// src/utils/devicePlatform.ts

export interface DevicePlatformInfo {
  isAndroidApk: boolean;  // True jika dibuka dari aplikasi APK Android (Capacitor / TWA / WebView)
  isMobilePhone: boolean; // True jika dibuka dari HP (baik APK maupun browser HP)
  isDesktop: boolean;     // True jika dibuka dari Komputer / Laptop (Windows, Mac, Linux)
  deviceLabel: 'APK_ANDROID' | 'MOBILE_WEB' | 'DESKTOP';
}

interface NavigatorWithUAData extends Navigator {
  userAgentData?: {
    mobile?: boolean;
    platform?: string;
  };
}

export function detectDevicePlatform(): DevicePlatformInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      isAndroidApk: false,
      isMobilePhone: false,
      isDesktop: true,
      deviceLabel: 'DESKTOP',
    };
  }

  const nav = navigator as NavigatorWithUAData;
  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const maxTouchPoints = navigator.maxTouchPoints ?? 0;

  // 1. Deteksi apakah dibungkus Capacitor APK
  const winCapacitor = (
    window as unknown as {
      Capacitor?: { isNativePlatform?: () => boolean };
    }
  ).Capacitor;
  const isCapacitorNative = Boolean(winCapacitor?.isNativePlatform?.());

  // 2. Deteksi apakah dibungkus TWA (Trusted Web Activity) / Android WebView
  const isTwaReferrer =
    typeof document !== 'undefined' &&
    typeof document.referrer === 'string' &&
    document.referrer.startsWith('android-app://');
  const isAndroidWebView = /\bwv\b/.test(ua) && /Android/i.test(ua);

  const isAndroidApk = isCapacitorNative || isTwaReferrer || isAndroidWebView;

  // 3. Deteksi HP secara umum (termasuk jika mode "Situs desktop" di browser HP aktif)
  const hasMobileUa = /Android|iPhone|iPod|Mobile/i.test(ua);
  const hasUaDataMobile = nav.userAgentData?.mobile === true;
  const isDesktopOs =
    /Win32|Win64|MacIntel|Linux x86_64|Linux i686/i.test(platform);

  const screenW =
    typeof window.screen?.width === 'number' && window.screen.width > 0
      ? window.screen.width
      : window.innerWidth;
  const screenH =
    typeof window.screen?.height === 'number' && window.screen.height > 0
      ? window.screen.height
      : window.innerHeight;

  const shortestPhysicalSide = Math.min(screenW, screenH);
  const isTouchSmartphoneScreen =
    maxTouchPoints > 0 && shortestPhysicalSide > 0 && shortestPhysicalSide <= 600;

  const isMobilePhone =
    isAndroidApk ||
    hasUaDataMobile ||
    (hasMobileUa && maxTouchPoints > 0 && !isDesktopOs) ||
    isTouchSmartphoneScreen;

  const isDesktop = !isMobilePhone;

  return {
    isAndroidApk,
    isMobilePhone,
    isDesktop,
    deviceLabel: isAndroidApk
      ? 'APK_ANDROID'
      : isMobilePhone
        ? 'MOBILE_WEB'
        : 'DESKTOP',
  };
}

/**
 * Menentukan rute tujuan utama berdasarkan role dan jenis perangkat:
 * - SUPER_ADMIN, ADMIN, SISWA, ORANG_TUA, WALI_MURID -> selalu '/dashboard'
 * - Guru / PTK (GURU, WALI_KELAS, KEPALA_SEKOLAH, OPERATOR, STAFF_*, dll.):
 *   * Login via HP -> '/attendance/teacher'
 *   * Login via Komputer/Laptop -> '/dashboard'
 */
export function resolvePostLoginRedirectPath(role?: string | null): string {
  const normalizedRole = String(role ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');

  if (
    !normalizedRole ||
    normalizedRole === 'SUPER_ADMIN' ||
    normalizedRole === 'ADMIN' ||
    normalizedRole === 'SISWA' ||
    normalizedRole === 'ORANG_TUA' ||
    normalizedRole === 'WALI_MURID'
  ) {
    return '/dashboard';
  }

  const { isMobilePhone } = detectDevicePlatform();
  return isMobilePhone ? '/attendance/teacher' : '/dashboard';
}