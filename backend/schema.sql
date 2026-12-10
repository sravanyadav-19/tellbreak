CREATE TABLE IF NOT EXISTS rooms (
  code VARCHAR(8) PRIMARY KEY,
  host_player_id UUID,
  status VARCHAR(16) NOT NULL DEFAULT 'lobby',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS room_seats (
  player_id UUID PRIMARY KEY,
  room_code VARCHAR(8) NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
  display_name VARCHAR(20) NOT NULL,
  is_bot BOOLEAN NOT NULL DEFAULT FALSE,
  ready BOOLEAN NOT NULL DEFAULT FALSE,
  connected BOOLEAN NOT NULL DEFAULT FALSE,
  session_token_hash CHAR(64),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS room_seats_room_idx ON room_seats(room_code);
CREATE TABLE IF NOT EXISTS match_history (
  id BIGSERIAL PRIMARY KEY,
  room_code VARCHAR(8) NOT NULL,
  winner VARCHAR(16) NOT NULL,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  history JSONB NOT NULL
);
CREATE INDEX IF NOT EXISTS match_history_room_idx ON match_history(room_code, completed_at DESC);
