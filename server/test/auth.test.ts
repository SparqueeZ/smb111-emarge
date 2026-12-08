import type { NextFunction, Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// La vérification du jeton et le rattachement en base sont simulés : seul le contrôle
// d'accès du middleware est testé ici.
vi.mock('../src/services/identity.ts', () => ({
  verifyAccessToken: vi.fn(),
  resolveUser: vi.fn(),
}));

const { authenticate } = await import('../src/middlewares/auth.ts');
const identity = await import('../src/services/identity.ts');
const { rolesFromGroups } = await import('../src/types/auth.ts');

const verify = vi.mocked(identity.verifyAccessToken);
const resolve = vi.mocked(identity.resolveUser);

function request() {
  const log = { warn: vi.fn(), child: vi.fn() };
  log.child.mockReturnValue(log);
  return {
    get: (name: string) => (name.toLowerCase() === 'authorization' ? 'Bearer jeton' : undefined),
    log,
  } as unknown as Request & { log: typeof log };
}

describe('rôles tirés du claim groups', () => {
  it('ne garde que les groupes emarge-*', () => {
    expect(rolesFromGroups(['k8s-admins', 'emarge-gestionnaires'])).toEqual(['gestionnaire']);
  });

  it('tolère le chemin complet et les doublons', () => {
    expect(rolesFromGroups(['/emarge-formateurs', 'emarge-formateurs'])).toEqual(['formateur']);
  });

  it('renvoie une liste vide sans groupe Émarge ou sans claim valide', () => {
    expect(rolesFromGroups(['k8s-lecteurs'])).toEqual([]);
    expect(rolesFromGroups(undefined)).toEqual([]);
    expect(rolesFromGroups('emarge-apprenants')).toEqual([]);
  });
});

describe('authenticate', () => {
  beforeEach(() => {
    verify.mockReset();
    resolve.mockReset();
  });

  it('refuse (403) un jeton valide sans groupe Émarge, sans créer d’utilisateur', async () => {
    verify.mockResolvedValue({ sub: 'sub-lecteur', groups: ['k8s-lecteurs'] });
    const req = request();
    const next = vi.fn() as NextFunction;

    await expect(authenticate(req, {} as Response, next)).rejects.toMatchObject({ status: 403 });
    expect(resolve).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
    expect(req.log.warn).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'aucun_role_emarge', sub: 'sub-lecteur' }),
      'accès refusé',
    );
  });

  it('accepte un jeton portant un groupe Émarge', async () => {
    const claims = { sub: 'sub-formateur', groups: ['emarge-formateurs'] };
    const user = { id: 'u1', sub: 'sub-formateur', identifiant: 'f', prenom: 'F', nom: 'F', roles: ['formateur' as const] };
    verify.mockResolvedValue(claims);
    resolve.mockResolvedValue(user);
    const req = request();
    const next = vi.fn() as NextFunction;

    await authenticate(req, {} as Response, next);
    expect(resolve).toHaveBeenCalledWith(claims);
    expect(req.user).toEqual(user);
    expect(next).toHaveBeenCalledOnce();
  });

  it('refuse (401) un jeton invalide', async () => {
    verify.mockRejectedValue(new Error('signature'));
    await expect(authenticate(request(), {} as Response, vi.fn())).rejects.toMatchObject({ status: 401 });
  });
});
