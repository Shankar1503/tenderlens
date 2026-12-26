-- Do shorter bidding windows go with fewer bids in Assam?
WITH quartiles AS (
    SELECT
        bidding_window_days,
        bid_count,
        ntile(4) OVER (ORDER BY bidding_window_days, tender_id) AS quartile
    FROM assam
    WHERE bid_count > 0 AND bidding_window_days IS NOT NULL AND fiscal_year <= 2020
)
SELECT
    quartile,
    round(min(bidding_window_days), 1) AS shortest_days,
    round(max(bidding_window_days), 1) AS longest_days,
    count(*) AS tenders_with_bids,
    round(100.0 * avg(CASE WHEN bid_count = 1 THEN 1 ELSE 0 END), 1) AS single_bid_pct
FROM quartiles
GROUP BY quartile
ORDER BY quartile;
