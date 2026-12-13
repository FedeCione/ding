import { describe, expect, it } from 'vitest';
import { originOf, readSession, signSession } from './session';

const SECRET = 'a-test-secret-that-is-long-enough-to-sign-with';
const NOW = new Date('2026-12-12T18:00:00Z');
const workspaceId = '6f1c2a8e-3b7d-4c4e-9a51-0d2b7c9e8f10';

describe('session', () => {
  it('reads back what it signed', async () => {
    const token = await signSession({ workspaceId, role: 'desk' }, SECRET, NOW);

    expect(await readSession(token, SECRET, NOW)).toEqual({
      workspaceId,
      role: 'desk',
    });
  });

  it('refuses a token signed with another secret, changed, or expired', async () => {
    const token = await signSession(
      { workspaceId, role: 'owner' },
      SECRET,
      NOW,
    );
    const [head, body, signature] = token.split('.');
    const forged = Buffer.from(
      JSON.stringify({ workspaceId, role: 'owner', exp: 9e9 }),
    ).toString('base64url');
    const later = new Date(+NOW + 8 * 24 * 60 * 60_000);

    expect(await readSession(token, `${SECRET}x`, NOW)).toBeNull();
    expect(
      await readSession(`${head}.${forged}.${signature}`, SECRET, NOW),
    ).toBeNull();
    expect(await readSession(`${head}.${body}`, SECRET, NOW)).toBeNull();
    expect(await readSession(token, SECRET, later)).toBeNull();
    expect(await readSession(undefined, SECRET, NOW)).toBeNull();
  });

  it('refuses a token with a role or business that cannot exist', async () => {
    const bad = await signSession(
      { workspaceId: 'not-a-uuid', role: 'admin' as 'owner' },
      SECRET,
      NOW,
    );

    expect(await readSession(bad, SECRET, NOW)).toBeNull();
  });

  it('keeps addresses only as a keyed hash', async () => {
    const a = await originOf('203.0.113.7', SECRET);

    expect(a).toMatch(/^[a-f0-9]{32}$/);
    expect(a).not.toContain('203');
    expect(await originOf('203.0.113.7', SECRET)).toBe(a);
    expect(await originOf('203.0.113.8', SECRET)).not.toBe(a);
  });
});
