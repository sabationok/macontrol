export type ClaimPairingResult =
  | { status: 'notFound' }
  | { status: 'approved'; userAgent: string | null }
  | { status: 'claimed'; requestId: string; userAgent: string | null };
