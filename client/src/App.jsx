import { useState, useEffect } from "react"
import "./App.css"

function App() {
  const [video, setVideo] = useState(null)
  const [videoUrl, setVideoUrl] = useState(null)
  const [result, setResult] = useState("")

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

  function handleVideoChange(event) {
    const selectedVideo = event.target.files[0]
    setVideo(selectedVideo)
    setResult("")
  }

  function handleDetect() {
    setResult("Detecting movie...")
  }

  return (
    <div className="app">
      <div className="container">

        <h1>Movie Detector</h1>

        <p className="subtitle">
          Upload a movie clip to identify the movie.
        </p>

        <div className="upload-box">
          <p>Select your video</p>

          <input
            type="file"
            accept="video/*"
            onChange={handleVideoChange}
          />
        </div>

        <p>
          {video ? video.name : "No video selected"}
        </p>

        {video && (
          <video
            src={videoUrl}
            controls
          />
        )}

        {video && (
          <button onClick={handleDetect}>
            Detect Movie
          </button>
        )}

        {result && (
          <p className="result">
            {result}
          </p>
        )}

      </div>
    </div>
  )
}

export default App