function VideoPreview({ videoUrl }) {
  return (
    <video
      src={videoUrl}
      controls
    />
  )
}

export default VideoPreview