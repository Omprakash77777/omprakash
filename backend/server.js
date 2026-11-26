
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const path = require("path");
const fs = require("fs");

// Supports .env in either the project root or backend folder.
const rootEnvPath = path.join(__dirname, "../.env");
const backendEnvPath = path.join(__dirname, ".env");

require("dotenv").config({
  path: fs.existsSync(rootEnvPath) ? rootEnvPath : backendEnvPath
});

const app = express();

app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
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
  }
}, {
  timestamps: true
});

const User = mongoose.model("User", userSchema);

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
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      }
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
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      }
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
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      }
    });

  } catch (error) {
    console.error("Session verification error:", error.message);

    return res.status(500).json({
      message: "Unable to verify account."
    });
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

// SERVER PORT
const PORT = process.env.PORT || 5000;

// CONNECT TO MONGODB AND START SERVER
mongoose.connect(process.env.MONGO_URI)
  .then(() => {
    console.log("MongoDB connected successfully!");

    app.listen(PORT, () => {
      console.log(`TaskFlow server running at http://localhost:${PORT}`);
    });
  })
  .catch(error => {
    console.error(
      "MongoDB connection failed:",
      error.message
    );
  });
