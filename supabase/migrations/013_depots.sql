-- The depots a check can be done at. The phone lists them in the business's order
-- (src/lib/depots.ts); the office can add more in Lists, Sites.
insert into sites (name) values ('Dukinfield'), ('Bredbury'), ('Hyde'), ('Haydock'), ('Atherton'), ('Birkenhead')
on conflict (name) do nothing;
