import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_CHAT_NOTIFICATION_STATE,
  extractOnlineParticipants,
  formatUnreadBadge,
  reduceChatNotificationState,
} from './chatInteraction';
import { PLAYER_SHIRT_PALETTE } from './shirtPalette';

test('first incoming message celebrates once and increments unread while closed', () => {
  const first = reduceChatNotificationState(INITIAL_CHAT_NOTIFICATION_STATE, {
    type: 'incoming_message',
  });
  assert.equal(first.shouldCelebrate, true);
  assert.equal(first.state.unreadCount, 1);
  assert.equal(first.state.hasCelebratedFirstIncoming, true);

  const second = reduceChatNotificationState(first.state, {
    type: 'incoming_message',
  });
  assert.equal(second.shouldCelebrate, false);
  assert.equal(second.state.unreadCount, 2);
  assert.equal(second.state.hasCelebratedFirstIncoming, true);
});

test('opening chat clears unread count and keeps it zero after closing', () => {
  const withUnread = {
    ...INITIAL_CHAT_NOTIFICATION_STATE,
    unreadCount: 4,
    hasCelebratedFirstIncoming: true,
  };

  const opened = reduceChatNotificationState(withUnread, { type: 'open_chat' });
  assert.equal(opened.state.open, true);
  assert.equal(opened.state.unreadCount, 0);

  const incomingWhileOpen = reduceChatNotificationState(opened.state, {
    type: 'incoming_message',
  });
  assert.equal(incomingWhileOpen.state.unreadCount, 0);
  assert.equal(incomingWhileOpen.shouldCelebrate, false);

  const closed = reduceChatNotificationState(incomingWhileOpen.state, {
    type: 'close_chat',
  });
  assert.equal(closed.state.open, false);
  assert.equal(closed.state.unreadCount, 0);
});

test('self messages never increment unread or trigger first-message celebration', () => {
  const res = reduceChatNotificationState(INITIAL_CHAT_NOTIFICATION_STATE, {
    type: 'self_message',
  });
  assert.equal(res.shouldCelebrate, false);
  assert.equal(res.state.unreadCount, 0);
  assert.equal(res.state.hasCelebratedFirstIncoming, false);

  const afterOther = reduceChatNotificationState(res.state, {
    type: 'incoming_message',
  });
  assert.equal(afterOther.shouldCelebrate, true);
  assert.equal(afterOther.state.unreadCount, 1);
});

test('muting clears unread and suppresses incoming notifications', () => {
  const withUnread = {
    ...INITIAL_CHAT_NOTIFICATION_STATE,
    unreadCount: 3,
  };
  const muted = reduceChatNotificationState(withUnread, {
    type: 'set_muted',
    muted: true,
  });
  assert.equal(muted.state.muted, true);
  assert.equal(muted.state.unreadCount, 0);

  const ignored = reduceChatNotificationState(muted.state, {
    type: 'incoming_message',
  });
  assert.equal(ignored.shouldCelebrate, false);
  assert.equal(ignored.state.unreadCount, 0);
  assert.equal(ignored.state.hasCelebratedFirstIncoming, false);
});

test('formatUnreadBadge formats counts cleanly with 9+ cap', () => {
  assert.equal(formatUnreadBadge(0), '');
  assert.equal(formatUnreadBadge(-2), '');
  assert.equal(formatUnreadBadge(1), '1');
  assert.equal(formatUnreadBadge(9), '9');
  assert.equal(formatUnreadBadge(14), '9+');
});

test('extractOnlineParticipants deduplicates, sanitizes, prioritizes self, and sorts others', () => {
  const list = extractOnlineParticipants(
    {
      p2: [
        { id: 'p2', nickname: 'Zoe', zone: 'museum', shirtColor: PLAYER_SHIRT_PALETTE[1] },
      ],
      p1: [
        { id: 'p1', nickname: 'AnnaOld', zone: 'island' },
        { id: 'p1', nickname: 'Anna', zone: 'island', shirtColor: PLAYER_SHIRT_PALETTE[2] },
      ],
      p3: [{ id: 'p3', nickname: 'cazzo', zone: 'island', shirtColor: '#invalid' }],
      me: [{ id: 'me', nickname: 'OldSelf', zone: 'island' }],
    },
    {
      id: 'me',
      nickname: 'Marco',
      zone: 'museum',
      shirtColor: PLAYER_SHIRT_PALETTE[4],
    }
  );

  assert.equal(list.length, 4);
  assert.equal(list[0].id, 'me');
  assert.equal(list[0].nickname, 'Marco');
  assert.equal(list[0].zone, 'museum');
  assert.equal(list[0].shirtColor, PLAYER_SHIRT_PALETTE[4]);

  assert.deepEqual(
    list.slice(1).map((p) => p.nickname),
    ['Anna', 'Creativo', 'Zoe']
  );
  assert.equal(list[2].shirtColor, PLAYER_SHIRT_PALETTE[0]);
});
