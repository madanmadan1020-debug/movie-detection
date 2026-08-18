import express from "express"
import cors from "cors"
import multer from "multer"
import { execFile } from "child_process"
import fs from "fs"
import path from "path"
import { randomUUID } from "crypto"
import { fileURLToPath } from "url"

const app = express()

app.use(cors())

// Get the current server directory
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Project paths
const uploadsDir = path.join(__dirname, "uploads")
const framesDir = path.join(__dirname, "frames")

const mlDir = path.join(__dirname, "..", "ml")
const pythonPath = path.join(
  mlDir,
  "venv",
  "Scripts",
  "python.exe"
)

const predictScript = path.join(
  mlDir,
  "predict_movie.py"
)

// Make sure required folders exist
fs.mkdirSync(uploadsDir, { recursive: true })
fs.mkdirSync(framesDir, { recursive: true })

const upload = multer({
  dest: uploadsDir,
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

// Safe cleanup helper
function removePath(targetPath) {
  try {
    fs.rmSync(targetPath, {
      recursive: true,
      force: true
    })
  } catch (error) {
    console.error(
      "Cleanup error:",
      error.message
    )
  }
}

app.get("/", (req, res) => {
  res.send("Movie Detection API is running")
})

app.get("/api/test", (req, res) => {
  res.json({
    message: "Backend is connected successfully!"
  })
})

app.post(
  "/api/upload",
  upload.single("video"),
  (req, res) => {

    if (!req.file) {
      return res.status(400).json({
        message: "No video file was uploaded"
      })
    }

    console.log("Uploaded file:")
    console.log(req.file)

    // Uploaded video path
    const videoPath = req.file.path

    // Create a unique job ID
    const jobId = randomUUID()

    // Create a unique folder for this upload
    const jobFolder = path.join(
      framesDir,
      jobId
    )

    fs.mkdirSync(jobFolder, {
      recursive: true
    })

    // Example:
    // server/frames/<jobId>/frame_001.jpg
    const outputPath = path.join(
      jobFolder,
      "frame_%03d.jpg"
    )

    // -----------------------------
    // Step 1: Extract frames
    // -----------------------------

    execFile(
      "ffmpeg",
      [
        "-i",
        videoPath,
        "-vf",
        "fps=1",
        outputPath
      ],
      {
        maxBuffer: 10 * 1024 * 1024
      },
      (ffmpegError, stdout, stderr) => {

        if (ffmpegError) {

          console.log("FFmpeg ERROR:")
          console.log(
            "Message:",
            ffmpegError.message
          )
          console.log(
            "Code:",
            ffmpegError.code
          )
          console.log(
            "Signal:",
            ffmpegError.signal
          )
          console.log(
            "Stderr:",
            stderr
          )

          // Cleanup failed job
          removePath(jobFolder)
          removePath(videoPath)

          return res.status(500).json({
            message: "Video processing failed"
          })
        }

        console.log(
          "Frames extracted successfully"
        )

        console.log(
          "Job ID:",
          jobId
        )

        console.log(
          "Frame folder:",
          jobFolder
        )

        // The original video is no longer needed
        removePath(videoPath)

        // -----------------------------
        // Step 2: Run Python prediction
        // -----------------------------

        console.log(
          "Starting movie detection..."
        )

        execFile(
          pythonPath,
          [
            predictScript,
            jobFolder
          ],
          {
            maxBuffer: 20 * 1024 * 1024
          },
          (pythonError, pythonStdout, pythonStderr) => {

            if (pythonError) {

              console.log(
                "Python ERROR:"
              )

              console.log(
                "Message:",
                pythonError.message
              )

              console.log(
                "Stderr:",
                pythonStderr
              )

              // Cleanup frames if ML fails
              removePath(jobFolder)

              return res.status(500).json({
                message:
                  "Movie detection failed"
              })
            }

            console.log(
              "Python prediction completed"
            )

            console.log(
              pythonStdout
            )

            // Find our machine-readable prediction
            const predictionMatch =
              pythonStdout.match(
                /PREDICTION:\s*(.+)/
              )

            if (!predictionMatch) {

              console.log(
                "Could not find prediction in Python output"
              )

              console.log(
                "Python stdout:",
                pythonStdout
              )

              removePath(jobFolder)

              return res.status(500).json({
                message:
                  "Movie prediction result was not found"
              })
            }

            const predictedMovie =
              predictionMatch[1].trim()

            // -----------------------------
            // Step 3: Cleanup temporary frames
            // -----------------------------

            removePath(jobFolder)

            console.log(
              "Temporary job folder deleted"
            )

            // -----------------------------
            // Step 4: Send result to React
            // -----------------------------

            return res.json({
              message:
                "Movie detected successfully!",
              movie: predictedMovie
            })
          }
        )
      }
    )
  }
)

// General error handler
app.use((err, req, res, next) => {
  console.error(err.message)

  res.status(400).json({
    message: err.message
  })
})

app.listen(5000, () => {
  console.log(
    "Server running on port 5000"
  )
})