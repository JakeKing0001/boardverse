-- Passwords live in Supabase Auth. The hashes left from the previous sign-in
-- system are not used by anything: an old profile without an account is linked
-- again when its owner signs up with the same email.
alter table public.users drop column if exists password;
