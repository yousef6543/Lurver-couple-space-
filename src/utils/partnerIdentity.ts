import type { PartnerName } from './spaceLogic.ts';

export const SYASYA_EMAILS = ['syasya2878@gmail.com'] as const;
export const YOUSEF_EMAILS = ['yousefesam922@gmail.com'] as const;

export interface PartnerIdentityResult {
  partner: PartnerName;
  peer: PartnerName;
  lockedByAccount: boolean;
  accountEmail: string | null;
}

/**
 * Resolves the authoritative couple partner ('Syasya' or 'Yousef') from an
 * authenticated email or display name. Known Google accounts lock partner
 * identity so switching visual themes never impersonates the other partner.
 */
export function resolvePartnerFromAccount(
  email?: string | null,
  displayName?: string | null
): PartnerName | null {
  const normEmail = (email || '').trim().toLowerCase();
  if (normEmail) {
    if ((SYASYA_EMAILS as readonly string[]).includes(normEmail) || normEmail.includes('syasya')) {
      return 'Syasya';
    }
    if ((YOUSEF_EMAILS as readonly string[]).includes(normEmail) || normEmail.includes('yousef')) {
      return 'Yousef';
    }
  }

  const normName = (displayName || '').trim().toLowerCase();
  if (normName) {
    if (normName.includes('syasya')) return 'Syasya';
    if (normName.includes('yousef') || normName.includes('cactus')) return 'Yousef';
  }

  return null;
}

export function resolveEffectivePartner(params: {
  email?: string | null;
  displayName?: string | null;
  isGuest?: boolean;
  theme: 'light' | 'dark';
}): PartnerIdentityResult {
  const lockedPartner = params.isGuest
    ? null
    : resolvePartnerFromAccount(params.email, params.displayName);

  const partner: PartnerName = lockedPartner ?? (params.theme === 'light' ? 'Syasya' : 'Yousef');
  const peer: PartnerName = partner === 'Syasya' ? 'Yousef' : 'Syasya';

  return {
    partner,
    peer,
    lockedByAccount: lockedPartner !== null,
    accountEmail: lockedPartner ? (params.email || null) : null,
  };
}
