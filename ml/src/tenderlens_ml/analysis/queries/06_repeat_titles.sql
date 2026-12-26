-- When an Assam buyer publishes the same title again, how did the earlier tender end?
WITH ordered AS (
    SELECT
        published_at,
        lag(published_at) OVER same_title AS earlier_published_at,
        lag(status) OVER same_title AS earlier_status
    FROM assam
    WHERE fiscal_year <= 2020
    WINDOW same_title AS (PARTITION BY buyer_chain, lower(title) ORDER BY published_at, tender_id)
)
SELECT
    coalesce(earlier_status, 'not recorded') AS earlier_status,
    count(*) AS repeats,
    round(100.0 * count(*) / sum(count(*)) OVER (), 1) AS share_pct,
    round(median(date_diff('day', earlier_published_at, published_at)), 0) AS median_days_apart
FROM ordered
WHERE earlier_published_at IS NOT NULL
GROUP BY earlier_status
ORDER BY repeats DESC;
