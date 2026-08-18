import { useState, useEffect } from "react"
import "./App.css"
import UploadBox from "./components/UploadBox"
import VideoPreview from "./components/VideoPreview"
import Result from "./components/Result"

function App() {
  const [video, setVideo] = useState(null)
  const [videoUrl, setVideoUrl] = useState(null)
  const [result, setResult] = useState("")
  const [backendMessage, setBackendMessage] = useState("")
  const [detectedMovie, setDetectedMovie] = useState("")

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
    setDetectedMovie("")
  }

  async function handleDetect() {
    if (!video) {
      return
    }

    setResult("Uploading video...")
    setDetectedMovie("")

    try {
      const formData = new FormData()
      formData.append("video", video)

      const response = await fetch(
        "http://localhost:5000/api/upload",
        {
          method: "POST",
          body: formData
        }
      )

      const data = await response.json()

      if (!response.ok) {
        setResult(data.message)
        return
      }

      setResult(data.message)

      if (data.movie) {
        setDetectedMovie(data.movie)
      }
    } catch (error) {
      console.error(error)
      setResult("Failed to upload video")
    }
  }

  async function testBackend() {
    try {
      const response = await fetch(
        "http://localhost:5000/api/test"
      )

      const data = await response.json()

      setBackendMessage(data.message)
    } catch (error) {
      console.error(error)
      setBackendMessage(
        "Failed to connect to backend"
      )
    }
  }

  return (
    <div className="app">
      <div className="container">

        <h1>Movie Detector</h1>

        <p className="subtitle">
          Upload a movie clip to identify the movie.
        </p>

        <UploadBox
          onVideoChange={handleVideoChange}
        />

        <p>
          {video
            ? video.name
            : "No video selected"}
        </p>

        {video && (
          <VideoPreview
            videoUrl={videoUrl}
          />
        )}

        {video && (
          <button onClick={handleDetect}>
            Detect Movie
          </button>
        )}

        <Result result={result} />

        {detectedMovie && (
          <div className="movie-result">
            <h2>Detected Movie</h2>
            <p>{detectedMovie}</p>
          </div>
        )}

        <button onClick={testBackend}>
          Test Backend Connection
        </button>

        {backendMessage && (
          <p>{backendMessage}</p>
        )}

      </div>
    </div>
  )
}

export default App