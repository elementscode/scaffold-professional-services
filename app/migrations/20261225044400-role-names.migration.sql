-- The scaffold's role names, created here so they exist before the first request.
-- app/shared/access.ts names the roles each part of the app requires.
-- The demo migration, which is applied first in development, adds the same four names, and those rows are kept.

insert into auth.roles (name) values ('client'), ('finance'), ('owner'), ('staff') on conflict (name) do nothing;
