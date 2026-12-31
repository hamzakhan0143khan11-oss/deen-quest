import { useState, useEffect } from "react";
import "./App.css";
import { supabase } from "./supabaseClient";

const tasks = [
  { name: "Help Someone", icon: "❤️", points: 20 },
  { name: "Give Charity", icon: "🤲", points: 20 },
  { name: "Respect Parents", icon: "🏡", points: 15 },
  { name: "Daily Zikr", icon: "📿", points: 10 },
  { name: "Speak Kindly", icon: "🌿", points: 10 },
  { name: "Read Islamic Knowledge", icon: "📚", points: 15 },
];

const prayers = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];

const quranSurahs = [
  "Al-Fatiha", "Al-Baqarah", "Aal-e-Imran", "An-Nisa",
  "Al-Maidah", "Al-Anam", "Al-Araf", "Al-Anfal",
  "At-Tawbah", "Yunus", "Hud", "Yusuf", "Ar-Rad",
  "Ibrahim", "Al-Hijr", "An-Nahl", "Al-Isra",
  "Al-Kahf", "Maryam", "Ta-Ha",
];

function todayDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function App() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  const [authMode, setAuthMode] = useState("login");
  const [authName, setAuthName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [authLoading, setAuthLoading] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [authError, setAuthError] = useState("");

  const [loggedIn, setLoggedIn] = useState(false);
  const [progressReady, setProgressReady] = useState(false);
  const [saving, setSaving] = useState(false);

  const [done, setDone] = useState([]);
  const [prayersDone, setPrayersDone] = useState([]);
  const [quranDone, setQuranDone] = useState([]);

  const [userName, setUserName] = useState("Explorer");
  const [activePage, setActivePage] = useState("Home");

  const [isAdmin, setIsAdmin] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminUsers, setAdminUsers] = useState([]);
  const [userSearch, setUserSearch] = useState("");
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState("");

  // Check existing Supabase session
  useEffect(() => {
    let active = true;

    async function checkSession() {
      const { data, error } = await supabase.auth.getSession();

      if (!active) return;

      if (error) {
        setAuthError(error.message);
      }

      setUser(data?.session?.user ?? null);
      setAuthReady(true);
    }

    checkSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) {
        setUser(session?.user ?? null);
        setAuthReady(true);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  // Load user progress and check admin status
  useEffect(() => {
    let active = true;

    async function loadProgress() {
      if (!user) {
        setLoggedIn(false);
        setProgressReady(false);
        setIsAdmin(false);
        setAdminOpen(false);
        setAdminUsers([]);
        setDone([]);
        setPrayersDone([]);
        setQuranDone([]);
        setUserName("Explorer");
        return;
      }

      setLoggedIn(false);
      setProgressReady(false);
      setAuthError("");

      const metadataName =
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.email?.split("@")[0] ||
        "Explorer";

      setUserName(metadataName);

      const { data: adminData, error: adminCheckError } = await supabase
        .from("admin_users")
        .select("user_id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!active) return;

      setIsAdmin(!adminCheckError && !!adminData);

      const { data, error } = await supabase
        .from("user_progress")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();

      if (!active) return;

      if (error) {
        setAuthError("Progress load error: " + error.message);
        setProgressReady(true);
        setLoggedIn(true);
        return;
      }

      if (data) {
        setUserName(data.name || metadataName);

        const prayerData = data.prayer || {};
        const deedsData = data.deeds || {};

        const savedPrayerDate = Array.isArray(prayerData)
          ? ""
          : prayerData.date;

        const savedDeedsDate = Array.isArray(deedsData)
          ? ""
          : deedsData.date;

        const savedPrayers = Array.isArray(prayerData)
          ? prayerData
          : prayerData.items || [];

        const savedDeeds = Array.isArray(deedsData)
          ? deedsData
          : deedsData.items || [];

        setPrayersDone(
          savedPrayerDate === todayDate() ? savedPrayers : []
        );

        setDone(
          savedDeedsDate === todayDate() ? savedDeeds : []
        );

        setQuranDone(
          Array.isArray(data.quran) ? data.quran : []
        );
      } else {
        setDone([]);
        setPrayersDone([]);
        setQuranDone([]);
      }

      setProgressReady(true);
      setLoggedIn(true);
    }

    if (authReady) {
      loadProgress();
    }

    return () => {
      active = false;
    };
  }, [user, authReady]);

  // Automatically save progress to Supabase
  useEffect(() => {
    if (!user || !progressReady || !loggedIn) return;

    const saveTimer = setTimeout(async () => {
      setSaving(true);

      const { error } = await supabase
        .from("user_progress")
        .upsert(
          {
            id: user.id,
            name: userName,
            prayer: {
              date: todayDate(),
              items: prayersDone,
            },
            quran: quranDone,
            deeds: {
              date: todayDate(),
              items: done,
            },
            updated_at: new Date().toISOString(),
          },
          { onConflict: "id" }
        );

      if (error) {
        console.error("Cloud save error:", error.message);
        setAuthError("Cloud save error: " + error.message);
      }

      setSaving(false);
    }, 700);

    return () => clearTimeout(saveTimer);
  }, [
    user,
    progressReady,
    loggedIn,
    userName,
    done,
    prayersDone,
    quranDone,
  ]);

  // Signup
  async function handleSignup(e) {
    e.preventDefault();

    setAuthError("");
    setAuthMessage("");
    setAuthLoading(true);

    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: authName.trim(),
          },
        },
      });

      if (error) throw error;

      if (data.session) {
        setAuthMessage("Account created successfully!");
      } else {
        setAuthMessage(
          "Account created! Please verify your email, then login."
        );
      }
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setAuthLoading(false);
    }
  }

  // Login
  async function handleLogin(e) {
    e.preventDefault();

    setAuthError("");
    setAuthMessage("");
    setAuthLoading(true);

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) throw error;

      setAuthMessage("Login successful!");
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setAuthLoading(false);
    }
  }

  // Forgot Password
  async function handleForgotPassword() {
    if (!email.trim()) {
      setAuthError("Please enter your email address first.");
      setAuthMessage("");
      return;
    }

    setAuthError("");
    setAuthMessage("");
    setAuthLoading(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: `${window.location.origin}/`,
        }
      );

      if (error) throw error;

      setAuthMessage(
        "Password reset email sent! Please check your inbox."
      );
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setAuthLoading(false);
    }
  }

  // Logout
  async function handleLogout() {
    setAuthError("");

    const { error } = await supabase.auth.signOut();

    if (error) {
      setAuthError(error.message);
      return;
    }

    setUser(null);
    setLoggedIn(false);
    setProgressReady(false);
    setDone([]);
    setPrayersDone([]);
    setQuranDone([]);
    setUserName("Explorer");
    setActivePage("Home");
    setAdminOpen(false);
  }

  // Load admin users
  async function loadAdminUsers() {
    if (!isAdmin) return;

    setAdminLoading(true);
    setAdminError("");

    const { data, error } = await supabase
      .from("user_progress")
      .select("*")
      .order("updated_at", { ascending: false });

    if (error) {
      setAdminError(error.message);
      setAdminUsers([]);
    } else {
      setAdminUsers(data || []);
    }

    setAdminLoading(false);
  }

  function openAdminDashboard() {
    setAdminOpen(true);
    loadAdminUsers();
  }

  const filteredUsers = adminUsers.filter((member) =>
    (member.name || "")
      .toLowerCase()
      .includes(userSearch.toLowerCase()) ||
    (member.id || "")
      .toLowerCase()
      .includes(userSearch.toLowerCase())
  );

  const deedXP = tasks.reduce(
    (sum, task, index) =>
      sum + (done.includes(index) ? task.points : 0),
    0
  );

  const quranXP = quranDone.length * 5;
  const prayerXP = prayersDone.length * 10;
  const total = deedXP + prayerXP + quranXP;

  const level = Math.floor(total / 100) + 1;
  const progress = total % 100;
  const remaining = 100 - progress;

  // Initial loading
  if (!authReady) {
    return (
      <main className="auth-page">
        <div className="auth-card">
          <div className="auth-logo">☪</div>
          <h1>DEEN QUEST</h1>
          <p className="muted">Connecting securely...</p>
        </div>
      </main>
    );
  }

  // Authentication screen
  if (!user) {
    return (
      <main className="auth-page">
        <div className="auth-card">
          <div className="auth-logo">☪</div>
          <h1>DEEN QUEST</h1>

          <p className="auth-tagline">
            YOUR JOURNEY • YOUR GOOD DEEDS
          </p>

          <div className="gold-line"></div>

          <h2>
            {authMode === "login" ? "Welcome Back" : "Create Account"}
          </h2>

          <p className="muted">
            {authMode === "login"
              ? "Continue your good deeds journey."
              : "Start your personal Deen journey today."}
          </p>

          <form onSubmit={authMode === "login" ? handleLogin : handleSignup}>
            {authMode === "signup" && (
              <>
                <label>Your Name</label>
                <input
                  type="text"
                  placeholder="Enter your name"
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  required
                />
              </>
            )}

            <label>Email Address</label>
            <input
              type="email"
              placeholder="Enter your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <label>Password</label>
            <input
              type="password"
              placeholder="Enter password (minimum 6 characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
            />

            {authMode === "login" && (
              <button
                type="button"
                onClick={handleForgotPassword}
                disabled={authLoading}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#d6b66b",
                  cursor: "pointer",
                  margin: "8px 0 15px",
                  padding: "5px",
                }}
              >
                Forgot Password?
              </button>
            )}

            <button
              className="auth-submit"
              type="submit"
              disabled={authLoading}
            >
              {authLoading
                ? "Please wait..."
                : authMode === "login"
                ? "Login →"
                : "Create Account →"}
            </button>
          </form>

          {authError && (
            <p style={{ color: "#ff6b6b", marginTop: 15 }}>
              {authError}
            </p>
          )}

          {authMessage && (
            <p style={{ color: "#d6b66b", marginTop: 15 }}>
              {authMessage}
            </p>
          )}

          <p style={{ marginTop: 20 }}>
            {authMode === "login"
              ? "Don't have an account?"
              : "Already have an account?"}
          </p>

          <button
            type="button"
            className="complete-btn"
            onClick={() => {
              setAuthMode(authMode === "login" ? "signup" : "login");
              setAuthError("");
              setAuthMessage("");
            }}
          >
            {authMode === "login" ? "Sign Up" : "Login"}
          </button>

          <p className="auth-footer">
            Build good habits. Spread kindness. 🌙
          </p>

          <small className="demo-note">
            DEEN QUEST • Founder: Muhammad Hamza Rasheed
          </small>
        </div>
      </main>
    );
  }

  if (!progressReady || !loggedIn) {
    return (
      <main className="auth-page">
        <div className="auth-card">
          <div className="auth-logo">☪</div>
          <h1>DEEN QUEST</h1>
          <p className="muted">Loading your progress...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="dashboard">
      <aside className="sidebar">
        <h2>☪ DEEN QUEST</h2>
        <p className="sidebar-label">MAIN MENU</p>

        {["Home", "Prayers", "Quran", "Good Deeds", "Profile"].map((page) => (
          <button
            key={page}
            className={
              activePage === page ? "nav-active" : "nav-button"
            }
            onClick={() => {
              setActivePage(page);

              const ids = {
                Home: "home",
                Prayers: "prayers",
                Quran: "quran",
                "Good Deeds": "deeds",
                Profile: "profile",
              };

              document.getElementById(ids[page])?.scrollIntoView({
                behavior: "smooth",
              });
            }}
          >
            {page === "Home" && "🏠"}
            {page === "Prayers" && "🕌"}
            {page === "Quran" && "📖"}
            {page === "Good Deeds" && "💚"}
            {page === "Profile" && "👤"}
            {" "}{page}
          </button>
        ))}
      </aside>

      <header className="dash-header">
        <div className="brand">
          <div className="brand-icon">☪</div>
          <div>
            <h1>DEEN QUEST</h1>
            <p>Your Journey • Your Good Deeds</p>
          </div>
        </div>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          {isAdmin && (
            <button
              className="complete-btn"
              onClick={openAdminDashboard}
            >
              Founder Dashboard
            </button>
          )}

          <button className="logout-btn" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      {authError && (
        <div
          style={{
            padding: "12px",
            margin: "15px",
            color: "#ff6b6b",
            background: "#2b1717",
            borderRadius: "8px",
          }}
        >
          {authError}
        </div>
      )}

      {adminOpen && isAdmin && (
        <section
          style={{
            margin: "20px",
            padding: "20px",
            borderRadius: "14px",
            background: "#14251e",
            color: "#ffffff",
            border: "1px solid #b99a55",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: "12px",
              flexWrap: "wrap",
            }}
          >
            <div>
              <h2>Founder Admin Dashboard</h2>
              <p>Registered users with saved progress</p>
            </div>

            <button
              className="complete-btn"
              onClick={() => setAdminOpen(false)}
            >
              Close
            </button>
          </div>

          <h3 style={{ marginTop: "20px" }}>
            Total progress records: {adminUsers.length}
          </h3>

          <h3 style={{ color: "#d6b66b", marginTop: "20px" }}>
            Search Users
          </h3>

          <input
            type="text"
            placeholder="Search by name or user ID..."
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
            style={{
              width: "100%",
              padding: "12px",
              borderRadius: "8px",
              border: "1px solid #b99a55",
              marginTop: "10px",
              marginBottom: "15px",
              background: "#08130f",
              color: "#ffffff",
            }}
          />

          <button
            className="complete-btn"
            onClick={loadAdminUsers}
            disabled={adminLoading}
          >
            {adminLoading ? "Refreshing..." : "Refresh Users"}
          </button>

          {adminError && (
            <p style={{ color: "#ff8c8c" }}>
              Admin error: {adminError}
            </p>
          )}

          {!adminLoading && adminUsers.length === 0 && !adminError && (
            <p style={{ marginTop: "15px" }}>
              No saved user progress records found yet.
            </p>
          )}

          {!adminLoading && adminUsers.length > 0 && filteredUsers.length === 0 && (
            <p style={{ marginTop: "15px" }}>
              No matching users found.
            </p>
          )}

          {filteredUsers.map((member) => (
            <div
              key={member.id}
              style={{
                padding: "14px",
                marginTop: "12px",
                borderRadius: "9px",
                background: "#20372c",
                overflowWrap: "anywhere",
              }}
            >
              <strong>{member.name || "DEEN QUEST User"}</strong>
              <p>User ID: {member.id}</p>
              <p>
                Last progress update:{" "}
                {member.updated_at
                  ? new Date(member.updated_at).toLocaleString()
                  : "Not available"}
              </p>
            </div>
          ))}

          <p style={{ marginTop: "15px", fontSize: "13px", opacity: 0.8 }}>
            Note: This list shows users who have saved a progress record.
            It does not show every signup or every login.
          </p>
        </section>
      )}

      <section id="home" className="welcome">
        <div>
          <span className="eyebrow">YOUR PERSONAL JOURNEY</span>
          <h2>Assalamu Alaikum, {userName} 🌙</h2>
          <p>
            Make today meaningful with small acts of goodness.
          </p>
        </div>
        <div className="welcome-symbol">☪</div>
      </section>

      <section id="profile" className="profile-section">
        <div className="profile-avatar">☪</div>
        <div className="profile-info">
          <h2>{userName}</h2>
          <p>DEEN QUEST Explorer</p>
          <span>Level {level} • {total} XP</span>
        </div>
      </section>

      <section className="stats">
        <div className="stat-card">
          <span>⭐</span>
          <h2>{total}</h2>
          <p>Progress XP</p>
        </div>

        <div className="stat-card">
          <span>✅</span>
          <h2>{done.length}/{tasks.length}</h2>
          <p>Good Deeds</p>
        </div>

        <div className="stat-card">
          <span>🕌</span>
          <h2>{prayersDone.length}/5</h2>
          <p>Prayers Tracked</p>
        </div>

        <div className="stat-card">
          <span>📖</span>
          <h2>{quranDone.length}</h2>
          <p>Surahs Read</p>
        </div>
      </section>

      <section className="progress-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">KEEP GOING</span>
            <h2>🏆 Level Progress</h2>
          </div>
          <span className="level-badge">Level {level}</span>
        </div>

        <div className="progress-track">
          <div
            className="progress-fill"
            style={{ width: progress + "%" }}
          ></div>
        </div>

        <div className="progress-details">
          <span>{progress}/100 XP</span>
          <span>{remaining} XP to next level</span>
        </div>
      </section>

      <section id="prayers" className="content-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">DAILY WORSHIP</span>
            <h2>🕌 Prayer Tracker</h2>
          </div>
          <span className="count-badge">
            {prayersDone.length}/5
          </span>
        </div>

        <p className="section-description">
          Mark your prayers as you complete them.
        </p>

        <div className="prayer-grid">
          {prayers.map((prayer) => {
            const completed = prayersDone.includes(prayer);

            return (
              <div className="prayer-card" key={prayer}>
                <span className="prayer-icon">🕌</span>
                <h3>{prayer}</h3>
                <p>Daily Prayer</p>

                <button
                  className={completed ? "completed" : "complete-btn"}
                  onClick={() =>
                    setPrayersDone((old) =>
                      completed
                        ? old.filter((p) => p !== prayer)
                        : [...old, prayer]
                    )
                  }
                >
                  {completed ? "Completed ✓" : "Mark Done"}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section id="quran" className="content-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">QURAN JOURNEY</span>
            <h2>📖 Quran Reading</h2>
          </div>
          <span className="count-badge">
            {quranDone.length}/{quranSurahs.length}
          </span>
        </div>

        <p className="section-description">
          Mark a Surah after you have read it.
        </p>

        <div className="quran-grid">
          {quranSurahs.map((surah) => {
            const completed = quranDone.includes(surah);

            return (
              <div className="quran-card" key={surah}>
                <span>📖</span>
                <h3>{surah}</h3>
                <button
                  className={completed ? "completed" : "complete-btn"}
                  onClick={() =>
                    setQuranDone((old) =>
                      completed
                        ? old.filter((item) => item !== surah)
                        : [...old, surah]
                    )
                  }
                >
                  {completed ? "Read ✓" : "Mark Read"}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section id="deeds" className="content-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">KINDNESS & CHARACTER</span>
            <h2>💚 Today's Good Deeds</h2>
          </div>
          <span className="count-badge">
            {done.length}/{tasks.length}
          </span>
        </div>

        <p className="section-description">
          Mark your good habits when completed.
        </p>

        <div className="task-list">
          {tasks.map((task, index) => {
            const completed = done.includes(index);

            return (
              <div className="task-card" key={task.name}>
                <span className="task-icon">{task.icon}</span>

                <div className="task-info">
                  <strong>{task.name}</strong>
                  <small>{task.points} XP</small>
                </div>

                <button
                  className={completed ? "completed" : "complete-btn"}
                  onClick={() =>
                    setDone((old) =>
                      completed
                        ? old.filter((item) => item !== index)
                        : [...old, index]
                    )
                  }
                >
                  {completed ? "Completed ✓" : "Complete"}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <div className="reminder">
        <span>🌙</span>
        <div>
          <h3>A Gentle Reminder</h3>
          <p>
            Keep your intentions sincere. XP is only a habit-tracking
            feature, not a measure of sawab or spiritual worth.
          </p>
        </div>
      </div>

      <footer className="footer">
        <h3>☪ DEEN QUEST</h3>
        <p>Your Journey • Your Good Deeds</p>
        <span>Build good habits with sincerity.</span>
        <p>Founder: Muhammad Hamza Rasheed</p>
        <small>
          {saving ? "Saving progress..." : "Cloud progress synced"}
        </small>
      </footer>
    </main>
  );
}