// src/modules/attendance/services/gps.utils.ts
/**
 * GPS, Timezone & Image Compression Utility (Selaras Skema SQL v23.2.0)
 */

import { compressSelfieToJpeg } from '../utils/apkMediaUtils';

export interface GpsPosition {
  latitude: number;
  longitude: number;
  accuracy: number;
  altitude?: number | null;
  speed?: number | null;
  isMock: boolean;
}

export interface DeadlineEvaluation {
  isAfter: boolean;
  diffMinutes: number;
  currentTotalMinutes: number;
  totalDeadlineMinutes: number;
}

export const MAX_GPS_ACCURACY_METERS_V23 = 85;
export const MIN_GPS_ACCURACY_METERS_V23 = 1.0;

export function getSchoolDateString(
  date: Date = new Date(),
  timeZone: string = 'Asia/Jakarta'
): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return formatter.format(date);
  } catch {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}

export function getLocalDateString(date: Date = new Date()): string {
  return getSchoolDateString(date, 'Asia/Jakarta');
}

export function getDeadlineEvaluation(
  deadline: string = '07:30',
  now: Date = new Date(),
  toleranceMinutes: number = 0,
  timeZone: string = 'Asia/Jakarta'
): DeadlineEvaluation {
  const [hourStr, minStr] = deadline.split(':');
  const parsedHour = Number(hourStr);
  const parsedMin = Number(minStr);
  const baseHour = Number.isFinite(parsedHour) ? parsedHour : 7;
  const baseMin = Number.isFinite(parsedMin) ? parsedMin : 30;

  const totalDeadlineMinutes =
    baseHour * 60 + baseMin + Math.max(0, toleranceMinutes);

  let curHour = now.getHours() % 24;
  let curMin = now.getMinutes();

  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);

    const rawHour = Number(parts.find((p) => p.type === 'hour')?.value);
    const rawMin = Number(parts.find((p) => p.type === 'minute')?.value);
    if (Number.isFinite(rawHour)) curHour = rawHour % 24;
    if (Number.isFinite(rawMin)) curMin = rawMin;
  } catch {
    // Fallback ke jam lokal bila zona waktu tidak valid
  }

  const currentTotalMinutes = curHour * 60 + curMin;
  const isAfter = currentTotalMinutes > totalDeadlineMinutes;
  const diffMinutes = isAfter ? currentTotalMinutes - totalDeadlineMinutes : 0;

  return {
    isAfter,
    diffMinutes,
    currentTotalMinutes,
    totalDeadlineMinutes,
  };
}

export function isAfterDeadline(
  deadline: string = '07:30',
  now: Date = new Date(),
  toleranceMinutes: number = 0,
  timeZone: string = 'Asia/Jakarta'
): boolean {
  return getDeadlineEvaluation(deadline, now, toleranceMinutes, timeZone).isAfter;
}

export async function compressSelfieFromVideo(
  videoElement: HTMLVideoElement,
  maxWidth: number = 720,
  initialQuality: number = 0.78,
  maxBytes: number = 450 * 1024
): Promise<Blob> {
  return compressSelfieToJpeg(videoElement, {
    maxWidth,
    initialQuality,
    maxBytes,
    mirrorHorizontal: true,
  });
}

export async function prepareAttachmentFile(file: File): Promise<{
  blob: Blob;
  extension: string;
  contentType: string;
}> {
  const MAX_BYTES = 2 * 1024 * 1024;

  if (file.type === 'application/pdf') {
    if (file.size > MAX_BYTES) {
      throw new Error('Ukuran file PDF maksimal 2 MB.');
    }
    return {
      blob: file,
      extension: 'pdf',
      contentType: 'application/pdf',
    };
  }

  if (!file.type.startsWith('image/')) {
    throw new Error(
      'Format lampiran tidak didukung. Gunakan foto (JPG/PNG/WEBP) atau PDF.'
    );
  }

  const imageBitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');

  try {
    const maxDimension = 1280;
    const scale = Math.min(
      1,
      maxDimension / Math.max(imageBitmap.width, imageBitmap.height)
    );
    const targetWidth = Math.max(1, Math.round(imageBitmap.width * scale));
    const targetHeight = Math.max(1, Math.round(imageBitmap.height * scale));

    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Gagal memproses gambar lampiran.');
    }

    ctx.drawImage(imageBitmap, 0, 0, targetWidth, targetHeight);

    const compressedBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Gagal mengompresi gambar lampiran.'));
            return;
          }
          resolve(blob);
        },
        'image/jpeg',
        0.78
      );
    });

    if (compressedBlob.size > MAX_BYTES) {
      throw new Error(
        'Ukuran gambar lampiran setelah kompresi masih melebihi 2 MB.'
      );
    }

    return {
      blob: compressedBlob,
      extension: 'jpg',
      contentType: 'image/jpeg',
    };
  } finally {
    imageBitmap.close();
    canvas.width = 0;
    canvas.height = 0;
  }
}

export function calculateDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function detectMockGps(position: GeolocationPosition): boolean {
  const { coords } = position;

  if (coords.accuracy > 0 && coords.accuracy <= MIN_GPS_ACCURACY_METERS_V23) {
    return true;
  }

  if (typeof coords.speed === 'number' && coords.speed < 0) {
    return true;
  }

  if (
    coords.altitude === 0 &&
    coords.accuracy > 0 &&
    coords.accuracy <= MIN_GPS_ACCURACY_METERS_V23
  ) {
    return true;
  }

  const latDecimals = coords.latitude.toString().split('.')[1]?.length ?? 0;
  const lngDecimals = coords.longitude.toString().split('.')[1]?.length ?? 0;
  if (latDecimals < 4 && lngDecimals < 4) {
    return true;
  }

  return false;
}

export function getCurrentPosition(
  options?: PositionOptions
): Promise<GpsPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(
        new Error(
          'Browser tidak mendukung GPS. Gunakan browser terbaru (Chrome/Safari).'
        )
      );
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const isDevelopment =
          window.location.hostname === 'localhost' ||
          window.location.hostname === '127.0.0.1';

        if (
          !isDevelopment &&
          position.coords.accuracy > MAX_GPS_ACCURACY_METERS_V23
        ) {
          reject(
            new Error(
              `Akurasi GPS terlalu rendah (±${Math.round(position.coords.accuracy)}m). Harap bergeser ke area terbuka agar sinyal satelit lebih kuat.`
            )
          );
          return;
        }

        const isMock = detectMockGps(position);
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          altitude: position.coords.altitude,
          speed: position.coords.speed,
          isMock,
        });
      },
      (error) => {
        let message = 'Gagal mendapatkan lokasi GPS.';
        switch (error.code) {
          case error.PERMISSION_DENIED:
            message =
              'Izin GPS ditolak. Aktifkan izin lokasi (Location/GPS) di pengaturan browser atau HP Anda.';
            break;
          case error.POSITION_UNAVAILABLE:
            message = 'Lokasi tidak tersedia. Pastikan GPS HP Anda menyala.';
            break;
          case error.TIMEOUT:
            message =
              'Waktu pencarian GPS habis. Coba lagi di tempat terbuka (luar ruangan).';
            break;
        }
        reject(new Error(message));
      },
      {
        enableHighAccuracy: true,
        timeout: 20000,
        maximumAge: 0,
        ...options,
      }
    );
  });
}