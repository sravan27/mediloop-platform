-- Migration 052: Prevent silent role changes on auth.users.
--
-- Only superadmin-level flows (admin panel, migration scripts) should ever
-- change a user's role. This trigger RAISES if a statement attempts to change
-- `role` or `role_id` without first setting:
--
--   SET LOCAL mediloop.allow_role_change = 'true';
--
-- The superadmin route in superadminPlatform.ts must SET LOCAL before its
-- UPDATE, and migration scripts can do the same.  All other code paths
-- (profile PATCH, password change, avatar upload, etc.) never touch role
-- and are unaffected.

CREATE OR REPLACE FUNCTION auth.guard_role_change()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.role IS DISTINCT FROM NEW.role
     OR OLD.role_id IS DISTINCT FROM NEW.role_id THEN
    IF current_setting('mediloop.allow_role_change', true) IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION
        'Role changes on auth.users are blocked. Set LOCAL mediloop.allow_role_change = ''true'' in a transaction to override. user_id=%, old_role=%, new_role=%',
        OLD.id, OLD.role, NEW.role;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_guard_role_change ON auth.users;

CREATE TRIGGER trg_guard_role_change
  BEFORE UPDATE ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION auth.guard_role_change();
