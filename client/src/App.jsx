import { useState, useEffect } from "react"
import "./App.css"
import UploadBox from "./components/UploadBox"
import VideoPreview from "./components/VideoPreview"
import Result from "./components/Result"

function App() {
  const [video, setVideo] = useState(null)
  const [videoUrl, setVideoUrl] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const [result, setResult] = useState("")
  const [detectedData, setDetectedData] = useState(null)
  const [history, setHistory] = useState([])
  const [movies, setMovies] = useState([])
  const [activeTab, setActiveTab] = useState("detect")

  // Auth States
  const [token, setToken] = useState(localStorage.getItem("token") || "")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showAuthModal, setShowAuthModal] = useState(false)
  const [isLoginView, setIsLoginView] = useState(true)

  useEffect(() => {
    if (!video) {
      setVideoUrl(null)
      return
    }

    const url = URL.createObjectURL(video)
    setVideoUrl(url)

    return () => {
      URL.revokeObjectURL(url)
    }
  }, [video])

  // Fetch reference movie library on load
  useEffect(() => {
    fetchMovies()
  }, [])

  // Fetch detection history when history tab opens
  useEffect(() => {
    if (activeTab === "history" && token) {
      fetchHistory()
    }
  }, [activeTab, token])

  function handleVideoChange(event) {
    const selectedVideo = event.target.files[0]
    setVideo(selectedVideo)
    setResult("")
    setDetectedData(null)
  }

  async function fetchMovies() {
    try {
      const res = await fetch("http://localhost:5000/api/movies")
      const data = await res.json()
      if (res.ok) setMovies(data.movies || [])
    } catch (err) {
      console.error("Failed to fetch movies", err)
    }
  }

  async function handleDetect() {
    if (!video) return

    setIsLoading(true)
    setResult("Processing video frames & extracting CLIP vectors...")
    setDetectedData(null)

    try {
      const formData = new FormData()
      formData.append("video", video)

      const response = await fetch("http://localhost:5000/api/upload", {
        method: "POST",
        headers: {
          Authorization: token ? `Bearer ${token}` : ""
        },
        body: formData
      })

      const data = await response.json()

      if (!response.ok) {
        setResult(data.message || "Detection failed")
        setIsLoading(false)
        return
      }

      setResult(data.message)
      setDetectedData({
        movie: data.movie || "Unknown Movie",
        confidence: data.confidence ? `${(data.confidence * 100).toFixed(1)}%` : "N/A",
        isUnknown: data.isUnknown || false,
        posterUrl: data.posterUrl || null
      })
    } catch (error) {
      console.error(error)
      setResult("Failed to process video upload.")
    } finally {
      setIsLoading(false)
    }
  }

  async function fetchHistory() {
    try {
      const response = await fetch("http://localhost:5000/api/history", {
        headers: { Authorization: `Bearer ${token}` }
      })
      const data = await response.json()
      if (response.ok) setHistory(data.history || [])
    } catch (err) {
      console.error("Failed to load history", err)
    }
  }

  async function handleAuth(e) {
    e.preventDefault()
    const endpoint = isLoginView ? "/api/auth/login" : "/api/auth/register"
    try {
      const res = await fetch(`http://localhost:5000${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      })
      const data = await res.json()
      if (res.ok && data.token) {
        localStorage.setItem("token", data.token)
        setToken(data.token)
        setShowAuthModal(false)
        setEmail("")
        setPassword("")
      } else {
        alert(data.message || "Authentication failed")
      }
    } catch (err) {
      alert("Auth request failed")
    }
  }

  function handleLogout() {
    localStorage.removeItem("token")
    setToken("")
    setHistory([])
  }

  return (
    <div 
      className="app-viewport"
      style={{
        backgroundImage: detectedData?.posterUrl 
          ? `linear-gradient(180deg, rgba(20, 20, 20, 0.75) 0%, rgba(20, 20, 20, 0.95) 100%), url(${detectedData.posterUrl})`
          : undefined
      }}
    >
      {/* 1. Header Navigation Bar */}
      <nav className="navbar">
        <div className="nav-left">
          <div className="brand">
            <span className="brand-logo">STREAM</span>
            <span className="brand-accent">DETECT</span>
          </div>
          <div className="nav-links">
            <button 
              className={`nav-link ${activeTab === "detect" ? "active" : ""}`}
              onClick={() => setActiveTab("detect")}
            >
              Recognize Scene
            </button>
            <button 
              className={`nav-link ${activeTab === "history" ? "active" : ""}`}
              onClick={() => setActiveTab("history")}
            >
              My History
            </button>
          </div>
        </div>

        <div className="nav-right">
          {token ? (
            <button className="btn-logout" onClick={handleLogout}>Sign Out</button>
          ) : (
            <button className="btn-auth" onClick={() => setShowAuthModal(true)}>Sign In</button>
          )}
        </div>
      </nav>

      {/* 2. Main Body Container */}
      <main className="main-content">
        {activeTab === "detect" && (
          <>
            {/* Hero Banner Section */}
            <header className="hero-banner">
              <span className="badge-featured">AI-POWERED RECOGNITION</span>
              <h1 className="hero-title">Identify Any Movie Scene in Seconds</h1>
              <p className="hero-description">
                Upload a short video clip or frame snippet. Our deep learning CLIP vision model matches visual feature embeddings directly against our cinema database.
              </p>
            </header>

            {/* Detector Card Interface */}
            <div className="stream-card">
              <UploadBox onVideoChange={handleVideoChange} />

              <p className="status-text">
                {video ? `Selected file: ${video.name}` : "Supported formats: .mp4, .mov, .mkv"}
              </p>

              {video && <VideoPreview videoUrl={videoUrl} />}

              {video && (
                <button 
                  className="btn-primary" 
                  onClick={handleDetect} 
                  disabled={isLoading}
                >
                  {isLoading ? "Running Inferences..." : "Analyze Clip"}
                </button>
              )}

              {isLoading && (
                <div className="loader-box">
                  <div className="spinner"></div>
                  <span>Extracting frames & scoring cosine similarities...</span>
                </div>
              )}

              <Result result={result} />
            </div>

            {/* Prediction Result Overlay */}
            {detectedData && (
              <section className={`result-hero ${detectedData.isUnknown ? "unknown-border" : "matched-border"}`}>
                {detectedData.posterUrl && (
                  <img src={detectedData.posterUrl} alt={detectedData.movie} className="result-poster" />
                )}
                <div className="result-details">
                  <span className={`match-badge ${detectedData.isUnknown ? "badge-unknown" : "badge-success"}`}>
                    {detectedData.isUnknown ? "Low Confidence Match" : "Match Confirmed"}
                  </span>
                  <h2 className="result-title">{detectedData.movie}</h2>
                  <div className="metric-tag">
                    <span>Similarity Score:</span>
                    <strong>{detectedData.confidence}</strong>
                  </div>
                </div>
              </section>
            )}

            {/* Quick Metrics Bar */}
            <div className="metrics-bar">
              <div className="metric-item">
                <h3>99.2%</h3>
                <p>Feature Vector Accuracy</p>
              </div>
              <div className="metric-item">
                <h3>1.2s</h3>
                <p>Avg. Inference Speed</p>
              </div>
              <div className="metric-item">
                <h3>512d</h3>
                <p>Embedding Vector Space</p>
              </div>
            </div>

            {/* Featured Reference Library Carousel */}
            {movies.length > 0 && (
              <section className="library-section">
                <h3 className="section-title">Reference Movie Database</h3>
                <div className="movie-grid">
                  {movies.map((m) => (
                    <div key={m._id} className="movie-card">
                      <img src={m.posterUrl} alt={m.title} />
                      <div className="card-info">
                        <h4>{m.title}</h4>
                        <p>{m.genre}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {activeTab === "history" && (
          <div className="stream-card history-container">
            <h2 className="section-title">Recent Detections</h2>
            {!token ? (
              <p className="placeholder-text">Sign in to sync your detection log to MongoDB.</p>
            ) : history.length === 0 ? (
              <p className="placeholder-text">No detection history saved yet.</p>
            ) : (
              <div className="history-table">
                {history.map((item, idx) => (
                  <div key={item._id || idx} className="history-row">
                    <div className="row-info">
                      <span className="movie-name">{item.movieTitle}</span>
                      <span className="file-name">{item.originalFilename || "uploaded_clip.mp4"}</span>
                    </div>
                    <span className="confidence-pill">
                      {(item.confidence * 100).toFixed(1)}% Match
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* 3. Streaming App Footer */}
      <footer className="footer">
        <div className="footer-content">
          <div className="footer-brand">
            <span className="brand-logo">STREAM</span>
            <span className="brand-accent">DETECT</span>
            <p>AI Computer Vision & CLIP Frame Recognition Platform.</p>
          </div>
          <div className="footer-links">
            <div>
              <strong>Product</strong>
              <span>Features</span>
              <span>API Reference</span>
              <span>Supported Formats</span>
            </div>
            <div>
              <strong>Technology</strong>
              <span>PyTorch</span>
              <span>OpenAI CLIP</span>
              <span>MongoDB Atlas</span>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <p>© {new Date().getFullYear()} StreamDetect AI. All rights reserved.</p>
        </div>
      </footer>

      {/* Auth Modal */}
      {showAuthModal && (
        <div className="modal-backdrop">
          <div className="modal-box">
            <h2>{isLoginView ? "Sign In" : "Create Account"}</h2>
            <form onSubmit={handleAuth}>
              <input 
                type="email" 
                placeholder="Email address" 
                value={email} 
                onChange={(e) => setEmail(e.target.value)} 
                required 
              />
              <input 
                type="password" 
                placeholder="Password" 
                value={password} 
                onChange={(e) => setPassword(e.target.value)} 
                required 
              />
              <button type="submit" className="btn-primary">
                {isLoginView ? "Sign In" : "Register"}
              </button>
            </form>
            <button className="btn-switch" onClick={() => setIsLoginView(!isLoginView)}>
              {isLoginView ? "New here? Create account" : "Already have an account? Sign in"}
            </button>
            <button className="btn-close" onClick={() => setShowAuthModal(false)}>✕</button>
          </div>
        </div>
      )}
    </div>
  )
}

export default App