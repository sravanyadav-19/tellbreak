import { createHash } from 'node:crypto';

export class PgStore {
  constructor(pool) { this.pool = pool; }
  async init() {
    await this.pool.query(`CREATE TABLE IF NOT EXISTS rooms (code VARCHAR(8) PRIMARY KEY, host_player_id UUID, status VARCHAR(16) NOT NULL DEFAULT 'lobby', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
      CREATE TABLE IF NOT EXISTS room_seats (player_id UUID PRIMARY KEY, room_code VARCHAR(8) NOT NULL REFERENCES rooms(code) ON DELETE CASCADE, display_name VARCHAR(20) NOT NULL, is_bot BOOLEAN NOT NULL DEFAULT FALSE, ready BOOLEAN NOT NULL DEFAULT FALSE, connected BOOLEAN NOT NULL DEFAULT FALSE, session_token_hash CHAR(64), joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
      CREATE INDEX IF NOT EXISTS room_seats_room_idx ON room_seats(room_code);
      CREATE TABLE IF NOT EXISTS match_history (id BIGSERIAL PRIMARY KEY, room_code VARCHAR(8) NOT NULL, winner VARCHAR(16) NOT NULL, completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), history JSONB NOT NULL);
      CREATE INDEX IF NOT EXISTS match_history_room_idx ON match_history(room_code, completed_at DESC);`);
  }
  async saveRoom(room, manager) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`INSERT INTO rooms(code, host_player_id, status) VALUES($1,$2,$3) ON CONFLICT(code) DO UPDATE SET host_player_id=EXCLUDED.host_player_id,status=EXCLUDED.status,updated_at=NOW()`, [room.code, room.hostId, room.game?.finishedAt ? 'finished' : room.game ? 'active' : 'lobby']);
      await client.query('DELETE FROM room_seats WHERE room_code=$1 AND NOT (player_id = ANY($2::uuid[]))', [room.code, room.players]);
      for (const id of room.players) {
        const p = manager.players.get(id); if (!p) continue;
        const tokenHash = p.sessionToken ? createHash('sha256').update(p.sessionToken).digest('hex') : null;
        await client.query(`INSERT INTO room_seats(player_id,room_code,display_name,is_bot,ready,connected,session_token_hash) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(player_id) DO UPDATE SET display_name=EXCLUDED.display_name,ready=EXCLUDED.ready,connected=EXCLUDED.connected,session_token_hash=EXCLUDED.session_token_hash`, [p.id, room.code, p.name, p.bot, p.ready, p.connected, tokenHash]);
      }
      await client.query('COMMIT');
    } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
  }
  async saveHistory(roomCode, history) { await this.pool.query('INSERT INTO match_history(room_code,winner,history) VALUES($1,$2,$3::jsonb)', [roomCode, history.winner, JSON.stringify(history)]); }
}
