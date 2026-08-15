import { useState } from "react"

function App() {
  const [video, setVideo] = useState(null)

  function handleVideoChange(event) {
    const selectedVideo = event.target.files[0]
    setVideo(selectedVideo)
  }

  return (
    <div>
      <h1>Movie Detector</h1>

      <input
        type="file"
        accept="video/*"
        onChange={handleVideoChange}
      />

      <p>
        {video ? video.name : "No video selected"}
      </p>
    </div>
  )
}

export default App