import express from "express"
import cors from "cors"
import multer from "multer"

const app = express()

app.use(cors())

const upload = multer({
  dest: "uploads/",
  limits: {
    fileSize: 100 * 1024 * 1024
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith("video/")) {
      cb(null, true)
    } else {
      cb(new Error("Only video files are allowed"))
    }
  }
})

app.get("/", (req, res) => {
  res.send("Movie Detection API is running")
})

app.get("/api/test", (req, res) => {
  res.json({
    message: "Backend is connected successfully!"
  })
})

app.post("/api/upload", upload.single("video"), (req, res) => {
  console.log(req.file)

  res.json({
    message: "Video uploaded successfully!",
    file: req.file
  })
})

app.use((err, req, res, next) => {
  console.error(err.message)

  res.status(400).json({
    message: err.message
  })
})

app.listen(5000, () => {
  console.log("Server running on port 5000")
})