require('dotenv').config();

const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const express = require('express');
const cors = require('cors');
const router = express.Router();
const { authenticateToken } = require('./middlewares/auth');
const User = require('./models/user.model');
const jwt = require('jsonwebtoken');
const app = express();
const axios = require('axios');

let dataHistoryQueue = [];
const MAX_HISTORY_SIZE = 100; // Keep the last 100 data points

const cookieParser = require("cookie-parser");
app.use(cookieParser());

const PORT = process.env.PORT || 5000;
app.use(express.json());
app.use(cors({ origin:"*" }));
const mongoURI = process.env.MONGODB_URI;

if (!mongoURI) {
    console.error("❌ CRITICAL ERROR: MONGODB_URI is completely missing from environment variables!");
} else {
    mongoose.connect(mongoURI)
    .then(() => {
        console.log("✅ MongoDB successfully connected!");
    })
    .catch(err => {
        console.error("❌ MongoDB connection failed:", err.message);
    });
}

const ANEDYA_CONFIG = {
    url: 'https://device.ap-in-1.anedya.io/v1/submitData', 
    connectionKey: process.env.ANEDYA_CONNECTION_KEY  // Your Node Connection Key
};

const PLATFORM_CONFIG = {
    // Note: This uses "api." instead of "device."
    baseUrl: 'https://api.ap-in-1.anedya.io/v1/data', 
    apiKey: process.env.ANEDYA_API_KEY, // Generate this in Project Settings -> API Keys
    nodeId: process.env.ANEDYA_NODE_ID    // From your dashboard URL
};

// Variable to keep track of the running loop
let intervalId = null;

// The function that actually sends the data
const pushDataToAnedya = async () => {
    // 1. Generate the random values first so we can save them locally AND send them
    const tempValue = Math.random() * (30 - 20) + 20;
    const humValue = Math.random() * (60 - 40) + 40;
    const currentTimestamp = Date.now(); // Standard Unix Timestamp

    const payload = {
        data: [
            { variable: "temperature", value: tempValue, timestamp: currentTimestamp },
            { variable: "humidity", value: humValue, timestamp: currentTimestamp }
        ]
    };

    try {
        await axios.post(ANEDYA_CONFIG.url, payload, {
            headers: {
                'Content-Type': 'application/json',
                'Auth-mode': 'key',
                'Authorization': ANEDYA_CONFIG.connectionKey
            }
        });
        
        // 2. ONLY push to local history if Anedya accepted it
        dataHistoryQueue.push({
            temperature: tempValue,
            humidity: humValue,
            time: new Date().toLocaleTimeString()
        });

        // 3. Keep the array from growing infinitely and crashing your server
        if (dataHistoryQueue.length > MAX_HISTORY_SIZE) {
            dataHistoryQueue.shift(); // Removes the oldest item from the front of the array
        }

        console.log(`[${new Date().toLocaleTimeString()}] Successfully pushed data!`);
    } catch (error) {
        console.error("Failed to post to Anedya:", error.response ? error.response.data : error.message);
    }
};

// Test Route
app.get("/hello", (req, res) => {
    res.send("Hello Yashraj! The IoT Dashboard API is running perfectly.");
});

// Login
app.post("/login", async(req, res) => {
    const {email, password} = req.body;
    if(!email || !password) {
        return res.status(400).json({ 
            error: true, message: "All fields are required"
        });
    }

    const user = await User.findOne({ email });
    if(!user) {
        return res.status(400).json({ error: true, message: "Email not exists" });
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if(!isPasswordValid) {
        return res.status(400).json({ error: true, message: "Invalid Credentials" });
    }

    const accessToken = jwt.sign({ id: user._id, role: user.role }, process.env.ACCESS_TOKEN_SECRET, { expiresIn: "2d" });
     
    res.status(200).json({ 
        error: false, user: { fullName: user.fullName, email: user.email }, message: "Login successful", accessToken
     });
});

// Create Account
app.post("/create-account", async(req, res) => {
    const {fullName, email, password, role} = req.body;
    if(!fullName || !email || !password) {
        return res.status(400).json({ 
            error: true, message: "All fields are required"
        });
    }

    const isUser = await User.findOne({ email });
    if(isUser) {
        return res.status(400).json({ error: true, message: "Email already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = new User({
        fullName,
        email,
        password: hashedPassword,
        role: role || "Viewer"
    });
    await user.save();

    const accessToken = jwt.sign({ id: user._id }, process.env.ACCESS_TOKEN_SECRET, { expiresIn: "2d" });
    res.status(201).json({ 
        error: false, user: { fullName: user.fullName, email: user.email }, message: "Account created successfully", accessToken
     });

});

// Post Data on Anedya
// --- ROUTE 1: TURN ON ---
router.get("/start", authenticateToken, async (req, res) => {
  try {
    if(req.user.role !== "Admin" && req.user.role !== "Operator") {
      return res.status(403).json({ error: "Admin or Operator access required" });
    }
    // Check if it's already running to prevent duplicate loops
    if (intervalId !== null) {
        return res.status(400).json({ message: "Dummy data generation is already running!" });
    }

    console.log("Starting data transmission every 1 seconds...");
    
    // Send the first point immediately, then start the loop
    pushDataToAnedya(); 
    intervalId = setInterval(pushDataToAnedya, 1000); // 1000 milliseconds = 1 second

    res.status(200).json({ message: "Started sending dummy data every 1 second." });

  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Internal Server Error" });
  }
});

// --- ROUTE 2: TURN OFF ---
router.get("/stop", authenticateToken, async (req, res) => {
  try {
    if(req.user.role !== "Admin" && req.user.role !== "Operator") {
      return res.status(403).json({ error: "Admin or Operator access required" });
    }
    // Check if there is actually a loop running to stop
    if (intervalId === null) {
        return res.status(400).json({ message: "Data generation is not currently running." });
    }

    console.log("Stopping data transmission...");
    
    // Stop the loop
    clearInterval(intervalId);
    intervalId = null; // Reset the variable

    res.status(200).json({ message: "Stopped sending dummy data." });

  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Internal Server Error" });
  }
});

// --- ROUTE 3: GET LATEST (REAL-TIME) DATA ---
router.get("/get-latest", authenticateToken, async (req, res) => {
  try {
      // 1. Prepare payloads for both temperature and humidity
      const tempPayload = {
          nodes: [PLATFORM_CONFIG.nodeId],
          variable: "temperature" 
      };
      const humPayload = {
          nodes: [PLATFORM_CONFIG.nodeId],
          variable: "humidity" 
      };

      const headers = {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'Authorization': `Bearer ${PLATFORM_CONFIG.apiKey}` 
      };

      // 2. Fetch both from Anedya simultaneously for better performance
      const [tempResponse, humResponse] = await Promise.all([
          axios.post(`${PLATFORM_CONFIG.baseUrl}/latest`, tempPayload, { headers }),
          axios.post(`${PLATFORM_CONFIG.baseUrl}/latest`, humPayload, { headers })
      ]);

      const tempData = tempResponse.data.data;
      const humData = humResponse.data.data;

      // 3. Check if we received valid data for both
      if (!tempData || Object.keys(tempData).length === 0 || 
          !humData || Object.keys(humData).length === 0) {
          return res.status(200).json({
              message: "No recent data available.",
              data: null
          });
      }

      // 4. Extract the actual data points (ignoring the Node ID keys)
      const latestTempPoint = Object.values(tempData)[0];
      const latestHumPoint = Object.values(humData)[0];

      // 5. Convert Anedya's Unix timestamp (seconds) to a formatted time string
      const dateObj = new Date(latestTempPoint.timestamp * 1000);
      const timeString = dateObj.toLocaleTimeString('en-US'); 

      // 6. Build the final formatted object exactly how you want it
      const formattedData = {
          temperature: latestTempPoint.value,
          humidity: latestHumPoint.value,
          time: timeString
      };

      res.status(200).json({
          message: "Successfully fetched latest data!",
          data: formattedData 
      });

  } catch (error) {
      console.error("Failed to fetch latest data:", error.response ? error.response.data : error.message);
      res.status(500).json({ error: "Failed to fetch from Anedya" });
  }
});

// --- ROUTE 4: GET HISTORICAL DATA (Local Queue) ---
router.get("/history", authenticateToken, async (req, res) => {
  try {
    if(req.user.role !== "Admin") {
      return res.status(403).json({ error: "Admin access required" });
    }
    // Simply return the array we've been building in memory
    res.status(200).json({
        message: `Successfully fetched last ${dataHistoryQueue.length} data points.`,
        limit: MAX_HISTORY_SIZE,
        data: dataHistoryQueue
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error" });
  }
});

// --- ROUTE 5: CHECK DEVICE STATUS (ACTIVE/OFFLINE) ---
router.get('/status', authenticateToken, async (req, res) => {
    const payload = {
        nodes: [PLATFORM_CONFIG.nodeId],
        variable: "temperature" 
    };

    try {
        if(req.user.role !== "Admin") {
            return res.status(403).json({ error: "Admin access required" });
        }
        const response = await axios.post(`${PLATFORM_CONFIG.baseUrl}/latest`, payload, {
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'Authorization': `Bearer ${PLATFORM_CONFIG.apiKey}`
            }
        });

        const responseData = response.data.data;

        if (!responseData || Object.keys(responseData).length === 0) {
             return res.status(200).json({ 
                 status: "🔴 Offline", 
                 message: "No data found for this device." 
             });
        }

        const latestDataPoint = Object.values(responseData)[0];

        const lastActivityMs = latestDataPoint.timestamp * 1000;
        const currentTimeMs = Date.now();
        
        const secondsSinceLastUpdate = Math.floor((currentTimeMs - lastActivityMs) / 1000);

        if (secondsSinceLastUpdate <= 10) {
            res.status(200).json({ 
                deviceStatus: "🟢 Active", 
                lastSeen: `${secondsSinceLastUpdate} seconds ago`,
                latestTemperature: latestDataPoint.value
            });
        } else {
            res.status(200).json({ 
                deviceStatus: "🔴 Offline", 
                lastSeen: `${secondsSinceLastUpdate} seconds ago`,
                message: "Device hasn't sent data recently."
            });
        }

    } catch (error) {
        console.error("Status Check Error:", error.response ? error.response.data : error.message);
        res.status(500).json({ error: "Failed to check device status" });
    }
});

app.use("/", router); // This will make your routes available at /api/start, /api/stop, etc.

app.listen(PORT, () => {
    console.log(`🚀 Server is running on port ${PORT}`);
});