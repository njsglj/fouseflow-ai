alter table public.courses
  add column external_url text,
  add constraint courses_external_url_https
    check (external_url is null or (
      char_length(external_url) <= 2048
      and external_url ~ '^https://[A-Za-z0-9.-]+(:[0-9]+)?(/[[:graph:]]*)?$'
    )),
  add constraint courses_external_url_unique unique (external_url);
