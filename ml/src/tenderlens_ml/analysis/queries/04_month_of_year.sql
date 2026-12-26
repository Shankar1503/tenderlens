-- Are Assam tenders bunched into particular months of the fiscal year?
WITH monthly AS (
    SELECT month(published_at) AS calendar_month, count(*) AS tenders
    FROM assam
    WHERE fiscal_year BETWEEN 2017 AND 2020
    GROUP BY calendar_month
)
SELECT
    calendar_month,
    tenders,
    round(100.0 * tenders / sum(tenders) OVER (), 1) AS share_pct,
    rank() OVER (ORDER BY tenders DESC) AS busiest_rank
FROM monthly
ORDER BY (calendar_month + 8) % 12;
