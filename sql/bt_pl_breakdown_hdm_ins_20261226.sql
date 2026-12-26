-- 2026-12-26 業務委託費（HDM保険料分）＝車両リストから自動の行にも「内訳」を書けるようにする（オーナー「ここの内訳を追加できるように」）
-- 変えるのは内訳の関数（bt_fin_set_manual_breakdown）の科目の一覧だけ。金額の関数 bt_fin_set_manual には足さない＝この行の金額は自動のまま、手で変えられない。
-- 戻し方：下の replace の2つの文字列を入れ替えて実行。
do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.bt_fin_set_manual_breakdown(text,text,text,jsonb)'::regprocedure);
  if position('業務委託費（HDM保険料分）' in d) = 0 then
    n := replace(d, '''業務委託費（外部）'',', '''業務委託費（外部）'',''業務委託費（HDM保険料分）'',');
    if n = d then raise exception 'account list not found'; end if;
    execute n;
  end if;
end $$;
