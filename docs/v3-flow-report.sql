-- Private SQL Editor only. Replace both placeholders with different full SHA256 hex values.
-- Default: last 30 completed JST days. Both bounds inclusive.
with cfg as (
  select (statement_timestamp() at time zone 'Asia/Tokyo')::date - 30 as lo,
         (statement_timestamp() at time zone 'Asia/Tokyo')::date - 1 as hi,
         lower('__PC_HASH__') as pc, lower('__PHONE_HASH__') as phone
), eligible as (
  select lo, hi, started_on, source, article, reached
  from public.v3_flows cross join cfg
  where started_on between lo and hi
    and pc ~ '^[0-9a-f]{64}$' and phone ~ '^[0-9a-f]{64}$' and pc <> phone
    and encode(sha256(convert_to(visitor_id::text,'UTF8')),'hex') not in (pc, phone)
)
select case when grouping(started_on)=1 then '期間' else '日別' end as "区分",
       coalesce(started_on,lo) as "開始", coalesce(started_on,hi) as "終了",
       case source when 'note' then 'note' when 'google' then 'Google検索推定'
         when 'sns' then 'SNS' when 'other' then 'その他' else '直接／不明' end as "流入元",
       case when grouping(article)=1 then '媒体計' else coalesce(article,'記事不明') end as "記事",
       count(*) as "訪問数", count(*) filter (where reached) as "金運到達数",
       round(100.0 * count(*) filter (where reached) / count(*), 1) as "到達率％"
from eligible
group by lo, hi, source, rollup(started_on), rollup(article)
order by grouping(started_on) desc, started_on desc, source, grouping(article) desc, article;
