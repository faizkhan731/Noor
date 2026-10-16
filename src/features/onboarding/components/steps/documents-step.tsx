'use client';

import { FileText, Loader2, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { useRef, useState, useTransition } from 'react';

import { createClient } from '@/lib/supabase/client';
import { useResilientRefresh, useResilientRouter } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';
import { FieldGroup, FieldHint, Select } from '@/shared/ui/field';
import { deleteDocument, recordDocument } from '../../actions';
import type { ScholarDraft } from '../../queries';
import { FormSection, StepFrame } from '../step-frame';

const KINDS = [
  { value: 'hifz_certificate', label: 'Hifz certificate' },
  { value: 'alim_certificate', label: 'Alimiyat certificate' },
  { value: 'ifta_certificate', label: 'Ifta certificate' },
  { value: 'qirat_certificate', label: 'Qira’at certificate' },
  { value: 'degree', label: 'University degree' },
  { value: 'experience_letter', label: 'Experience letter' },
  { value: 'govt_id', label: 'Government ID' },
  { value: 'other', label: 'Other' },
] as const;

const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPT = 'application/pdf,image/jpeg,image/png,image/webp';

function humanSize(bytes: number | null): string {
  if (!bytes) return '';
  return bytes > 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.round(bytes / 1024)} KB`;
}

export function DocumentsStep({ userId, draft }: { userId: string; draft: ScholarDraft }) {
  // Guarded refresh: the document list grows or shrinks once the refresh lands. See `shared/navigation/resilient-router.ts`.
  const { refresh } = useResilientRefresh(draft.documents?.length);
  // Push and replace go through the guarded navigator: a programmatic
  // navigation on Next 16.2.12 sometimes never commits, which would leave the
  // reader on the form they just submitted with no sign anything happened.
  // See `shared/navigation/resilient-router.ts`.
  const nav = useResilientRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<(typeof KINDS)[number]['value']>('hifz_certificate');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  /**
   * The browser uploads straight to the private bucket, then tells the server.
   *
   * Storage RLS already restricts writes to `{uid}/…`, so routing a 10 MB scan
   * through a server action would add latency and a body-size limit for no
   * security gain. The recording action re-checks the path prefix regardless,
   * because the row is what grants a reviewer access to the file.
   */
  const upload = async (file: File) => {
    setError(null);

    if (file.size > MAX_BYTES) {
      setError('That file is over 10 MB. Please upload a smaller scan.');
      return;
    }

    setBusy(true);
    try {
      const supabase = createClient();
      const ext =
        file.name
          .split('.')
          .pop()
          ?.toLowerCase()
          .replace(/[^a-z0-9]/g, '') || 'bin';
      // Randomised filename: the original can contain a person's name, and
      // storage paths end up in logs.
      const path = `${userId}/${kind}-${crypto.randomUUID()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from('sanad-documents')
        .upload(path, file, { contentType: file.type, upsert: false });

      if (uploadError) {
        setError('The upload did not complete. Please try again.');
        return;
      }

      const result = await recordDocument({
        kind,
        storagePath: path,
        fileName: file.name.slice(0, 255),
        mimeType: file.type,
        sizeBytes: file.size,
        issuedBy: null,
        issuedOn: null,
      });

      if (!result.ok) {
        // Do not leave a file in the bucket with no row pointing at it — it
        // would be invisible to the owner and to any reviewer.
        await supabase.storage.from('sanad-documents').remove([path]);
        setError(result.error.message);
        return;
      }

      refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <StepFrame
      step="documents"
      state={busy ? 'saving' : 'idle'}
      error={error}
      onContinue={() => nav.push('/onboarding/scholar/bio')}
      continueLabel="Continue"
    >
      <div className="flex items-start gap-3 rounded-xl border border-primary/15 bg-tint p-4 sm:p-5">
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface text-primary ring-1 ring-primary/15 ring-inset"
        >
          <ShieldCheck className="size-4.5" />
        </span>
        <div className="text-sm leading-relaxed">
          <p className="font-medium text-foreground">These files are private</p>
          <p className="mt-1 text-subtle-foreground">
            Only you and Noor’s verification staff can open them, through links that expire in under
            a minute. They are never public and never shown on your profile.
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-4 rounded-xl border border-dashed border-border-strong bg-surface p-5 sm:p-6">
        <FieldGroup>
          <label htmlFor="doc-kind" className="text-sm font-medium text-foreground">
            What are you uploading?
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Select
              id="doc-kind"
              value={kind}
              aria-describedby="doc-hint"
              onChange={(e) => setKind(e.target.value as typeof kind)}
              className="sm:max-w-xs"
            >
              {KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </Select>

            <input
              ref={inputRef}
              type="file"
              accept={ACCEPT}
              // Visually hidden but still in the accessibility tree, so it
              // needs a name of its own — the button beside it does not name it.
              aria-label="Choose a document to upload"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void upload(file);
                e.target.value = '';
              }}
            />
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="h-12"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
            >
              {busy ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <Upload aria-hidden="true" />
              )}
              {busy ? 'Uploading…' : 'Choose a file'}
            </Button>
          </div>
          <FieldHint id="doc-hint">
            PDF or a photo, up to 10 MB. A clear phone photo of the certificate is fine.
          </FieldHint>
        </FieldGroup>
      </div>

      {draft.documents.length > 0 && (
        <FormSection
          title="Uploaded"
          description="Everything you have sent so far. Remove anything uploaded by mistake."
        >
          <ul className="flex flex-col gap-2.5">
            {draft.documents.map((doc) => (
              <li
                key={doc.id}
                className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3 shadow-xs"
              >
                <span
                  aria-hidden="true"
                  className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary-subtle text-primary-subtle-foreground"
                >
                  <FileText className="size-4.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {KINDS.find((k) => k.value === doc.kind)?.label ?? doc.kind}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {doc.fileName} {doc.sizeBytes ? `· ${humanSize(doc.sizeBytes)}` : ''}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${doc.fileName ?? 'document'}`}
                  disabled={pending}
                  onClick={() =>
                    startTransition(async () => {
                      const result = await deleteDocument({ storagePath: doc.storagePath });
                      if (!result.ok) setError(result.error.message);
                      refresh();
                    })
                  }
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        </FormSection>
      )}

      {draft.documents.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-xl bg-surface-sunken px-6 py-8 text-center">
          <span
            aria-hidden="true"
            className="grid size-12 place-items-center rounded-full bg-surface text-muted-foreground ring-1 ring-border ring-inset"
          >
            <FileText className="size-5" />
          </span>
          <p className="font-medium text-foreground">Nothing uploaded yet</p>
          <p className="max-w-md text-sm leading-relaxed text-pretty text-muted-foreground">
            You can publish without these and add them later — unverified profiles simply rank lower
            and cannot list work involving children.
          </p>
        </div>
      )}
    </StepFrame>
  );
}
