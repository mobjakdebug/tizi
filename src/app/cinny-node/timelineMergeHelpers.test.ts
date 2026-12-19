import test from 'node:test';
import assert from 'node:assert/strict';
import type { TimelineEvent } from '../../shared/types';
import {
  coalesceServerEventIntoRoom,
  getTimelineEventReactKey,
  markOptimisticEventFailed,
  mergeBootstrapEventsByRoom,
} from './timelineMergeHelpers';

function makeEv(overrides: Partial<TimelineEvent> & { eventId: string }): TimelineEvent {
  return {
    roomId: '!room1:tizi.local',
    senderId: '@alice:tizi.local',
    timestamp: 1000,
    msgtype: 'm.text',
    encryptedPayload: {
      algorithm: 'tizi.pq.hybrid.v2',
      sessionId: 'sess_1',
      ratchetIndex: 1,
      senderDeviceId: 'DEV1',
      senderKeyFingerprint: 'FP1',
      iv: 'iv',
      ciphertext: 'ct',
      aad: 'aad',
      mac: 'mac',
    },
    reactions: {},
    ...overrides,
  };
}

test('getTimelineEventReactKey stays constant across optimistic-to-confirmed upgrade', () => {
  const opt = makeEv({ eventId: 'temp_123', clientId: 'temp_123', sendStatus: 'sending' });
  const confirmed = makeEv({ eventId: '$ev_abc', clientId: 'temp_123' });
  assert.equal(getTimelineEventReactKey(opt), 'temp_123');
  assert.equal(getTimelineEventReactKey(confirmed), 'temp_123');
});

test('coalesceServerEventIntoRoom merges WS-before-HTTP and HTTP-before-WS without duplicates or loss', () => {
  const temp = makeEv({
    eventId: 'temp_1',
    clientId: 'temp_1',
    timestamp: 1000,
    sendStatus: 'sending',
  });
  const server = makeEv({
    eventId: '$ev_1',
    clientId: 'temp_1',
    timestamp: 1005,
  });

  // Case 1: WS arrives before HTTP resolves
  const afterWs = coalesceServerEventIntoRoom([temp], server);
  assert.equal(afterWs.length, 1);
  assert.equal(afterWs[0].eventId, '$ev_1');
  assert.equal(afterWs[0].clientId, 'temp_1');
  assert.equal(afterWs[0].sendStatus, 'sent');

  // HTTP resolves right after WS with the same event
  const afterHttp = coalesceServerEventIntoRoom(afterWs, server, 'temp_1');
  assert.equal(afterHttp.length, 1);
  assert.equal(afterHttp[0].eventId, '$ev_1');
  assert.equal(afterHttp[0].clientId, 'temp_1');
});

test('mergeBootstrapEventsByRoom preserves optimistic messages even in empty rooms omitted from serverByRoom', () => {
  const opt = makeEv({
    eventId: 'temp_empty_1',
    clientId: 'temp_empty_1',
    roomId: '!empty:tizi.local',
    timestamp: 5000,
    sendStatus: 'sending',
  });

  // Simulate background bootstrap while first message in an empty room is still in flight
  const merged = mergeBootstrapEventsByRoom({
    prevByRoom: { '!empty:tizi.local': [opt] },
    serverByRoom: { '!general:tizi.local': [] }, // !empty omitted completely!
    validRoomIds: new Set(['!general:tizi.local', '!empty:tizi.local']),
    recentConfirmed: [],
    now: 5010,
  });

  assert.equal(merged['!empty:tizi.local']?.length, 1);
  assert.equal(merged['!empty:tizi.local']?.[0]?.eventId, 'temp_empty_1');
});

test('mergeBootstrapEventsByRoom replaces temp event when server payload includes matching clientId and preserves key afterward', () => {
  const temp = makeEv({
    eventId: 'temp_msg_9',
    clientId: 'temp_msg_9',
    timestamp: 2000,
    sendStatus: 'sending',
  });
  const serverConfirmed = makeEv({
    eventId: '$ev_real_9',
    clientId: 'temp_msg_9',
    timestamp: 2004,
  });

  // First bootstrap already sees confirmed event with clientId
  const m1 = mergeBootstrapEventsByRoom({
    prevByRoom: { '!room1:tizi.local': [temp] },
    serverByRoom: { '!room1:tizi.local': [serverConfirmed] },
    validRoomIds: new Set(['!room1:tizi.local']),
    recentConfirmed: [],
    now: 2010,
  });
  assert.equal(m1['!room1:tizi.local']?.length, 1);
  assert.equal(m1['!room1:tizi.local']?.[0]?.eventId, '$ev_real_9');
  assert.equal(getTimelineEventReactKey(m1['!room1:tizi.local']![0]), 'temp_msg_9');

  // Later bootstrap where server returned same event preserves known clientId from prevByRoom
  const serverLaterNoClient = makeEv({ eventId: '$ev_real_9', timestamp: 2004 });
  const m2 = mergeBootstrapEventsByRoom({
    prevByRoom: m1,
    serverByRoom: { '!room1:tizi.local': [serverLaterNoClient] },
    validRoomIds: new Set(['!room1:tizi.local']),
    recentConfirmed: [],
    now: 4000,
  });
  assert.equal(getTimelineEventReactKey(m2['!room1:tizi.local']![0]), 'temp_msg_9');
});

test('markOptimisticEventFailed marks event failed cleanly instead of dropping it', () => {
  const opt = makeEv({ eventId: 'temp_fail', clientId: 'temp_fail', sendStatus: 'sending' });
  const updated = markOptimisticEventFailed([opt], 'temp_fail', 'Slowmode active');
  assert.equal(updated.length, 1);
  assert.equal(updated[0].sendStatus, 'failed');
  assert.equal(updated[0].sendError, 'Slowmode active');
});
