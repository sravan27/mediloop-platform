-- Guardrail: reject plaintext / malformed password values in auth.users.password_hash.
-- We intentionally add NOT VALID so existing bad historical rows do not block migration.
-- New INSERT/UPDATE writes are still checked immediately.

ALTER TABLE auth.users
  ADD CONSTRAINT auth_users_password_hash_bcrypt_chk
  CHECK (
    password_hash ~ '^\$(2a|2b|2y)\$[0-9]{2}\$[./A-Za-z0-9]{53}$'
  ) NOT VALID;
