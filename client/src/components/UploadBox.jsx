function UploadBox({ onVideoChange }) {
  return (
    <div className="upload-box">
      <p>Select your video</p>

      <input
        type="file"
        accept="video/*"
        onChange={onVideoChange}
      />
    </div>
  )
}

export default UploadBox