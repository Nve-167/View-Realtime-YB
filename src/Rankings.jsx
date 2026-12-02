
import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Search,
  RefreshCw,
  Music2,
  Trophy,
  TrendingUp,
  Radio,
  ExternalLink,
} from "lucide-react";

import "./Rankings.css";

// ==========================================
// FORMAT HELPERS
// ==========================================

const number = (value) => {
  if (value == null) return "—";

  const n = Number(value);
  return Number.isFinite(n)
    ? n.toLocaleString("en-US")
    : "—";
};

const bangkokDate = (date) => {
  if (!date) return "—";

  const d = new Date(date);

  if (Number.isNaN(d.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(d);
};

const duration = (value) => {
  if (value == null || Number(value) < 0) {
    return "—";
  }

  const seconds = Number(value);
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  return [
    days ? `${days}d` : "",
    hours ? `${hours}h` : "",
    `${minutes}m`,
  ]
    .filter(Boolean)
    .join(" ");
};

const videoAge = (date) => {
  if (!date) return "—";

  const start = new Date(date);

  if (Number.isNaN(start.getTime())) {
    return "—";
  }

  const now = new Date();

  const getParts = (d) => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Bangkok",
      year: "numeric",
      month: "numeric",
      day: "numeric",
    }).formatToParts(d);

    const value = (type) =>
      Number(
        parts.find((part) => part.type === type)?.value
      );

    return {
      year: value("year"),
      month: value("month"),
      day: value("day"),
    };
  };

  const a = getParts(start);
  const b = getParts(now);

  const today = Date.UTC(
    b.year,
    b.month - 1,
    b.day
  );

  const published = Date.UTC(
    a.year,
    a.month - 1,
    a.day
  );

  if (published > today) return "0d";

  let months =
    (b.year - a.year) * 12 +
    (b.month - a.month);

  const addMonths = (parts, amount) => {
    const total =
      parts.year * 12 +
      parts.month - 1 +
      amount;

    const year = Math.floor(total / 12);
    const month = (total % 12) + 1;

    const maxDay = new Date(
      Date.UTC(year, month, 0)
    ).getUTCDate();

    return new Date(
      Date.UTC(
        year,
        month - 1,
        Math.min(parts.day, maxDay)
      )
    );
  };

  while (
    months > 0 &&
    addMonths(a, months).getTime() > today
  ) {
    months--;
  }

  const anchor = addMonths(a, months);

  const days = Math.floor(
    (today - anchor.getTime()) / 86400000
  );

  const years = Math.floor(months / 12);
  const restMonths = months % 12;

  return [
    years ? `${years}y` : "",
    restMonths ? `${restMonths}mo` : "",
    `${days}d`,
  ]
    .filter(Boolean)
    .join(" ");
};

// ==========================================
// RANKINGS COMPONENT
// ==========================================

export default function Rankings({ supabase }) {
  const [videos, setVideos] = useState([]);
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  // { videoId: { delta, sequence } }
  const [changedRows, setChangedRows] = useState({});

  // Keep previous values without extra renders.
  const previousViewsRef = useRef(null);

  // Prevent overlapping requests.
  const requestInProgressRef = useRef(false);

  // Animation cleanup timer.
  const animationTimerRef = useRef(null);

  // Incremented for each new change batch.
  const animationSequenceRef = useRef(0);

  // Prevent state updates after unmount.
  const mountedRef = useRef(false);

  // ==========================================
  // FETCH RANKINGS
  // ==========================================

  const loadRankings = async (initial = false) => {
    if (
      !supabase ||
      !mountedRef.current ||
      requestInProgressRef.current
    ) {
      return;
    }

    requestInProgressRef.current = true;

    if (!initial) {
      setRefreshing(true);
    }

    try {
      const { data, error: queryError } =
        await supabase
          .from("video_rankings")
          .select("*")
          .order("rank", { ascending: true });

      if (!mountedRef.current) return;

      if (queryError) {
        setError(queryError.message);
        return;
      }

      const nextVideos = data || [];
      const previousViews = previousViewsRef.current;

      const changes = {};

      // No animation on initial successful load.
      if (previousViews !== null) {
        for (const video of nextVideos) {
          const oldViews = previousViews.get(video.id);

          if (
            oldViews == null ||
            video.views == null
          ) {
            continue;
          }

          const newViews = Number(video.views);
          const delta = newViews - oldViews;

          if (
            Number.isFinite(delta) &&
            delta !== 0
          ) {
            changes[video.id] = delta;
          }
        }
      }

      // Update comparison baseline.
      previousViewsRef.current = new Map(
        nextVideos
          .filter((video) => video.views != null)
          .map((video) => [
            video.id,
            Number(video.views),
          ])
      );

      setVideos(nextVideos);
      setError("");

      // Cancel previous animation timer.
      if (animationTimerRef.current !== null) {
        clearTimeout(animationTimerRef.current);
        animationTimerRef.current = null;
      }

      const hasChanges =
        Object.keys(changes).length > 0;

      if (hasChanges) {
        animationSequenceRef.current += 1;

        const sequence =
          animationSequenceRef.current;

        const nextChangedRows = {};

        for (const [id, delta] of Object.entries(
          changes
        )) {
          nextChangedRows[id] = {
            delta,
            sequence,
          };
        }

        setChangedRows(nextChangedRows);

        animationTimerRef.current = setTimeout(() => {
          if (mountedRef.current) {
            setChangedRows({});
          }

          animationTimerRef.current = null;
        }, 3000);
      } else {
        setChangedRows({});
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to refresh rankings"
        );
      }
    } finally {
      requestInProgressRef.current = false;

      if (mountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  };

  // ==========================================
  // AUTO REFRESH EVERY 60 SECONDS
  // ==========================================

  useEffect(() => {
    mountedRef.current = true;

    void loadRankings(true);

    const refreshTimer = setInterval(() => {
      void loadRankings(false);
    }, 60000);

    return () => {
      mountedRef.current = false;

      clearInterval(refreshTimer);

      if (animationTimerRef.current !== null) {
        clearTimeout(animationTimerRef.current);
        animationTimerRef.current = null;
      }
    };
  }, [supabase]);

  // ==========================================
  // SEARCH
  // ==========================================

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    if (!keyword) return videos;

    return videos.filter((video) =>
      (video.title || "")
        .toLowerCase()
        .includes(keyword)
    );
  }, [videos, search]);

  // ==========================================
  // SUMMARY
  // ==========================================

  const totalViews = videos.reduce(
    (sum, video) =>
      sum + Number(video.views || 0),
    0
  );

  const milestones = videos.filter(
    (video) =>
      video.time_to_1m_seconds != null
  ).length;

  const lastSync = videos
    .map((video) => video.last_sync)
    .filter(Boolean)
    .sort()
    .at(-1);

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <div className="music-rankings">

      {/* PAGE HEADER */}

      <div className="mr-intro">
        <div>
          <div className="mr-eyebrow">
            <Music2 size={15} />
            TPOP ANALYTICS
          </div>

          <h2>Music Rankings</h2>

          <p>
            Real-time YouTube music performance
          </p>
        </div>

        <div className="mr-live">
          <Radio size={15} />
          AUTO SYNC · 1 MIN
        </div>
      </div>

      {/* SUMMARY CARDS */}

      <div className="mr-stats">

        <article className="mr-stat">
          <div className="mr-stat-icon">
            <Music2 size={21} />
          </div>

          <span>TOTAL VIDEOS</span>

          <strong>
            {number(videos.length)}
          </strong>

          <small>Tracks in library</small>
        </article>

        <article className="mr-stat">
          <div className="mr-stat-icon">
            <TrendingUp size={21} />
          </div>

          <span>TOTAL VIEWS</span>

          <strong>
            {number(totalViews)}
          </strong>

          <small>Latest synced views</small>
        </article>

        <article className="mr-stat">
          <div className="mr-stat-icon">
            <Trophy size={21} />
          </div>

          <span>1M MILESTONES</span>

          <strong>
            {number(milestones)}
          </strong>

          <small>Tracks with 1M records</small>
        </article>

      </div>

      {/* RANKINGS TABLE */}

      <section className="mr-panel">

        <div className="mr-panel-header">
          <div>
            <h3>Top Charts</h3>

            <p>
              Ranking all tracks by YouTube views
            </p>
          </div>

          <button
            type="button"
            className="mr-refresh"
            onClick={() => {
              void loadRankings(false);
            }}
            disabled={refreshing || loading}
          >
            <RefreshCw
              size={16}
              className={
                refreshing ? "mr-spin" : ""
              }
            />
            Refresh
          </button>
        </div>

        {/* SEARCH + SYNC STATUS */}

        <div className="mr-toolbar">

          <div className="mr-search">
            <Search size={18} />

            <input
              type="search"
              placeholder="Search YouTube titles..."
              value={search}
              onChange={(e) =>
                setSearch(e.target.value)
              }
            />
          </div>

          <div className="mr-sync-time">
            <span className="mr-dot" />

            {videos.length} tracks

            <span className="mr-separator">
              ·
            </span>

            Last sync: {bangkokDate(lastSync)}
          </div>

        </div>

        {error && (
          <p className="mr-error">
            {error}
          </p>
        )}

        {/* TABLE */}

        <div className="mr-table-scroll">
          <table className="mr-table">

            <thead>
              <tr>
                <th>RANK</th>
                <th>YOUTUBE TITLE</th>
                <th>VIEWS</th>
                <th>PUBLISHED AT</th>
                <th>FIRST DAY VIEWS</th>
                <th>TIME TO 1M</th>
                <th>VIDEO AGE</th>
              </tr>
            </thead>

            <tbody>
              {filtered.map((video) => {
                const change =
                  changedRows[video.id];

                const delta =
                  change?.delta ?? 0;

                const rowClass =
                  delta > 0
                    ? "mr-row-updated"
                    : delta < 0
                      ? "mr-row-decreased"
                      : "";

                return (
                  <tr
                    key={
                      `${video.id}-` +
                      `${change?.sequence ?? "idle"}`
                    }
                    className={rowClass}
                  >

                    {/* RANK */}

                    <td>
                      <span
                        className={
                          "mr-rank " +
                          (
                            Number(video.rank) <= 3
                              ? "mr-rank-top"
                              : ""
                          )
                        }
                      >
                        {Number(video.rank) <= 3 && (
                          <Trophy size={13} />
                        )}

                        #{video.rank}
                      </span>
                    </td>

                    {/* YOUTUBE TITLE */}

                    <td className="mr-title-cell">
                      <div className="mr-track">

                        <img
                          src={
                            "https://i.ytimg.com/vi/" +
                            encodeURIComponent(
                              video.youtube_id || ""
                            ) +
                            "/mqdefault.jpg"
                          }
                          alt=""
                          loading="lazy"
                        />

                        <a
                          href={
                            "https://www.youtube.com/watch?v=" +
                            encodeURIComponent(
                              video.youtube_id || ""
                            )
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <span>
                            {video.title}
                          </span>

                          <ExternalLink size={13} />
                        </a>

                      </div>
                    </td>

                    {/* VIEWS + LIVE CHANGE */}

                    <td className="mr-views">
                      <div>
                        {number(video.views)}
                      </div>

                      {delta > 0 && (
                        <small className="mr-view-delta mr-view-up">
                          +{number(delta)} views
                        </small>
                      )}

                      {delta < 0 && (
                        <small className="mr-view-delta mr-view-down">
                          {number(delta)} views
                        </small>
                      )}
                    </td>

                    {/* PUBLISHED AT */}

                    <td>
                      {bangkokDate(
                        video.published_at
                      )}
                    </td>

                    {/* FIRST DAY VIEWS */}

                    <td>
                      {number(
                        video.first_day_views
                      )}
                    </td>

                    {/* TIME TO 1M */}

                    <td>
                      <span className="mr-milestone">
                        {duration(
                          video.time_to_1m_seconds
                        )}
                      </span>
                    </td>

                    {/* VIDEO AGE */}

                    <td>
                      {videoAge(
                        video.published_at
                      )}
                    </td>

                  </tr>
                );
              })}

              {!filtered.length && (
                <tr>
                  <td
                    colSpan={7}
                    className="mr-empty"
                  >
                    {loading
                      ? "Loading rankings..."
                      : "No matching tracks found"}
                  </td>
                </tr>
              )}

            </tbody>
          </table>
        </div>

        {/* FOOTER */}

        <div className="mr-footer">
          <span>
            Showing {filtered.length} of{" "}
            {videos.length} tracks
          </span>

          <span>
            Data source: YouTube Analytics Sync
          </span>
        </div>

      </section>
    </div>
  );
}
