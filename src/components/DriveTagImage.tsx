import React, { useEffect, useState } from 'react';
import { Camera } from 'lucide-react';
import {
  FILM_GAS_URL,
  extractGoogleDriveFileId,
  normalizeDriveImageUrl,
} from '../services/localCache';

// In-memory cache for Drive images fetched via Apps Script fallback
const driveImageDataUrlCache = new Map<string, string>();
const driveImageInFlight = new Map<string, Promise<string | null>>();

async function fetchDriveImageViaAppsScript(fileId: string): Promise<string | null> {
  if (driveImageDataUrlCache.has(fileId)) {
    return driveImageDataUrlCache.get(fileId) || null;
  }
  const existingPromise = driveImageInFlight.get(fileId);
  if (existingPromise) return existingPromise;

  const task = (async () => {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 18000);
      try {
        const res = await fetch(
          `${FILM_GAS_URL}?action=getDriveImage&fileId=${encodeURIComponent(fileId)}`,
          {
            method: 'GET',
            mode: 'cors',
            redirect: 'follow',
            signal: controller.signal,
          }
        );
        if (!res.ok) return null;
        const json = await res.json().catch(() => null);
        if (json && json.status === 'ok' && typeof json.dataUrl === 'string' && json.dataUrl.startsWith('data:image/')) {
          driveImageDataUrlCache.set(fileId, json.dataUrl);
          return json.dataUrl;
        }
        return null;
      } finally {
        window.clearTimeout(timer);
      }
    } catch {
      return null;
    } finally {
      driveImageInFlight.delete(fileId);
    }
  })();

  driveImageInFlight.set(fileId, task);
  return task;
}

export interface DriveTagImageProps {
  src?: string | null;
  alt?: string;
  className?: string;
  fallbackClassName?: string;
  iconClassName?: string;
  loading?: 'lazy' | 'eager';
}

/**
 * Loads a Film Roll Tag photo reliably from Google Drive with automatic fallback chain:
 * 1) drive.google.com/thumbnail (fast CDN)
 * 2) lh3.googleusercontent.com/d/{id}=w1000
 * 3) drive.google.com/uc?export=view&id={id}
 * 4) Apps Script getDriveImage proxy (reads directly from Google Drive Folder even when public thumbnail is blocked)
 */
export const DriveTagImage: React.FC<DriveTagImageProps> = ({
  src,
  alt = 'Film Roll Tag',
  className = 'w-full h-full object-cover',
  fallbackClassName = 'w-full h-full flex items-center justify-center text-purple-400 bg-purple-50',
  iconClassName = 'w-3.5 h-3.5',
  loading = 'lazy',
}) => {
  const driveId = src ? extractGoogleDriveFileId(String(src)) : null;
  const initialSrc = (src ? normalizeDriveImageUrl(src) : null) || (src ? String(src) : '');

  const [currentSrc, setCurrentSrc] = useState<string>(() => {
    if (driveId && driveImageDataUrlCache.has(driveId)) {
      return driveImageDataUrlCache.get(driveId) || initialSrc;
    }
    return initialSrc;
  });
  const [step, setStep] = useState<number>(0);
  const [failed, setFailed] = useState<boolean>(!initialSrc);

  useEffect(() => {
    const nextInitial = (src ? normalizeDriveImageUrl(src) : null) || (src ? String(src) : '');
    const nextId = src ? extractGoogleDriveFileId(String(src)) : null;
    if (nextId && driveImageDataUrlCache.has(nextId)) {
      setCurrentSrc(driveImageDataUrlCache.get(nextId) || nextInitial);
      setStep(3);
      setFailed(false);
    } else {
      setCurrentSrc(nextInitial);
      setStep(0);
      setFailed(!nextInitial);
    }
  }, [src]);

  const handleError = () => {
    if (!driveId) {
      setFailed(true);
      return;
    }
    if (step === 0) {
      setStep(1);
      setCurrentSrc(`https://lh3.googleusercontent.com/d/${driveId}=w1000`);
      return;
    }
    if (step === 1) {
      setStep(2);
      setCurrentSrc(`https://drive.google.com/uc?export=view&id=${driveId}`);
      return;
    }
    if (step === 2) {
      setStep(3);
      void fetchDriveImageViaAppsScript(driveId).then((dataUrl) => {
        if (dataUrl) {
          setCurrentSrc(dataUrl);
          setFailed(false);
        } else {
          setFailed(true);
        }
      });
      return;
    }
    setFailed(true);
  };

  if (failed || !currentSrc) {
    return (
      <div className={fallbackClassName}>
        <Camera className={iconClassName} />
      </div>
    );
  }

  return (
    <img
      src={currentSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={loading}
      onError={handleError}
      className={className}
    />
  );
};

export default DriveTagImage;
