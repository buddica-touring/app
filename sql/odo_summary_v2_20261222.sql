-- 2026-12-22 v2: 打ち間違い（桁違い・減っている点）に強くする。日付順で「減らない並び」を一番長く取れる点だけで最新kmと月平均を出す
create or replace function private.odo_summary(p_rows jsonb)
returns table(km integer, d date, kpm integer) language plpgsql immutable as $$
declare ds date[]; ks int[]; n int; L int[]; P int[]; best int := 0; i int; j int; sel int[] := '{}'; li int; ei int; span int;
begin
  select array_agg(x.dd order by x.dd, x.kk), array_agg(x.kk order by x.dd, x.kk) into ds, ks
    from (select (e->>'d')::date dd, (e->>'km')::int kk from jsonb_array_elements(p_rows) e where (e->>'km')::int > 0 and (e->>'d') is not null) x;
  n := coalesce(array_length(ds,1),0);
  if n = 0 then km:=null; d:=null; kpm:=null; return next; return; end if;
  L := array_fill(1, array[n]); P := array_fill(0, array[n]);
  for i in 1..n loop
    for j in 1..i-1 loop
      if ds[j] < ds[i] and ks[j] <= ks[i] and ks[i] - ks[j] <= greatest(5000, 1000 * (ds[i] - ds[j])) and L[j] + 1 > L[i] then L[i] := L[j] + 1; P[i] := j; end if;
    end loop;
    if best = 0 or L[i] > L[best] or (L[i] = L[best] and ds[i] >= ds[best]) then best := i; end if;
  end loop;
  i := best; while i > 0 loop sel := i || sel; i := P[i]; end loop;
  li := sel[array_length(sel,1)];
  ei := null;
  foreach j in array sel loop if ds[j] >= ds[li] - 90 then ei := j; exit; end if; end loop;
  if ds[li] - ds[ei] < 14 then foreach j in array sel loop if ds[j] >= ds[li] - 365 then ei := j; exit; end if; end loop; end if;
  span := ds[li] - ds[ei];
  km := ks[li]; d := ds[li]; kpm := case when span >= 14 and ks[li] > ks[ei] then round((ks[li] - ks[ei]) * 30.0 / span)::int end;
  return next;
end $$;
-- store_odo_points（main）/ bt_odo_points（高松）: 進行管理「車両リスト」の走行距離表用（ログイン中スタッフだけ）。本番適用済み 2026-12-22
