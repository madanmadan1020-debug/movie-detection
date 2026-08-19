import express from "express"
import cors from "cors"
import multer from "multer"
import { execFile } from "child_process"
import fs from "fs"
import path from "path"
import { randomUUID } from "crypto"
import { fileURLToPath } from "url"
import mongoose from "mongoose"
import jwt from "jsonwebtoken"
import bcrypt from "bcryptjs"

const app = express()

app.use(cors())
app.use(express.json())

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// -----------------------------
// MongoDB Configuration
// -----------------------------
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/movie_detector"
const JWT_SECRET = process.env.JWT_SECRET || "super_secret_jwt_key"

mongoose.connect(MONGO_URI)
  .then(() => console.log("MongoDB connected successfully"))
  .catch((err) => console.error("MongoDB connection error:", err))

// Schemas & Models
const UserSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true }
}, { timestamps: true })

const DetectionHistorySchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: false },
  movieTitle: { type: String, required: true },
  confidence: { type: Number, required: true },
  isUnknown: { type: Boolean, default: false },
  originalFilename: { type: String },
  timestamp: { type: Date, default: Date.now }
})

const MovieSchema = new mongoose.Schema({
  title: { type: String, required: true, unique: true },
  genre: String,
  posterUrl: String,
  description: String
})

const User = mongoose.model("User", UserSchema)
const DetectionHistory = mongoose.model("DetectionHistory", DetectionHistorySchema)
const Movie = mongoose.model("Movie", MovieSchema)

// -----------------------------
// Authentication Middleware
// -----------------------------
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers["authorization"]
  const token = authHeader && authHeader.split(" ")[1]

  if (!token) {
    req.user = null
    return next()
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (!err) req.user = user
    next()
  })
}

// -----------------------------
// Paths Setup
// -----------------------------
const uploadsDir = path.join(__dirname, "uploads")
const framesDir = path.join(__dirname, "frames")
const mlDir = path.join(__dirname, "..", "ml")
const pythonPath = path.join(mlDir, "venv", "Scripts", "python.exe")
const predictScript = path.join(mlDir, "predict_movie.py")

fs.mkdirSync(uploadsDir, { recursive: true })
fs.mkdirSync(framesDir, { recursive: true })

const upload = multer({
  dest: uploadsDir,
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith("video/")) cb(null, true)
    else cb(new Error("Only video files are allowed"))
  }
})

function removePath(targetPath) {
  try {
    fs.rmSync(targetPath, { recursive: true, force: true })
  } catch (error) {
    console.error("Cleanup error:", error.message)
  }
}

// -----------------------------
// Auth Routes
// -----------------------------
app.post("/api/auth/register", async (req, res) => {
  try {
    const { email, password } = req.body
    if (!email || !password) return res.status(400).json({ message: "Email and password required" })

    const existingUser = await User.findOne({ email })
    if (existingUser) return res.status(400).json({ message: "User already exists" })

    const hashedPassword = await bcrypt.hash(password, 10)
    const newUser = await User.create({ email, password: hashedPassword })
    
    const token = jwt.sign({ userId: newUser._id, email: newUser.email }, JWT_SECRET, { expiresIn: "7d" })
    res.status(201).json({ message: "Registered successfully", token })
  } catch (err) {
    res.status(500).json({ message: "Registration failed", error: err.message })
  }
})

app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body
    const user = await User.findOne({ email })
    if (!user) return res.status(400).json({ message: "Invalid credentials" })

    const isMatch = await bcrypt.compare(password, user.password)
    if (!isMatch) return res.status(400).json({ message: "Invalid credentials" })

    const token = jwt.sign({ userId: user._id, email: user.email }, JWT_SECRET, { expiresIn: "7d" })
    res.json({ message: "Login successful", token })
  } catch (err) {
    res.status(500).json({ message: "Login failed", error: err.message })
  }
})

// -----------------------------
// History & Library Routes
// -----------------------------
app.get("/api/history", authenticateToken, async (req, res) => {
  try {
    const query = req.user ? { userId: req.user.userId } : {}
    const history = await DetectionHistory.find(query).sort({ timestamp: -1 }).limit(20)
    res.json({ history })
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch history" })
  }
})

app.get("/api/movies", async (req, res) => {
  try {
    const movies = await Movie.find()
    res.json({ movies })
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch movies" })
  }
})

// -----------------------------
// Upload & Inference Route
// -----------------------------
app.post("/api/upload", authenticateToken, upload.single("video"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: "No video file was uploaded" })
  }

  const videoPath = req.file.path
  const jobId = randomUUID()
  const jobFolder = path.join(framesDir, jobId)

  fs.mkdirSync(jobFolder, { recursive: true })
  const outputPath = path.join(jobFolder, "frame_%03d.jpg")

  execFile("ffmpeg", ["-i", videoPath, "-vf", "fps=1", outputPath], { maxBuffer: 10 * 1024 * 1024 }, (ffmpegError) => {
    if (ffmpegError) {
      removePath(jobFolder)
      removePath(videoPath)
      return res.status(500).json({ message: "Video frame extraction failed" })
    }

    removePath(videoPath)

    execFile(pythonPath, [predictScript, jobFolder], { maxBuffer: 20 * 1024 * 1024 }, async (pythonError, pythonStdout) => {
      removePath(jobFolder)

      if (pythonError) {
        return res.status(500).json({ message: "Movie detection script failed" })
      }

      // Format expected from Python stdout: 
      // PREDICTION: Inception
      // CONFIDENCE: 0.87
      const predictionMatch = pythonStdout.match(/PREDICTION:\s*(.+)/)
      const confidenceMatch = pythonStdout.match(/CONFIDENCE:\s*(.+)/)

      if (!predictionMatch) {
        return res.status(500).json({ message: "Movie prediction parsing failed" })
      }

      let predictedMovie = predictionMatch[1].trim()
      let rawConfidence = confidenceMatch ? parseFloat(confidenceMatch[1].trim()) : 0.0

      // Unknown Movie Detection logic
      const CONFIDENCE_THRESHOLD = 0.60
      let isUnknown = false

      if (rawConfidence < CONFIDENCE_THRESHOLD) {
        predictedMovie = "Unknown Movie"
        isUnknown = true
      }

      // Query database for matching poster
      const movieDoc = await Movie.findOne({ title: new RegExp(`^${predictedMovie}$`, "i") })

      // Save log to MongoDB History
      try {
        await DetectionHistory.create({
          userId: req.user ? req.user.userId : null,
          movieTitle: predictedMovie,
          confidence: rawConfidence,
          isUnknown,
          originalFilename: req.file.originalname
        })
      } catch (dbErr) {
        console.error("Failed to log detection to database:", dbErr.message)
      }

      return res.json({
        message: isUnknown ? "Detection completed (Low Confidence)" : "Movie detected successfully!",
        movie: predictedMovie,
        confidence: rawConfidence,
        isUnknown,
        posterUrl: movieDoc ? movieDoc.posterUrl : null
      })
    })
  })
})

app.use((err, req, res, next) => {
  console.error(err.message)
  res.status(400).json({ message: err.message })
})

app.listen(5000, () => {
  console.log("Server running on port 5000")
})