import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { deriveRoomName, lessonRoomUrl } from '@/lib/video/room';

const A = '3f2b8c1e-9d4a-4b7e-a1c5-0e6d2f8b7a90';
const B = '9a1c7e55-2b3d-4f60-8e21-5c4d6b7a8f01';

describe('video lesson room names', () => {
  it('is deterministic for the same booking and secret', () => {
    expect(deriveRoomName(A, 's1')).toBe(deriveRoomName(A, 's1'));
  });

  it('differs per booking and per secret', () => {
    expect(deriveRoomName(A, 's1')).not.toBe(deriveRoomName(B, 's1'));
    expect(deriveRoomName(A, 's1')).not.toBe(deriveRoomName(A, 's2'));
  });

  it('is noor- plus 24 hex characters and never contains the booking id', () => {
    const room = deriveRoomName(A, 's1');
    expect(room).toMatch(/^noor-[0-9a-f]{24}$/);
    expect(room).not.toContain(A);
    expect(room).not.toContain(A.replaceAll('-', ''));
  });

  it('builds the URL from the configured base and a room name', () => {
    expect(lessonRoomUrl(A)).toMatch(/^https:\/\/meet\.jit\.si\/noor-[0-9a-f]{24}$/);
  });
});
