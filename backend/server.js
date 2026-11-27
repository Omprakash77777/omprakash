
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const path = require("path");
const fs = require("fs");

const isMainModule = require.main === module;
if (isMainModule) {
  const rootEnvPath = path.join(__dirname, "../.env");
  const backendEnvPath = path.join(__dirname, ".env");

  require("dotenv").config({
    path: fs.existsSync(rootEnvPath) ? rootEnvPath : backendEnvPath
  });
}

const app = express();

app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET;

if (isMainModule && !JWT_SECRET) {
  throw new Error("JWT_SECRET is missing from .env");
}

// EMAIL VALIDATION
// Accepts valid email addresses from any domain.
function isValidEmail(email) {
  const cleanEmail = String(email || "").trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
}

// USER MODEL
const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },

  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },

  password: {
    type: String,
    required: true,
    select: false
  },

  avatarData: {
    type: Buffer,
    select: false
  },

  avatarContentType: {
    type: String,
    enum: ["image/jpeg", "image/png", "image/webp"],
    select: false
  },

  preferences: {
    type: new mongoose.Schema({
      theme: {
        type: String,
        enum: ["dark", "light"],
        default: "dark"
      },
      focusDuration: {
        type: Number,
        min: 1,
        max: 180,
        default: 25
      },
      breakDuration: {
        type: Number,
        min: 1,
        max: 60,
        default: 5
      }
    }, { _id: false }),
    default: () => ({})
  }
}, {
  timestamps: true
});

const User = mongoose.model("User", userSchema);

const habitCompletionSchema = new mongoose.Schema({
  date: {
    type: String,
    required: true,
    match: /^\d{4}-\d{2}-\d{2}$/
  },
  completedAt: {
    type: Date,
    default: Date.now
  }
}, { _id: false });

const habitSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true
  },
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 80
  },
  description: {
    type: String,
    trim: true,
    maxlength: 240,
    default: ""
  },
  completions: {
    type: [habitCompletionSchema],
    default: []
  }
}, {
  timestamps: true
});

const Habit = mongoose.model("Habit", habitSchema);

const focusSessionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true
  },
  durationMinutes: {
    type: Number,
    required: true,
    min: 1,
    max: 180
  },
  startedAt: {
    type: Date,
    required: true
  },
  completedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

const FocusSession = mongoose.model("FocusSession", focusSessionSchema);

function formatUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    preferences: {
      theme: user.preferences?.theme || "dark",
      focusDuration: user.preferences?.focusDuration || 25,
      breakDuration: user.preferences?.breakDuration || 5
    }
  };
}

function formatHabit(habit) {
  return {
    id: habit._id.toString(),
    name: habit.name,
    description: habit.description || "",
    completions: (habit.completions || []).map(completion => ({
      date: completion.date,
      completedAt: completion.completedAt
    })),
    createdAt: habit.createdAt
  };
}

// TASK MODEL
const subtaskSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true
  },

  completed: {
    type: Boolean,
    default: false
  }
});

const taskSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  title: {
    type: String,
    required: true,
    trim: true
  },

  priority: {
    type: String,
    enum: ["High", "Medium", "Low"],
    default: "Medium"
  },

  category: {
    type: String,
    default: "Other"
  },

  tags: {
    type: [String],
    default: []
  },

  date: {
    type: String,
    default: ""
  },

  daily: {
    type: Boolean,
    default: false
  },

  completed: {
    type: Boolean,
    default: false
  },

  completedOn: {
    type: Date,
    default: null
  },

  archived: {
    type: Boolean,
    default: false
  },

  subtasks: {
    type: [subtaskSchema],
    default: []
  },

  order: {
    type: Number,
    default: 0
  }
}, {
  timestamps: true
});

const Task = mongoose.model("Task", taskSchema);

// AUTHENTICATION MIDDLEWARE
function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({
      message: "Please log in first."
    });
  }

  jwt.verify(token, JWT_SECRET, (error, user) => {
    if (error) {
      return res.status(403).json({
        message: "Session expired. Please log in again."
      });
    }

    req.user = user;
    next();
  });
}

// CREATE JWT TOKEN
function createToken(user) {
  return jwt.sign(
    {
      id: user._id.toString(),
      email: user.email
    },
    JWT_SECRET,
    {
      expiresIn: "7d"
    }
  );
}

const avatarContentTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp"
]);
const avatarBodyParser = express.raw({
  type: [...avatarContentTypes],
  limit: "2mb"
});

function parseAvatarBody(req, res, next) {
  avatarBodyParser(req, res, error => {
    if (!error) return next();
    const status = error.status === 413 ? 413 : 400;
    return res.status(status).json({
      message: status === 413
        ? "Profile images must be 2 MB or smaller."
        : "Unable to read the profile image."
    });
  });
}

function detectAvatarContentType(buffer) {
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  ) {
    return "image/png";
  }
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

app.put("/api/auth/avatar", authenticateToken, parseAvatarBody, async (req, res) => {
  try {
    const contentType = String(req.get("content-type") || "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    if (!avatarContentTypes.has(contentType)) {
      return res.status(415).json({
        message: "Choose a JPG, PNG, or WebP profile image."
      });
    }

    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      return res.status(400).json({
        message: "Choose an image to upload."
      });
    }

    const detectedType = detectAvatarContentType(req.body);
    if (detectedType !== contentType) {
      return res.status(415).json({
        message: "The image format does not match the uploaded file."
      });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: "Account not found." });
    }

    user.avatarData = req.body;
    user.avatarContentType = detectedType;
    await user.save();

    return res.json({ message: "Profile icon updated." });
  } catch (error) {
    console.error("Profile image update error:", error.message);
    return res.status(500).json({
      message: "Unable to update profile icon."
    });
  }
});

app.get("/api/auth/avatar", authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .select("+avatarData +avatarContentType");
    if (!user) {
      return res.status(404).json({ message: "Account not found." });
    }
    if (!user.avatarData || !user.avatarContentType) {
      return res.status(404).json({ message: "No profile icon has been uploaded." });
    }

    res.set({
      "Content-Type": user.avatarContentType,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff"
    });
    return res.send(Buffer.from(user.avatarData));
  } catch (error) {
    console.error("Profile image retrieval error:", error.message);
    return res.status(500).json({
      message: "Unable to load profile icon."
    });
  }
});

// SIGN UP
app.post("/api/auth/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        message: "Please fill in all fields."
      });
    }

    const cleanName = String(name).trim();
    const cleanEmail = String(email).trim().toLowerCase();

    if (!cleanName) {
      return res.status(400).json({
        message: "Please enter your name."
      });
    }

    if (!isValidEmail(cleanEmail)) {
      return res.status(400).json({
        message: "Please enter a valid email address."
      });
    }

    if (typeof password !== "string" || password.length < 8) {
      return res.status(400).json({
        message: "Password must contain at least 8 characters."
      });
    }

    const existingUser = await User.findOne({
      email: cleanEmail
    });

    if (existingUser) {
      return res.status(409).json({
        message: "An account with this email already exists."
      });
    }

    const userCount = await User.countDocuments();

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.create({
      name: cleanName,
      email: cleanEmail,
      password: hashedPassword
    });

    // Assign legacy tasks without an owner to the first account.
    if (userCount === 0) {
      await Task.updateMany(
        {
          userId: {
            $exists: false
          }
        },
        {
          $set: {
            userId: user._id
          }
        }
      );
    }

    const token = createToken(user);

    return res.status(201).json({
      message: "Account created successfully.",
      token,
      user: formatUser(user)
    });

  } catch (error) {
    console.error("Registration error:", error.message);

    if (error.code === 11000) {
      return res.status(409).json({
        message: "An account with this email already exists."
      });
    }

    return res.status(500).json({
      message: "Unable to create account."
    });
  }
});

// LOGIN
app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        message: "Enter your email and password."
      });
    }

    const cleanEmail = String(email).trim().toLowerCase();

    if (!isValidEmail(cleanEmail)) {
      return res.status(400).json({
        message: "Please enter a valid email address."
      });
    }

    const user = await User.findOne({
      email: cleanEmail
    }).select("+password");

    if (!user) {
      return res.status(401).json({
        message: "Invalid email or password."
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.password
    );

    if (!passwordMatches) {
      return res.status(401).json({
        message: "Invalid email or password."
      });
    }

    const token = createToken(user);

    return res.json({
      message: "Login successful.",
      token,
      user: formatUser(user)
    });

  } catch (error) {
    console.error("Login error:", error.message);

    return res.status(500).json({
      message: "Unable to log in."
    });
  }
});

// CHECK LOGIN SESSION
app.get("/api/auth/me", authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);

    if (!user) {
      return res.status(401).json({
        message: "Account not found."
      });
    }

    return res.json({
      user: formatUser(user)
    });

  } catch (error) {
    console.error("Session verification error:", error.message);

    return res.status(500).json({
      message: "Unable to verify account."
    });
  }
});

app.patch("/api/auth/profile", authenticateToken, async (req, res) => {
  try {
    const body = req.body || {};
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string"
      ? body.email.trim().toLowerCase()
      : "";

    if (!name || name.length > 80) {
      return res.status(400).json({
        message: "Name must be between 1 and 80 characters."
      });
    }

    if (email.length > 254 || !isValidEmail(email)) {
      return res.status(400).json({
        message: "Please enter a valid email address."
      });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: "Account not found." });
    }

    user.name = name;
    user.email = email;
    await user.save();

    return res.json({
      message: "Profile updated successfully.",
      token: createToken(user),
      user: formatUser(user)
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "An account with this email already exists."
      });
    }

    console.error("Profile update error:", error.message);
    return res.status(500).json({
      message: "Unable to update profile."
    });
  }
});

app.put("/api/auth/password", authenticateToken, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};

    if (typeof currentPassword !== "string" || typeof newPassword !== "string") {
      return res.status(400).json({
        message: "Enter your current password and a new password."
      });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({
        message: "New password must contain at least 8 characters."
      });
    }

    const user = await User.findById(req.user.id).select("+password");
    if (!user) {
      return res.status(404).json({ message: "Account not found." });
    }

    const currentMatches = await bcrypt.compare(currentPassword, user.password);
    if (!currentMatches) {
      return res.status(400).json({
        message: "Current password is incorrect."
      });
    }

    const unchanged = await bcrypt.compare(newPassword, user.password);
    if (unchanged) {
      return res.status(400).json({
        message: "Choose a new password that is different from your current one."
      });
    }

    user.password = await bcrypt.hash(newPassword, 12);
    await user.save();

    return res.json({ message: "Password changed successfully." });
  } catch (error) {
    console.error("Password update error:", error.message);
    return res.status(500).json({
      message: "Unable to change password."
    });
  }
});

app.patch("/api/auth/preferences", authenticateToken, async (req, res) => {
  try {
    const updates = req.body || {};
    const allowed = ["theme", "focusDuration", "breakDuration"];

    if (!Object.keys(updates).length || Object.keys(updates).some(key => !allowed.includes(key))) {
      return res.status(400).json({
        message: "Update one or more supported preferences."
      });
    }

    if (Object.prototype.hasOwnProperty.call(updates, "theme") &&
        !["dark", "light"].includes(updates.theme)) {
      return res.status(400).json({ message: "Choose a valid theme." });
    }

    if (Object.prototype.hasOwnProperty.call(updates, "focusDuration") &&
        (!Number.isInteger(updates.focusDuration) || updates.focusDuration < 1 || updates.focusDuration > 180)) {
      return res.status(400).json({
        message: "Focus duration must be from 1 to 180 minutes."
      });
    }

    if (Object.prototype.hasOwnProperty.call(updates, "breakDuration") &&
        (!Number.isInteger(updates.breakDuration) || updates.breakDuration < 1 || updates.breakDuration > 60)) {
      return res.status(400).json({
        message: "Break duration must be from 1 to 60 minutes."
      });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: "Account not found." });
    }

    for (const key of Object.keys(updates)) {
      user.preferences[key] = updates[key];
    }
    await user.save();

    return res.json({
      message: "Preferences saved.",
      preferences: formatUser(user).preferences
    });
  } catch (error) {
    console.error("Preference update error:", error.message);
    return res.status(500).json({
      message: "Unable to save preferences."
    });
  }
});

app.get("/api/habits", authenticateToken, async (req, res) => {
  try {
    const habits = await Habit.find({ userId: req.user.id })
      .sort({ createdAt: -1 });
    return res.json(habits.map(formatHabit));
  } catch (error) {
    console.error("Get habits error:", error.message);
    return res.status(500).json({ message: "Unable to fetch habits." });
  }
});

app.post("/api/habits", authenticateToken, async (req, res) => {
  try {
    const body = req.body || {};
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const description = typeof body.description === "string"
      ? body.description.trim()
      : "";

    if (!name || name.length > 80) {
      return res.status(400).json({
        message: "Habit name must be between 1 and 80 characters."
      });
    }
    if (description.length > 240) {
      return res.status(400).json({
        message: "Habit description must be 240 characters or fewer."
      });
    }

    const habit = await Habit.create({
      userId: req.user.id,
      name,
      description
    });
    return res.status(201).json(formatHabit(habit));
  } catch (error) {
    console.error("Create habit error:", error.message);
    return res.status(500).json({ message: "Unable to create habit." });
  }
});

app.patch("/api/habits/:id", authenticateToken, async (req, res) => {
  try {
    const body = req.body || {};
    const updates = {};
    if (Object.prototype.hasOwnProperty.call(body, "name")) {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name || name.length > 80) {
        return res.status(400).json({
          message: "Habit name must be between 1 and 80 characters."
        });
      }
      updates.name = name;
    }

    if (Object.prototype.hasOwnProperty.call(body, "description")) {
      if (typeof body.description !== "string" || body.description.length > 240) {
        return res.status(400).json({
          message: "Habit description must be 240 characters or fewer."
        });
      }
      updates.description = body.description.trim();
    }

    if (!Object.keys(updates).length) {
      return res.status(400).json({ message: "Provide habit changes to save." });
    }

    const habit = await Habit.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!habit) {
      return res.status(404).json({ message: "Habit not found." });
    }
    return res.json(formatHabit(habit));
  } catch (error) {
    console.error("Update habit error:", error.message);
    return res.status(400).json({ message: "Unable to update habit." });
  }
});

app.patch("/api/habits/:id/completion", authenticateToken, async (req, res) => {
  try {
    const { date, completed } = req.body || {};
    const parsedDate = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? new Date(`${date}T00:00:00.000Z`)
      : null;
    if (!parsedDate || !Number.isFinite(parsedDate.getTime()) ||
        parsedDate.toISOString().slice(0, 10) !== date ||
        typeof completed !== "boolean") {
      return res.status(400).json({
        message: "Provide a valid date and completion state."
      });
    }

    const habit = await Habit.findOne({
      _id: req.params.id,
      userId: req.user.id
    });
    if (!habit) {
      return res.status(404).json({ message: "Habit not found." });
    }

    const index = habit.completions.findIndex(entry => entry.date === date);
    if (completed && index === -1) {
      habit.completions.push({ date, completedAt: new Date() });
    } else if (!completed && index !== -1) {
      habit.completions.splice(index, 1);
    }

    await habit.save();
    return res.json(formatHabit(habit));
  } catch (error) {
    console.error("Habit completion error:", error.message);
    return res.status(400).json({
      message: "Unable to update habit completion."
    });
  }
});

app.delete("/api/habits/:id", authenticateToken, async (req, res) => {
  try {
    const habit = await Habit.findOneAndDelete({
      _id: req.params.id,
      userId: req.user.id
    });
    if (!habit) {
      return res.status(404).json({ message: "Habit not found." });
    }
    return res.json({ message: "Habit deleted." });
  } catch (error) {
    console.error("Delete habit error:", error.message);
    return res.status(400).json({ message: "Unable to delete habit." });
  }
});

app.get("/api/focus-sessions", authenticateToken, async (req, res) => {
  try {
    const sessions = await FocusSession.find({ userId: req.user.id })
      .sort({ completedAt: -1 })
      .limit(50)
      .lean();
    return res.json(sessions.map(session => ({
      id: session._id.toString(),
      durationMinutes: session.durationMinutes,
      startedAt: session.startedAt,
      completedAt: session.completedAt
    })));
  } catch (error) {
    console.error("Get focus sessions error:", error.message);
    return res.status(500).json({
      message: "Unable to fetch focus session history."
    });
  }
});

app.post("/api/focus-sessions", authenticateToken, async (req, res) => {
  try {
    const { durationMinutes, startedAt } = req.body || {};
    const startDate = typeof startedAt === "string" ? new Date(startedAt) : new Date(NaN);
    const now = Date.now();

    if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 180 ||
        !Number.isFinite(startDate.getTime()) ||
        startDate.getTime() > now + 60_000 ||
        startDate.getTime() < now - 4 * 60 * 60 * 1000) {
      return res.status(400).json({
        message: "Focus session details are invalid."
      });
    }

    const session = await FocusSession.create({
      userId: req.user.id,
      durationMinutes,
      startedAt: startDate,
      completedAt: new Date(now)
    });
    return res.status(201).json({
      id: session._id.toString(),
      durationMinutes: session.durationMinutes,
      startedAt: session.startedAt,
      completedAt: session.completedAt
    });
  } catch (error) {
    console.error("Save focus session error:", error.message);
    return res.status(400).json({
      message: "Unable to save focus session."
    });
  }
});

app.get("/api/export", authenticateToken, async (req, res) => {
  try {
    const [user, tasks, habits, focusSessions] = await Promise.all([
      User.findById(req.user.id),
      Task.find({ userId: req.user.id }).sort({ order: 1, createdAt: -1 }),
      Habit.find({ userId: req.user.id }).sort({ createdAt: -1 }),
      FocusSession.find({ userId: req.user.id }).sort({ completedAt: -1 })
    ]);

    if (!user) {
      return res.status(404).json({ message: "Account not found." });
    }

    const categories = [...new Set([
      "College",
      "Personal",
      "Projects",
      "Work",
      "Other",
      ...tasks.map(task => task.category || "Other")
    ])].sort();

    res.set("Cache-Control", "no-store");
    return res.json({
      format: "taskflow-backup",
      version: 1,
      exportedAt: new Date().toISOString(),
      user: {
        name: user.name,
        email: user.email
      },
      preferences: formatUser(user).preferences,
      categories,
      tasks: tasks.map(formatTask),
      habits: habits.map(formatHabit),
      focusSessions: focusSessions.map(session => ({
        id: session._id.toString(),
        durationMinutes: session.durationMinutes,
        startedAt: session.startedAt,
        completedAt: session.completedAt
      }))
    });
  } catch (error) {
    console.error("JSON export error:", error.message);
    return res.status(500).json({ message: "Unable to prepare your JSON backup." });
  }
});

function csvField(value) {
  let text = value == null ? "" : String(value);
  if (/^[\t\r ]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

app.get("/api/export/tasks.csv", authenticateToken, async (req, res) => {
  try {
    const tasks = await Task.find({ userId: req.user.id })
      .sort({ order: 1, createdAt: -1 });
    const headers = [
      "id",
      "title",
      "priority",
      "category",
      "tags",
      "deadline",
      "daily",
      "completed",
      "completedAt",
      "archived",
      "subtasks"
    ];
    const rows = tasks.map(task => {
      const formatted = formatTask(task);
      return [
        formatted.id,
        formatted.title,
        formatted.priority,
        formatted.category,
        (formatted.tags || []).join("; "),
        formatted.date,
        formatted.daily,
        formatted.completed,
        formatted.completedOn,
        formatted.archived,
        JSON.stringify((formatted.subtasks || []).map(subtask => ({
          title: subtask.title,
          completed: subtask.completed
        })))
      ];
    });
    const csv = [headers, ...rows]
      .map(row => row.map(csvField).join(","))
      .join("\r\n");
    const filename = `taskflow-tasks-${new Date().toISOString().slice(0, 10)}.csv`;

    res.set("Cache-Control", "no-store");
    res.type("text/csv");
    res.attachment(filename);
    return res.send(`\uFEFF${csv}`);
  } catch (error) {
    console.error("CSV export error:", error.message);
    return res.status(500).json({ message: "Unable to export your tasks as CSV." });
  }
});

// FORMAT TASK
function formatTask(task) {
  return {
    id: task._id.toString(),
    title: task.title,
    priority: task.priority,
    category: task.category,
    tags: task.tags || [],
    date: task.date || "",
    daily: task.daily,
    completed: task.completed,
    completedOn: task.completedOn,
    archived: task.archived,

    subtasks: (task.subtasks || []).map(subtask => ({
      id: subtask._id.toString(),
      title: subtask.title,
      completed: subtask.completed
    })),

    order: task.order,
    createdAt: task.createdAt
  };
}

// GET TASKS
app.get("/api/tasks", authenticateToken, async (req, res) => {
  try {
    const tasks = await Task.find({
      userId: req.user.id
    }).sort({
      order: 1,
      createdAt: -1
    });

    return res.json(tasks.map(formatTask));

  } catch (error) {
    console.error("Get tasks error:", error.message);

    return res.status(500).json({
      message: "Unable to fetch tasks."
    });
  }
});

// CREATE TASK
app.post("/api/tasks", authenticateToken, async (req, res) => {
  try {
    const {
      title,
      priority,
      category,
      tags,
      date,
      daily,
      subtasks
    } = req.body;

    if (!title || !String(title).trim()) {
      return res.status(400).json({
        message: "Task title is required."
      });
    }

    if (!daily && !date) {
      return res.status(400).json({
        message: "A deadline is required for non-daily tasks."
      });
    }

    const task = await Task.create({
      userId: req.user.id,
      title: String(title).trim(),
      priority,
      category,
      tags,
      date: daily ? "" : date,
      daily,
      subtasks
    });

    return res.status(201).json(formatTask(task));

  } catch (error) {
    console.error("Create task error:", error.message);

    return res.status(400).json({
      message: error.message || "Unable to create task."
    });
  }
});

// UPDATE TASK
app.put("/api/tasks/:id", authenticateToken, async (req, res) => {
  try {
    const allowedFields = [
      "title",
      "priority",
      "category",
      "tags",
      "date",
      "daily",
      "completed",
      "completedOn",
      "archived",
      "subtasks",
      "order"
    ];

    const updates = {};

    allowedFields.forEach(field => {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) {
        updates[field] = req.body[field];
      }
    });

    if (updates.daily === true) {
      updates.date = "";
    }

    const task = await Task.findOneAndUpdate(
      {
        _id: req.params.id,
        userId: req.user.id
      },
      {
        $set: updates
      },
      {
        new: true,
        runValidators: true
      }
    );

    if (!task) {
      return res.status(404).json({
        message: "Task not found."
      });
    }

    return res.json(formatTask(task));

  } catch (error) {
    console.error("Update task error:", error.message);

    return res.status(400).json({
      message: error.message || "Unable to update task."
    });
  }
});

// DELETE TASK
app.delete("/api/tasks/:id", authenticateToken, async (req, res) => {
  try {
    const task = await Task.findOneAndDelete({
      _id: req.params.id,
      userId: req.user.id
    });

    if (!task) {
      return res.status(404).json({
        message: "Task not found."
      });
    }

    return res.json({
      message: "Task deleted successfully."
    });

  } catch (error) {
    console.error("Delete task error:", error.message);

    return res.status(400).json({
      message: "Unable to delete task."
    });
  }
});

// HOME ROUTE
app.get("/", (req, res) => {
  res.send("TaskFlow backend is running.");
});

if (isMainModule) {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is missing from .env");
  }

  const PORT = process.env.PORT || 5000;

  mongoose.connect(process.env.MONGO_URI)
    .then(() => {
      console.log("MongoDB connected successfully!");

      app.listen(PORT, () => {
        console.log(`TaskFlow server running at http://localhost:${PORT}`);
      });
    })
    .catch(error => {
      console.error("MongoDB connection failed:", error.message);
    });
}

module.exports = {
  app,
  User,
  Task,
  Habit,
  FocusSession,
  createToken
};
