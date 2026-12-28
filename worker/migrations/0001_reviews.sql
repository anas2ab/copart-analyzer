-- Usage counters only. No photos, listings or findings are ever stored.
CREATE TABLE reviews (
  id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL, -- milliseconds since 1970
  address TEXT -- cleared after 24 hours
);
CREATE INDEX reviews_at ON reviews (at);
