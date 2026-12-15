import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@least-count/protocol';
import type { Clock } from './clock';
import { Room, RoomError, type RoomEvents } from './Room';

/** Upper bound on open rooms, so one client can't exhaust the server's memory. */
export const MAX_ROOMS = 2000;
/** Open rooms one address may have created, so one client can't take every slot. */
export const MAX_ROOMS_PER_IP = 20;

export interface RoomManagerDeps {
  readonly clock: Clock;
  readonly random: () => number;
  /** Forwarded from every room. `onClose` fires after the manager has forgotten the room. */
  readonly events: RoomEvents;
}

/** Creates rooms with unique codes and finds them again. */
export class RoomManager {
  private readonly rooms = new Map<string, Room>();
  /** The address that created each open room, by room code. */
  private readonly creators = new Map<string, string>();

  constructor(private readonly deps: RoomManagerDeps) {}

  create(host: { token: string; name: string; avatar?: number }, ip: string): Room {
    if (this.rooms.size >= MAX_ROOMS) throw new RoomError('The server is full, try again later');
    if ([...this.creators.values()].filter((c) => c === ip).length >= MAX_ROOMS_PER_IP) {
      throw new RoomError('Too many open rooms from your network. Close one and try again');
    }
    let code: string;
    do {
      code = Array.from(
        { length: ROOM_CODE_LENGTH },
        () => ROOM_CODE_ALPHABET[Math.floor(this.deps.random() * ROOM_CODE_ALPHABET.length)],
      ).join('');
    } while (this.rooms.has(code));

    const room = new Room(code, host, {
      clock: this.deps.clock,
      random: this.deps.random,
      events: {
        ...this.deps.events,
        onClose: (r) => {
          this.rooms.delete(r.code);
          this.creators.delete(r.code);
          this.deps.events.onClose(r);
        },
      },
    });
    this.rooms.set(code, room);
    this.creators.set(code, ip);
    this.deps.events.onChange(room);
    return room;
  }

  get(code: string): Room | undefined {
    return this.rooms.get(code);
  }

  /** The room, or a RoomError a player can read. */
  require(code: string): Room {
    const room = this.rooms.get(code);
    if (!room) throw new RoomError('No room with that code. Check it and try again');
    return room;
  }

  get size(): number {
    return this.rooms.size;
  }

  closeAll() {
    for (const room of [...this.rooms.values()]) room.close();
  }
}
