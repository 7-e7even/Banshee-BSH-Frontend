/* ==========================================================================
   BSH (Banshee) — Groups Invites API
   GET /api/groups/invites/pending | POST /api/groups/invites/{id}/respond
   ========================================================================== */

import { apiRequest } from './client.ts';

export interface GroupInvite {
  readonly id: string;
  readonly group_name: string;
  readonly inviter_alias: string;
  readonly inviter_palette_id: number;
  readonly created_at: string;
}

export async function fetchPendingGroupInvites(): Promise<readonly GroupInvite[]> {
  try {
    const res = await apiRequest<readonly GroupInvite[]>('/api/groups/invites/pending', {
      method: 'GET',
    });
    return Array.isArray(res.data) ? res.data : [];
  } catch {
    return [];
  }
}

export async function respondToGroupInvite(
  inviteId: string,
  accept: boolean,
): Promise<void> {
  await apiRequest<void>(`/api/groups/invites/${encodeURIComponent(inviteId)}/respond`, {
    method: 'POST',
    body: { accept },
  });
}
