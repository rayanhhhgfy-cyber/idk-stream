// ╔══════════════════════════════════════════════════════════════════════╗
// ║                     🔍  SEARCH PAGE  🔍                            ║
// ║                                                                    ║
// ║  This page lets users search for movies and TV shows by typing    ║
// ║  keywords into a search box. Results appear as a grid of cards.   ║
// ║                                                                    ║
// ║  HOW IT WORKS:                                                     ║
// ║    1. User types something (e.g., "Batman")                       ║
// ║    2. After 400ms of not typing (debounce), we search TMDB        ║
// ║    3. Results are filtered to only movies and TV shows             ║
// ║    4. Results appear as MovieCard components in a grid             ║
// ║                                                                    ║
// ║  DEBOUNCING:                                                       ║
// ║    We don't search on EVERY keystroke (that would be too many     ║
// ║    requests). Instead, we wait 400ms after the user STOPS typing. ║
// ║    It's like waiting for someone to finish their sentence before   ║
// ║    responding, instead of interrupting after every word.           ║
// ║                                                                    ║
// ║  SUSPENSE:                                                         ║
// ║    The page uses React Suspense because useSearchParams() needs   ║
// ║    a Suspense boundary (Next.js requirement for streaming).       ║
// ║    We split the page into two components:                          ║
// ║      - SearchPage: the wrapper with Suspense                      ║
// ║      - SearchContent: the actual content with useSearchParams     ║
// ╚══════════════════════════════════════════════════════════════════════╝

// "use client" — runs in browser (search input, state, URL params)
"use client";

// ── IMPORTS ──
import { useState, useEffect, useRef, Suspense } from 'react';

// useSearchParams: reads URL query parameters (the "?q=batman" part)
import { useSearchParams } from 'next/navigation';

// Our TMDB search function
import { fetchSearch } from '@/lib/tmdb';

// The card component for displaying individual results
import MovieCard from '@/components/MovieCard';

// Icons for the search page
import { Search as SearchIcon, X, Film } from 'lucide-react';


// ──────────────────────────────────────────────────────────────────────
// SEARCH CONTENT — The actual search UI (separated for Suspense)
// ──────────────────────────────────────────────────────────────────────
function SearchContent() {

  // ── Read the URL query parameter ──
  // If the URL is "/search?q=batman", this gives us "batman".
  // This lets users share search result links with friends.
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get('q') || '';

  // ── STATE ──
  // What the user has typed in the search box.
  const [query, setQuery] = useState(initialQuery);

  // The search results from TMDB (array of movie/show objects).
  const [results, setResults] = useState([]);

  // Are we currently waiting for search results?
  const [loading, setLoading] = useState(false);

  // Did the search fail after all retries? (Distinct from "no matches":
  // a failed search shows "temporarily unavailable", not "No results found".)
  const [searchError, setSearchError] = useState(false);

  // Bumps when the user taps "Try again" — re-runs the search effect
  // for the same query (the effect only re-runs when its deps change).
  const [retryCount, setRetryCount] = useState(0);

  // Guards against stale runs: retries stretch a search out, so a newer
  // query (or a "Try again" tap) must not be overwritten by an older run.
  const searchRunRef = useRef(0);
  const retryTimerRef = useRef(null);


  // ── EFFECT: Search TMDB when the query changes ──
  // Uses debouncing: waits 400ms after the user stops typing
  // before sending the request. This prevents hammering TMDB
  // with a request for every single keystroke.
  useEffect(() => {
    // If the search box is empty, clear results and stop.
    if (!query.trim()) {
      setResults([]);
      setSearchError(false);
      return;
    }

    // This run's id — older runs stop touching state once a newer
    // search (or a "Try again" tap) starts.
    const runId = ++searchRunRef.current;

    // The search function — fetches results from TMDB, retrying a
    // failed /api/search call up to 3 times with backoff (~500ms, ~1s)
    // before giving up. A transient failure (cold start, network
    // hiccup) must not masquerade as "No results found".
    const search = async () => {
      setLoading(true);
      setSearchError(false);
      try {
        let lastErr = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          if (attempt > 0) {
            await new Promise((resolve) => {
              retryTimerRef.current = setTimeout(resolve, attempt === 1 ? 500 : 1000);
            });
            if (searchRunRef.current !== runId) return;
          }
          try {
            const data = await fetchSearch(query);
            if (searchRunRef.current !== runId) return;
            const filtered = (data.results || [])
              .filter(item => item.media_type === 'movie' || item.media_type === 'tv')
              .slice(0, 24);
            setResults(filtered);
            setSearchError(false);
            return;
          } catch (err) {
            lastErr = err;
            console.error(`Search error (attempt ${attempt + 1}/3):`, err);
          }
        }
        if (searchRunRef.current !== runId) return;
        console.error('Search failed after 3 attempts:', lastErr);
        setResults([]);
        setSearchError(true);
      } finally {
        // Only the current run may clear the spinner — a stale run
        // returning early must not hide the new run's loading state.
        if (searchRunRef.current === runId) setLoading(false);
      }
    };

    // Set up the debounce timer: wait 400ms before searching.
    const debounce = setTimeout(search, 400);

    // Cleanup: cancel the timer (and any pending retry wait) if the
    // query changes again before the 400ms is up.
    return () => {
      clearTimeout(debounce);
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, [query, retryCount]); // Re-run whenever the query changes or "Try again" is tapped.


  // ── EFFECT: Sync with URL query parameter ──
  // If the user navigates to /search?q=something, update the
  // search box to show that query.
  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery);
    }
  }, [initialQuery]);


  // ════════════════════════════════════════════════════════════════════
  //                      🖥️ RENDER (DISPLAY)
  // ════════════════════════════════════════════════════════════════════
  return (
    <div className="animate-fade-in" style={{ maxWidth: '1200px', margin: '0 auto', padding: '0 24px' }}>

      {/* ── Page Title ── */}
      <h1 style={{
        fontSize: 'clamp(2rem, 4vw, 3rem)',
        fontWeight: 900,
        color: 'white',
        letterSpacing: '-1px',
        marginBottom: '32px',
      }}>
        Search
      </h1>

      {/* ── Search Input Box ──
          A styled text input with a search icon on the left
          and a clear (X) button on the right.
          The input has focus effects (red border + glow). */}
      <div style={{ position: 'relative', marginBottom: '48px' }}>
        {/* Magnifying glass icon (left side of input) */}
        <SearchIcon style={{
          position: 'absolute',
          left: '20px',
          top: '50%',
          transform: 'translateY(-50%)',
          width: 22, height: 22,
          color: '#555',
          pointerEvents: 'none', // Clicks pass through to the input
        }} />

        {/* The actual text input field */}
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search movies, TV shows..."
          autoFocus  // Automatically focus the input when page loads
          style={{
            width: '100%',
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '16px',
            padding: '18px 50px 18px 56px', // Extra padding for icons
            color: 'white',
            fontSize: '1.1rem',
            outline: 'none',
            transition: 'border-color 0.3s, box-shadow 0.3s',
          }}
          // Focus effect: red border + subtle red glow
          onFocus={(e) => {
            e.target.style.borderColor = 'rgba(229,9,20,0.5)';
            e.target.style.boxShadow = '0 0 20px rgba(229,9,20,0.1)';
          }}
          // Blur effect: back to default border
          onBlur={(e) => {
            e.target.style.borderColor = 'rgba(255,255,255,0.1)';
            e.target.style.boxShadow = 'none';
          }}
        />

        {/* Clear (X) button — only shown when there's text in the input */}
        {query && (
          <button
            onClick={() => setQuery('')}
            style={{
              position: 'absolute',
              right: '16px',
              top: '50%',
              transform: 'translateY(-50%)',
              background: 'rgba(255,255,255,0.1)',
              border: 'none',
              borderRadius: '50%',
              width: '28px', height: '28px',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer',
              color: '#888',
            }}
          >
            <X style={{ width: 14, height: 14 }} />
          </button>
        )}
      </div>

      {/* ── Loading State ──
          Shows a spinning circle while waiting for results. */}
      {loading && (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '60px 0' }}>
          <div style={{
            width: '36px', height: '36px',
            border: '3px solid rgba(229,9,20,0.2)',
            borderTopColor: '#e50914',
            borderRadius: '50%',
            animation: 'spin 0.8s linear infinite',
          }} />
          <style jsx>{` @keyframes spin { to { transform: rotate(360deg); } } `}</style>
        </div>
      )}

      {/* ── Search Results Grid ──
          Shows the results in a responsive grid of MovieCards.
          "auto-fill" creates as many columns as will fit.
          data-search-results marks OUR OWN rendered content: the redirect
          blocker (RedirectBlocker.js) must never remove anything inside
          this container, no matter what its inline styles look like. */}
      {!loading && results.length > 0 && (
        <div data-search-results className="animate-fade-in">
          {/* Results count text */}
          <p style={{ color: '#666', fontSize: '0.9rem', marginBottom: '24px' }}>
            Found <span style={{ color: 'white', fontWeight: 600 }}>{results.length}</span> results for "<span style={{ color: '#e50914' }}>{query}</span>"
          </p>

          {/* Grid of movie/show cards */}
          <div className="stagger-children" style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
            gap: '20px',
          }}>
            {results.map((item) => (
              <MovieCard
                key={item.id}
                movie={item}
                type={item.media_type || 'movie'}
              />
            ))}
          </div>
        </div>
      )}

      {/* ── Empty State: No query entered yet ──
          Shows a friendly icon and message when the search box is empty. */}
      {!loading && !query && (
        <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '80px 20px', textAlign: 'center' }}>
          <div style={{ width: '80px', height: '80px', borderRadius: '50%', background: 'rgba(229,9,20,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '24px' }}>
            <Film style={{ width: 36, height: 36, color: '#e50914' }} />
          </div>
          <h2 style={{ color: 'white', fontSize: '1.3rem', fontWeight: 700, marginBottom: '8px' }}>Discover something new</h2>
          <p style={{ color: '#555', fontSize: '0.95rem', maxWidth: '400px' }}>Search for your favorite movies and TV shows across our entire catalog.</p>
        </div>
      )}

      {/* ── Empty State: No results found ──
          Shows when the user searched but nothing matched. */}
      {!loading && query && results.length === 0 && !searchError && (
        <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '80px 20px', textAlign: 'center' }}>
          <div style={{ width: '80px', height: '80px', borderRadius: '50%', background: 'rgba(255,255,255,0.04)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '24px' }}>
            <SearchIcon style={{ width: 36, height: 36, color: '#333' }} />
          </div>
          <h2 style={{ color: 'white', fontSize: '1.3rem', fontWeight: 700, marginBottom: '8px' }}>No results found</h2>
          <p style={{ color: '#555', fontSize: '0.95rem' }}>Try searching with different keywords.</p>
        </div>
      )}

      {/* ── Error State: search failed after retries ──
          Distinct from "No results found": the request itself failed,
          so we say so and offer a retry instead of pretending
          nothing matched. */}
      {!loading && query && searchError && (
        <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '80px 20px', textAlign: 'center' }}>
          <div style={{ width: '80px', height: '80px', borderRadius: '50%', background: 'rgba(229,9,20,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '24px' }}>
            <SearchIcon style={{ width: 36, height: 36, color: '#e50914' }} />
          </div>
          <h2 style={{ color: 'white', fontSize: '1.3rem', fontWeight: 700, marginBottom: '8px' }}>Search is temporarily unavailable</h2>
          <p style={{ color: '#555', fontSize: '0.95rem', marginBottom: '24px' }}>Something went wrong while searching. Please try again.</p>
          <button
            onClick={() => setRetryCount((c) => c + 1)}
            className="btn-lift"
            style={{ background: '#e50914', border: 'none', borderRadius: '999px', padding: '12px 28px', color: 'white', fontSize: '1rem', fontWeight: 700, cursor: 'pointer' }}
          >
            Try again
          </button>
        </div>
      )}
    </div>
  );
}


// ──────────────────────────────────────────────────────────────────────
// SEARCH PAGE — The main export wrapped in Suspense
// ──────────────────────────────────────────────────────────────────────
// Next.js requires a Suspense boundary around components that use
// useSearchParams(). Without it, the page would fail to build.
//
// The "fallback" is what's shown while SearchContent is loading
// (a spinning circle in this case).
export default function SearchPage() {
  return (
    <div style={{ background: '#0a0a0a', minHeight: '100vh', paddingTop: '100px', paddingBottom: '80px' }}>
      <Suspense fallback={
        <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '100px' }}>
          <div style={{ width: '36px', height: '36px', border: '3px solid rgba(229,9,20,0.2)', borderTopColor: '#e50914', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
        </div>
      }>
        <SearchContent />
      </Suspense>
    </div>
  );
}
