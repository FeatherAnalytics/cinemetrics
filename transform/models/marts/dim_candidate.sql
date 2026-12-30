-- One row per candidate film (recommendation pool, not yet watched/rated).
-- Mirrors dim_film schema for uniform feature encoding.
with franchise_rules as (
    select * from {{ franchise_mapping() }}
)

select
    c.tmdb_id,
    imdb_id,
    -- Was hardcoded to '' because the seed carried no title, which shipped every
    -- recommendation with a runtime, a genre and a working Letterboxd link but no
    -- name. scripts/backfill_candidate_titles.py filled the column in.
    title,
    year(release_date) as release_year,
    runtime_min,
    genres,
    keywords,
    budget,
    revenue,
    c.director,
    actors,
    metascore,
    rt_rating,
    imdb_rating,
    imdb_votes,
    box_office,
    production_countries,
    rated,
    original_language,
    -- Same precedence as dim_film, so both sides name a franchise alike.
    coalesce(ff.franchise, fc.franchise, fd.franchise, c.collection) as collection,
    poster_path,
    source
from {{ ref('stg_candidate_enrichment') }} c
left join franchise_rules ff on c.tmdb_id = ff.tmdb_id
left join franchise_rules fc on c.collection = fc.collection_name
left join franchise_rules fd on contains(coalesce(c.director, ''), fd.director)
where not exists (
    select 1 from {{ ref('dim_film') }} f where f.tmdb_id = c.tmdb_id
)
  -- Films only. A TMDB movie record occasionally carries an imdb_id that
  -- points at a series, and OMDb then answers for the series. Type is the
  -- only evidence; TV ratings and the "TV Movie" genre are films and stay.
  and coalesce(c.omdb_status, '') <> 'not_a_film'
  -- Features only, matching stg_film_log. The genre decides only when no runtime is known.
  and not coalesce(c.runtime_min <= 40, c.genres like '%Short%', false)
