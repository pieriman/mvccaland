import { PresencePlayerMeta } from '../types/multiplayer';
import { validateNickname } from './profanityFilter';
import { normalizeShirtColor } from './shirtPalette';

export interface ChatNotificationState {
  open: boolean;
  unreadCount: number;
  hasCelebratedFirstIncoming: boolean;
  muted: boolean;
}

export type ChatNotificationEvent =
  | { type: 'incoming_message' }
  | { type: 'self_message' }
  | { type: 'open_chat' }
  | { type: 'close_chat' }
  | { type: 'set_muted'; muted: boolean };

export interface ChatNotificationResult {
  state: ChatNotificationState;
  shouldCelebrate: boolean;
}

export const INITIAL_CHAT_NOTIFICATION_STATE: ChatNotificationState = {
  open: false,
  unreadCount: 0,
  hasCelebratedFirstIncoming: false,
  muted: false,
};

export function reduceChatNotificationState(
  state: ChatNotificationState,
  event: ChatNotificationEvent
): ChatNotificationResult {
  switch (event.type) {
    case 'incoming_message': {
      if (state.muted) {
        return { state, shouldCelebrate: false };
      }
      const shouldCelebrate = !state.hasCelebratedFirstIncoming;
      return {
        state: {
          ...state,
          unreadCount: state.open ? 0 : state.unreadCount + 1,
          hasCelebratedFirstIncoming: true,
        },
        shouldCelebrate,
      };
    }

    case 'self_message':
      return {
        state: {
          ...state,
          unreadCount: 0,
        },
        shouldCelebrate: false,
      };

    case 'open_chat':
      return {
        state: {
          ...state,
          open: true,
          unreadCount: 0,
        },
        shouldCelebrate: false,
      };

    case 'close_chat':
      return {
        state: {
          ...state,
          open: false,
          unreadCount: 0,
        },
        shouldCelebrate: false,
      };

    case 'set_muted':
      return {
        state: {
          ...state,
          muted: event.muted,
          unreadCount: event.muted ? 0 : state.unreadCount,
        },
        shouldCelebrate: false,
      };
  }
}

export function formatUnreadBadge(unreadCount: number): string {
  if (!Number.isFinite(unreadCount) || unreadCount <= 0) return '';
  const rounded = Math.floor(unreadCount);
  if (rounded <= 0) return '';
  return rounded > 9 ? '9+' : String(rounded);
}

function sanitizeParticipant(meta: PresencePlayerMeta): PresencePlayerMeta {
  return {
    id: meta.id,
    nickname: validateNickname(meta.nickname, 'Creativo').nickname,
    zone: meta.zone === 'museum' ? 'museum' : 'island',
    shirtColor: normalizeShirtColor(meta.shirtColor),
    bestLapMs: typeof meta.bestLapMs === 'number' ? meta.bestLapMs : null,
  };
}

/**
 * Extracts a deduplicated, sanitized list of online participants from Supabase
 * presence state. Always includes the local player using the freshest selfMeta
 * and sorts self first, followed by other participants alphabetically.
 */
export function extractOnlineParticipants(
  presenceState: Record<string, PresencePlayerMeta[]>,
  selfMeta: PresencePlayerMeta | null
): PresencePlayerMeta[] {
  const byId = new Map<string, PresencePlayerMeta>();

  for (const [key, metas] of Object.entries(presenceState)) {
    if (!Array.isArray(metas) || metas.length === 0) continue;
    const latest = metas[metas.length - 1];
    if (!latest) continue;
    const resolvedId = latest.id || key;
    if (!resolvedId) continue;
    byId.set(
      resolvedId,
      sanitizeParticipant({
        ...latest,
        id: resolvedId,
      })
    );
  }

  const selfId = selfMeta?.id ?? null;
  if (selfMeta && selfMeta.id) {
    byId.set(selfMeta.id, sanitizeParticipant(selfMeta));
  }

  const list = Array.from(byId.values());
  list.sort((a, b) => {
    if (selfId) {
      if (a.id === selfId && b.id !== selfId) return -1;
      if (b.id === selfId && a.id !== selfId) return 1;
    }
    const nickCmp = a.nickname.localeCompare(b.nickname, 'it', { sensitivity: 'base' });
    if (nickCmp !== 0) return nickCmp;
    return a.id.localeCompare(b.id);
  });

  return list;
}
