
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  createClient,
  type Session,
} from '@supabase/supabase-js';

import {
  LayoutDashboard,
  Music2,
  Trophy,
  Target,
  LogOut,
  Plus,
  RefreshCw,
} from 'lucide-react';

import Rankings from './Rankings';
import './style.css';

const url = import.meta.env.VITE_SUPABASE_URL as
  | string
  | undefined;

const key = import.meta.env.VITE_SUPABASE_ANON_KEY as
  | string
  | undefined;

const db = url && key ? createClient(url, key) : null;

type Video = {
  id: string;
  title: string;
  youtube_id: string;
  published_at: string | null;
  artist_name: string | null;
  latest_views: number;
};

type TabName =
  | 'Dashboard'
  | 'Music Library'
  | 'Rankings'
  | 'View Goals';

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const [tab, setTab] = useState<TabName>('Dashboard');

  const [videos, setVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(false);

  const [title, setTitle] = useState('');
  const [videoId, setVideoId] = useState('');
  const [artist, setArtist] = useState('');
  const [views, setViews] = useState('');

  // ==========================================
  // Authentication
  // ==========================================

  useEffect(() => {
    if (!db) {
      setReady(true);
      return;
    }

    db.auth.getSession().then(({ data, error: authError }) => {
      if (authError) {
        setError(authError.message);
      }

      setSession(data.session);
      setReady(true);
    });

    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  // ==========================================
  // Load Music Library / Dashboard
  // ==========================================

  async function refresh() {
    if (!db || !session) return;

    setLoading(true);
    setError('');

    try {
      const { data, error: queryError } = await db
        .from('video_overview')
        .select('*')
        .order('latest_views', { ascending: false })
        .limit(500);

      if (queryError) {
        setError(queryError.message);
        return;
      }

      setVideos((data || []) as Video[]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load videos'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (session) {
      void refresh();
    } else {
      setVideos([]);
    }
  }, [session?.user.id]);

  // ==========================================
  // Login
  // ==========================================

  async function login(e: React.FormEvent) {
    e.preventDefault();

    if (!db) return;

    setError('');

    const result = await db.auth.signInWithPassword({
      email,
      password,
    });

    if (result.error) {
      setError(result.error.message);
    }
  }

  // ==========================================
  // Add Music Video
  // ==========================================

  async function add(e: React.FormEvent) {
    e.preventDefault();

    if (!db) return;

    setError('');

    const { error: addError } = await db.rpc(
      'add_music_video',
      {
        p_title: title,
        p_youtube_id: videoId,
        p_artist_name: artist || null,
        p_views: views ? Number(views) : null,
      }
    );

    if (addError) {
      setError(addError.message);
      return;
    }

    setTitle('');
    setVideoId('');
    setArtist('');
    setViews('');

    await refresh();
  }

  // ==========================================
  // Configuration Check
  // ==========================================

  if (!db) {
    return (
      <div className="center">
        <h1>TPOP Analytics</h1>
        <p>
          ตั้งค่า VITE_SUPABASE_URL และ
          VITE_SUPABASE_ANON_KEY ในไฟล์ .env
          ก่อนเริ่มใช้งาน
        </p>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="center">
        กำลังโหลด...
      </div>
    );
  }

  // ==========================================
  // Login Screen
  // ==========================================

  if (!session) {
    return (
      <div className="center">
        <form className="login" onSubmit={login}>
          <div className="brand">
            <Music2 />
            TPOP Analytics
          </div>

          <h2>เข้าสู่ระบบ</h2>
          <p>พื้นที่จัดการสถิติ T-POP ส่วนตัว</p>

          <label>
            อีเมล
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>

          <label>
            รหัสผ่าน
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>

          <button type="submit">
            เข้าสู่ระบบ
          </button>

          {error && (
            <p className="error">{error}</p>
          )}
        </form>
      </div>
    );
  }

  // ==========================================
  // Navigation
  // ==========================================

  const menus = [
    ['Dashboard', LayoutDashboard],
    ['Music Library', Music2],
    ['Rankings', Trophy],
    ['View Goals', Target],
  ] as const;

  return (
    <div className="shell">

      {/* Sidebar */}
      <aside>
        <div className="brand">
          <Music2 />
          TPOP Analytics
        </div>

        <div className="hint">
          PRIVATE WORKSPACE
        </div>

        <nav>
          {menus.map(([name, Icon]) => (
            <button
              key={name}
              className={tab === name ? 'active' : ''}
              onClick={() => {
                setTab(name);
                setError('');
              }}
            >
              <Icon size={18} />
              {name}
            </button>
          ))}
        </nav>

        <button
          className="signout"
          onClick={() => {
            void db.auth.signOut();
          }}
        >
          <LogOut size={18} />
          ออกจากระบบ
        </button>
      </aside>

      {/* Main Content */}
      <main>

        {/* Hide original header on Rankings */}
        {tab !== 'Rankings' && (
          <header>
            <div>
              <h1>{tab}</h1>
              <p>ข้อมูลของพื้นที่ทำงานส่วนตัว</p>
            </div>

            <button
              className="secondary"
              onClick={() => void refresh()}
              disabled={loading}
            >
              <RefreshCw size={16} />
              รีเฟรช
            </button>
          </header>
        )}

        {error && (
          <p className="error">{error}</p>
        )}

        {/* ===================================
            Dashboard
        =================================== */}

        {tab === 'Dashboard' && (
          <>
            <div className="stats">

              <article>
                <span>วิดีโอทั้งหมด</span>
                <strong>
                  {videos.length.toLocaleString()}
                </strong>
              </article>

              <article>
                <span>ยอดวิวรวมล่าสุด</span>
                <strong>
                  {videos
                    .reduce(
                      (sum, video) =>
                        sum + Number(video.latest_views || 0),
                      0
                    )
                    .toLocaleString()}
                </strong>
              </article>

              <article>
                <span>อันดับสูงสุด</span>
                <strong>
                  {videos[0]?.artist_name || '—'}
                </strong>
              </article>

            </div>

            <h2>วิดีโอยอดนิยม</h2>

            <VideoTable
              videos={videos.slice(0, 10)}
              loading={loading}
            />
          </>
        )}

        {/* ===================================
            Music Library
        =================================== */}

        {tab === 'Music Library' && (
          <>
            <form className="add" onSubmit={add}>
              <h2>
                <Plus size={19} />
                เพิ่มวิดีโอ
              </h2>

              <div className="fields">
                <input
                  placeholder="ชื่อเพลง / ชื่อวิดีโอ"
                  required
                  value={title}
                  onChange={(e) =>
                    setTitle(e.target.value)
                  }
                />

                <input
                  placeholder="ชื่อศิลปิน"
                  value={artist}
                  onChange={(e) =>
                    setArtist(e.target.value)
                  }
                />

                <input
                  placeholder="YouTube Video ID"
                  required
                  value={videoId}
                  onChange={(e) =>
                    setVideoId(e.target.value)
                  }
                />

                <input
                  type="number"
                  min="0"
                  placeholder="ยอดวิวเริ่มต้น"
                  value={views}
                  onChange={(e) =>
                    setViews(e.target.value)
                  }
                />
              </div>

              <button type="submit">
                บันทึกวิดีโอ
              </button>
            </form>

            <h2>รายการวิดีโอ</h2>

            <VideoTable
              videos={videos}
              loading={loading}
            />
          </>
        )}

        {/* ===================================
            Rankings - Dark Music Dashboard
        =================================== */}

        {tab === 'Rankings' && (
          <Rankings supabase={db} />
        )}

        {/* ===================================
            View Goals
        =================================== */}

        {tab === 'View Goals' && (
          <section className="empty">
            <Target size={36} />

            <h2>View Goals</h2>

            <p>
              โครงสร้างฐานข้อมูลสำหรับเป้าหมายพร้อมแล้ว
              ส่วนหน้าจอเพิ่มและติดตามเป้าหมาย
              จะพัฒนาในระยะถัดไป
            </p>
          </section>
        )}

      </main>
    </div>
  );
}

// ============================================
// Reusable Video Table
// ============================================

function VideoTable({
  videos,
  loading,
}: {
  videos: Video[];
  loading: boolean;
}) {
  return (
    <div className="tablewrap">
      <table>
        <thead>
          <tr>
            <th>อันดับ</th>
            <th>วิดีโอ</th>
            <th>ศิลปิน</th>
            <th>ยอดวิวล่าสุด</th>
            <th>YouTube</th>
          </tr>
        </thead>

        <tbody>
          {videos.map((video, index) => (
            <tr key={video.id}>
              <td>{index + 1}</td>
              <td>{video.title}</td>
              <td>{video.artist_name || '—'}</td>

              <td>
                {Number(
                  video.latest_views || 0
                ).toLocaleString()}
              </td>

              <td>
                <a
                  href={
                    'https://www.youtube.com/watch?v=' +
                    encodeURIComponent(video.youtube_id)
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  เปิดวิดีโอ
                </a>
              </td>
            </tr>
          ))}

          {!videos.length && (
            <tr>
              <td colSpan={5}>
                {loading
                  ? 'กำลังโหลด...'
                  : 'ยังไม่มีข้อมูล — เพิ่มวิดีโอหรือทำการนำเข้าข้อมูลก่อน'}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

// ============================================
// React Entry Point
// ============================================

createRoot(
  document.getElementById('root')!
).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
