import type { TimelineEvent } from '../../shared/types';

export interface RecentConfirmedEntry {
  event: TimelineEvent;
  confirmedAt: number;
}

/**
 * Stable React key across optimistic `temp_...` -> server `$ev_...` transitions.
 * Keeping the same key ensures React updates the message status in-place without
 * unmounting the bubble or re-triggering entry fade-in animations.
 */
export function getTimelineEventReactKey(ev: Pick<TimelineEvent, 'eventId' | 'clientId'>): string {
  return ev.clientId || ev.eventId;
}

/**
 * Insert or replace a server-confirmed event into a room's timeline without duplicates
 * or disappearance, regardless of whether WebSocket `event_created` or HTTP `POST /send`
 * arrives first.
 */
export function coalesceServerEventIntoRoom(
  list: TimelineEvent[],
  serverEv: TimelineEvent,
  fallbackClientId?: string
): TimelineEvent[] {
  const matchClientId = serverEv.clientId || fallbackClientId;
  let matchedClientId = matchClientId;
  let matchedIdx = -1;

  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    if (
      item.eventId === serverEv.eventId ||
      (matchClientId && (item.eventId === matchClientId || item.clientId === matchClientId))
    ) {
      if (matchedIdx === -1) matchedIdx = i;
      if (!matchedClientId) {
        matchedClientId = item.clientId || (item.eventId.startsWith('temp_') ? item.eventId : undefined);
      }
    }
  }

  const normalizedServerEv: TimelineEvent = {
    ...serverEv,
    ...(matchedClientId ? { clientId: matchedClientId } : {}),
    sendStatus: 'sent',
    sendError: undefined,
  };

  if (matchedIdx === -1) {
    return [...list, normalizedServerEv];
  }

  const next: TimelineEvent[] = [];
  let inserted = false;
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    const isMatch =
      item.eventId === serverEv.eventId ||
      (matchClientId && (item.eventId === matchClientId || item.clientId === matchClientId));
    if (isMatch) {
      if (!inserted) {
        next.push(normalizedServerEv);
        inserted = true;
      }
    } else {
      next.push(item);
    }
  }
  return next;
}

export function markOptimisticEventFailed(
  list: TimelineEvent[],
  clientId: string,
  errorMessage: string
): TimelineEvent[] {
  return list.map((item) =>
    item.eventId === clientId || item.clientId === clientId
      ? { ...item, sendStatus: 'failed', sendError: errorMessage }
      : item
  );
}

/**
 * Losslessly merge server bootstrap events with in-flight optimistic `temp_` events,
 * failed unsent messages, and recently confirmed local writes across ALL valid rooms
 * (including rooms omitted or empty in `serverByRoom`).
 */
export function mergeBootstrapEventsByRoom(params: {
  prevByRoom: Record<string, TimelineEvent[]>;
  serverByRoom: Record<string, TimelineEvent[]>;
  validRoomIds: Set<string>;
  recentConfirmed: Iterable<RecentConfirmedEntry>;
  now: number;
  recentTtlMs?: number;
}): Record<string, TimelineEvent[]> {
  const { prevByRoom, serverByRoom, validRoomIds, recentConfirmed, now, recentTtlMs = 45000 } = params;
  const merged: Record<string, TimelineEvent[]> = {};

  const serverClientIds = new Set<string>();
  const serverEventIds = new Set<string>();
  for (const list of Object.values(serverByRoom)) {
    for (const ev of list) {
      serverEventIds.add(ev.eventId);
      if (ev.clientId) serverClientIds.add(ev.clientId);
    }
  }

  // Index existing clientIds by eventId so server events keep their stable React key
  const prevClientIdByEventId = new Map<string, string>();
  for (const list of Object.values(prevByRoom)) {
    for (const ev of list) {
      if (ev.clientId) {
        prevClientIdByEventId.set(ev.eventId, ev.clientId);
      }
    }
  }

  const recentByRoom = new Map<string, TimelineEvent[]>();
  for (const entry of recentConfirmed) {
    if (now - entry.confirmedAt <= recentTtlMs) {
      const rId = entry.event.roomId;
      const arr = recentByRoom.get(rId) || [];
      arr.push(entry.event);
      recentByRoom.set(rId, arr);
    }
  }

  const allRoomIds = new Set<string>([
    ...Object.keys(serverByRoom),
    ...Array.from(recentByRoom.keys()),
  ]);
  for (const rId of Object.keys(prevByRoom)) {
    if (validRoomIds.has(rId)) {
      allRoomIds.add(rId);
    }
  }

  for (const rId of allRoomIds) {
    if (validRoomIds.size > 0 && !validRoomIds.has(rId) && !serverByRoom[rId]) {
      continue;
    }
    const map = new Map<string, TimelineEvent>();
    const serverList = serverByRoom[rId] || [];
    for (const ev of serverList) {
      const knownClientId = ev.clientId || prevClientIdByEventId.get(ev.eventId);
      map.set(
        ev.eventId,
        knownClientId ? { ...ev, clientId: knownClientId, sendStatus: 'sent' } : ev
      );
    }

    // Preserve in-flight optimistic & failed messages not yet confirmed by the server
    const prevList = prevByRoom[rId] || [];
    for (const prevEv of prevList) {
      const cId = prevEv.clientId || prevEv.eventId;
      const isOptimisticOrFailed =
        prevEv.eventId.startsWith('temp_') ||
        prevEv.sendStatus === 'sending' ||
        prevEv.sendStatus === 'failed';
      if (!isOptimisticOrFailed) continue;

      const confirmedOnServer =
        serverEventIds.has(prevEv.eventId) ||
        (Boolean(cId) && serverClientIds.has(cId));
      if (!confirmedOnServer) {
        map.set(prevEv.eventId, prevEv);
      }
    }

    // Apply recent local confirmations (edits, deletes, newly sent events missing from stale pool read)
    for (const recentEv of recentByRoom.get(rId) || []) {
      const existing = map.get(recentEv.eventId);
      const knownClientId =
        recentEv.clientId || existing?.clientId || prevClientIdByEventId.get(recentEv.eventId);
      if (
        !existing ||
        (recentEv.redacted && !existing.redacted) ||
        (recentEv.editedAt || 0) > (existing.editedAt || 0)
      ) {
        map.set(
          recentEv.eventId,
          knownClientId ? { ...recentEv, clientId: knownClientId } : recentEv
        );
      } else if (knownClientId && !existing.clientId) {
        map.set(recentEv.eventId, { ...existing, clientId: knownClientId });
      }
    }

    const sorted = Array.from(map.values()).sort((a, b) => a.timestamp - b.timestamp);
    if (sorted.length > 0 || serverByRoom[rId]) {
      merged[rId] = sorted;
    }
  }

  return merged;
}
