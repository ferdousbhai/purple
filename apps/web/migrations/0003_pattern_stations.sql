ALTER TABLE shared_patterns
  ADD COLUMN station TEXT CHECK (
    station IS NULL OR station IN ('focus', 'lofi', 'ambient', 'piano', 'energy', 'arcade')
  );

CREATE INDEX shared_patterns_station_fresh
  ON shared_patterns (station, created_at DESC, id DESC)
  WHERE hidden = 0 AND station IS NOT NULL;

CREATE INDEX shared_patterns_station_top
  ON shared_patterns (station, score DESC, likes DESC, created_at DESC, id DESC)
  WHERE hidden = 0 AND station IS NOT NULL;
