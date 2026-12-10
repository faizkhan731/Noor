'use client';

import Image from 'next/image';
import { Camera, Loader2, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';

import { createClient } from '@/lib/supabase/client';
import { getInitials } from '@/lib/format/name';
import { Arch } from '@/shared/islamic/arch';
import { GeometricPattern } from '@/shared/islamic/geometric-pattern';
import { Button } from '@/shared/ui/button';

const MAX_EDGE = 512;
const QUALITY = 0.85;

/**
 * Downscale and re-encode in the browser before upload.
 *
 * A photo straight off a phone is 3–6 MB. On the patchy connections a lot of
 * this audience is on, uploading that is the difference between a profile with
 * a picture and a profile without one — and the rendered avatar is never larger
 * than 160px, so the bytes buy nothing.
 *
 * Centre-cropped to a square so the arch frame never distorts a face.
 */
async function compress(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);

  const side = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - side) / 2;
  const sy = (bitmap.height - side) / 2;
  const edge = Math.min(side, MAX_EDGE);

  const canvas = document.createElement('canvas');
  canvas.width = edge;
  canvas.height = edge;

  const ctx = canvas.getContext('2d');
  if (!ctx) return file;
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, edge, edge);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/webp', QUALITY),
  );
  // If the browser cannot produce webp, the original is still correct.
  return blob ?? file;
}

export function AvatarUploader({
  userId,
  name,
  value,
  onChange,
}: {
  userId: string;
  name: string;
  value: string | null;
  onChange: (url: string | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File) => {
    setError(null);

    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setError('That image is very large. Please choose one under 15 MB.');
      return;
    }

    setBusy(true);
    try {
      const blob = await compress(file);
      const supabase = createClient();

      // Path must start with the user id — storage RLS enforces exactly that.
      // A stable filename means re-uploading replaces rather than accumulating.
      const path = `${userId}/avatar.webp`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(path, blob, { upsert: true, contentType: blob.type, cacheControl: '3600' });

      if (uploadError) {
        setError('The upload did not complete. Please try again.');
        return;
      }

      const { data } = supabase.storage.from('avatars').getPublicUrl(path);
      // Cache-bust: the path is stable, so without this the browser and the CDN
      // both keep serving the previous photo.
      onChange(`${data.publicUrl}?v=${Date.now()}`);
    } catch {
      setError('We could not process that image. Please try another.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-center gap-5 rounded-xl border border-dashed border-border-strong bg-surface p-5 text-center sm:flex-row sm:items-center sm:text-start">
      <Arch bordered className="relative h-32 w-24 shrink-0 bg-primary-subtle shadow-sm">
        {value ? (
          <Image src={value} alt="" fill sizes="112px" className="object-cover" unoptimized />
        ) : (
          <>
            <GeometricPattern motif="rosette8" scale={40} tone="ink-quiet" fade="vignette" />
            <span className="absolute inset-0 grid place-items-center pt-[12%] font-display text-2xl text-primary-subtle-foreground">
              {getInitials(name || '?')}
            </span>
          </>
        )}
        {busy && (
          <span className="absolute inset-0 grid place-items-center bg-surface/80">
            <Loader2 className="size-6 animate-spin text-primary" aria-hidden="true" />
          </span>
        )}
      </Arch>

      <div className="flex flex-col items-center gap-2.5 sm:items-start">
        <p className="font-medium text-foreground">Profile photo</p>
        <input
          ref={inputRef}
          type="file"
          // Hidden from sight but still in the accessibility tree, so it needs a
          // name like any other control. Without one axe reports `label` and a
          // screen reader announces an unlabelled file input — the visible
          // button beside it is a separate element and does not name this one.
          aria-label="Choose a profile photo"
          accept="image/jpeg,image/png,image/webp,image/avif,image/heic"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
            e.target.value = '';
          }}
        />
        <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
          >
            <Camera aria-hidden="true" />
            {value ? 'Change photo' : 'Add a photo'}
          </Button>
          {value && (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
              <Trash2 aria-hidden="true" />
              Remove
            </Button>
          )}
        </div>
        <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
          A clear photo helps families recognise you. It is optional — profiles without one show
          your initials instead.
        </p>
        {error && (
          <p role="alert" className="text-xs text-[var(--danger-text)]">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
