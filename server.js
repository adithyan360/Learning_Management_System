const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const bcrypt = require('bcrypt');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

// MySQL Database Connection Setup
const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root', // Change this to your MySQL username
    password: process.env.DB_PASSWORD || '', // Change this to your MySQL password
    multipleStatements: true
};

// Global db variable (will be initialized)
let db;

// Create initial connection without database to create it
const setupConnection = mysql.createConnection(dbConfig);

setupConnection.connect((err) => {
    if (err) {
        console.error('Error connecting to MySQL:', err);
        return;
    }
    console.log('Connected to MySQL server');
    
    // Create database if it doesn't exist
    setupConnection.query('CREATE DATABASE IF NOT EXISTS login_db', (err) => {
        if (err) {
            console.error('Error creating database:', err);
            setupConnection.end();
            return;
        }
        console.log('Database "login_db" ready');
        
        // Close setup connection
        setupConnection.end();
        
        // Now connect to the database
        initializeDatabase();
    });
});

// Initialize database connection and create table
function initializeDatabase() {
    db = mysql.createConnection({
        host: process.env.DB_HOST || 'localhost',
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        database: 'login_db'
    });
    
    db.connect((err) => {
        if (err) {
            console.error('Error connecting to database:', err);
            console.error('Server will not start. Please check your MySQL connection and credentials.');
            process.exit(1);
            return;
        }
        console.log('Connected to login_db database');
        
        // Create users table if it doesn't exist
        const createUsersTableQuery = `
            CREATE TABLE IF NOT EXISTS users (
                id INT AUTO_INCREMENT PRIMARY KEY,
                username VARCHAR(50) UNIQUE NOT NULL,
                password VARCHAR(255) NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                last_login TIMESTAMP NULL,
                remember_me BOOLEAN DEFAULT FALSE
            )
        `;
        
        // Create courses table
        const createCoursesTableQuery = `
            CREATE TABLE IF NOT EXISTS courses (
                id VARCHAR(50) PRIMARY KEY,
                title VARCHAR(255) NOT NULL,
                tag VARCHAR(50) NOT NULL,
                level VARCHAR(50) NOT NULL,
                duration VARCHAR(20) NOT NULL,
                price DECIMAL(10,2) NOT NULL,
                lessons INT NOT NULL,
                youtube_id VARCHAR(50) NOT NULL,
                thumbnail VARCHAR(10) NOT NULL,
                description TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `;
        
        // Create user_courses table for purchases
        const createUserCoursesTableQuery = `
            CREATE TABLE IF NOT EXISTS user_courses (
                id INT AUTO_INCREMENT PRIMARY KEY,
                user_id INT NOT NULL,
                course_id VARCHAR(50) NOT NULL,
                payment_id INT NULL,
                purchased_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
                UNIQUE KEY unique_user_course (user_id, course_id)
            )
        `;
        
        // Create payments table
        const createPaymentsTableQuery = `
            CREATE TABLE IF NOT EXISTS payments (
                id INT AUTO_INCREMENT PRIMARY KEY,
                user_id INT NOT NULL,
                course_id VARCHAR(50) NOT NULL,
                amount DECIMAL(10,2) NOT NULL,
                payment_method VARCHAR(50) NOT NULL,
                card_last_four VARCHAR(4) NULL,
                status ENUM('pending', 'completed', 'failed') DEFAULT 'pending',
                transaction_id VARCHAR(100) UNIQUE NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                completed_at TIMESTAMP NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
            )
        `;
        
        // Create all tables
        db.query(createUsersTableQuery, (err) => {
            if (err) {
                console.error('Error creating users table:', err);
            } else {
                console.log('Table "users" ready');
            }
            
            db.query(createCoursesTableQuery, (err) => {
                if (err) {
                    console.error('Error creating courses table:', err);
                } else {
                    console.log('Table "courses" ready');
                    // Insert default courses
                    insertDefaultCourses();
                }
                
                db.query(createUserCoursesTableQuery, (err) => {
                    if (err) {
                        console.error('Error creating user_courses table:', err);
                    } else {
                        console.log('Table "user_courses" ready');
                    }
                    
                    db.query(createPaymentsTableQuery, (err) => {
                        if (err) {
                            console.error('Error creating payments table:', err);
                        } else {
                            console.log('Table "payments" ready');
                        }
                        
                        // Start server after all tables are created
                        startServer();
                    });
                });
            });
        });
    });
    
    // Handle connection errors
    db.on('error', (err) => {
        console.error('Database connection error:', err);
        if (err.code === 'PROTOCOL_CONNECTION_LOST') {
            console.log('Database connection lost. Please restart the server.');
        }
    });
}

// Start server function
function startServer() {
    app.listen(PORT, () => {
        console.log(`Server is running on http://localhost:${PORT}`);
        console.log('Database is ready. You can now use the login/signup system.');
    });
}

// Serve the login page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Serve the signup page
app.get('/signup', (req, res) => {
    res.sendFile(path.join(__dirname, 'signup.html'));
});

// Serve home page
app.get('/home', (req, res) => {
    res.sendFile(path.join(__dirname, 'home.html'));
});

// Serve dashboard page
app.get('/dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, 'dashboard.html'));
});

// Serve home page (alternative route)
app.get('/home.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'home.html'));
});

// Serve dashboard page (alternative route)
app.get('/dashboard.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'dashboard.html'));
});

// Serve payment page
app.get('/payment', (req, res) => {
    res.sendFile(path.join(__dirname, 'payment.html'));
});

// Login API endpoint
app.post('/api/login', async (req, res) => {
    const { username, password, rememberMe } = req.body;
    
    if (!username || !password) {
        return res.status(400).json({ 
            success: false, 
            message: 'Username and password are required' 
        });
    }
    
    // Check if database is ready
    if (!db) {
        return res.status(503).json({ 
            success: false, 
            message: 'Database not ready. Please try again in a moment.' 
        });
    }
    
    try {
        // Ensure we're using the correct database
        db.query('USE login_db', (useErr) => {
            if (useErr) {
                console.error('Error using database:', useErr);
            }
        });
        
        // Check if user exists
        const query = 'SELECT * FROM users WHERE username = ?';
        db.query(query, [username], async (err, results) => {
            if (err) {
                console.error('Database error:', err);
                return res.status(500).json({ 
                    success: false, 
                    message: 'Database error occurred' 
                });
            }
            
            if (results.length === 0) {
                // User doesn't exist, create new user (for demo purposes)
                // In production, you might want to separate registration
                const hashedPassword = await bcrypt.hash(password, 10);
                const insertQuery = 'INSERT INTO users (username, password, remember_me, last_login) VALUES (?, ?, ?, NOW())';
                
                db.query(insertQuery, [username, hashedPassword, rememberMe || false], (err, result) => {
                    if (err) {
                        console.error('Error creating user:', err);
                        return res.status(500).json({ 
                            success: false, 
                            message: 'Error creating user account' 
                        });
                    }
                    
                    return res.json({ 
                        success: true, 
                        message: 'Account created and logged in successfully',
                        user: { id: result.insertId, username: username }
                    });
                });
            } else {
                // User exists, verify password
                const user = results[0];
                const passwordMatch = await bcrypt.compare(password, user.password);
                
                if (!passwordMatch) {
                    return res.status(401).json({ 
                        success: false, 
                        message: 'Invalid username or password' 
                    });
                }
                
                // Update last login and remember_me
                const updateQuery = 'UPDATE users SET last_login = NOW(), remember_me = ? WHERE id = ?';
                db.query(updateQuery, [rememberMe || false, user.id], (err) => {
                    if (err) {
                        console.error('Error updating user:', err);
                    }
                });
                
                return res.json({ 
                    success: true, 
                    message: 'Login successful',
                    user: { id: user.id, username: user.username }
                });
            }
        });
    } catch (error) {
        console.error('Login error:', error);
        return res.status(500).json({ 
            success: false, 
            message: 'An error occurred during login' 
        });
    }
});

// Registration endpoint
app.post('/api/register', async (req, res) => {
    const { username, password } = req.body;
    
    if (!username || !password) {
        return res.status(400).json({ 
            success: false, 
            message: 'Username and password are required' 
        });
    }
    
    if (username.length < 3) {
        return res.status(400).json({ 
            success: false, 
            message: 'Username must be at least 3 characters long' 
        });
    }
    
    if (password.length < 6) {
        return res.status(400).json({ 
            success: false, 
            message: 'Password must be at least 6 characters long' 
        });
    }
    
    if (!db) {
        return res.status(503).json({ 
            success: false, 
            message: 'Database not ready. Please try again in a moment.' 
        });
    }
    
    try {
        // Check if user already exists
        const checkQuery = 'SELECT * FROM users WHERE username = ?';
        db.query(checkQuery, [username], async (err, results) => {
            if (err) {
                console.error('Database error:', err);
                return res.status(500).json({ 
                    success: false, 
                    message: 'Database error occurred: ' + err.message 
                });
            }
            
            if (results.length > 0) {
                return res.status(409).json({ 
                    success: false, 
                    message: 'Username already exists' 
                });
            }
            
            // Create new user
            try {
                const hashedPassword = await bcrypt.hash(password, 10);
                const insertQuery = 'INSERT INTO users (username, password) VALUES (?, ?)';
                
                db.query(insertQuery, [username, hashedPassword], (err, result) => {
                    if (err) {
                        console.error('Error creating user:', err);
                        return res.status(500).json({ 
                            success: false, 
                            message: 'Error creating user account: ' + err.message 
                        });
                    }
                    
                    return res.json({ 
                        success: true, 
                        message: 'Account created successfully',
                        user: { id: result.insertId, username: username }
                    });
                });
            } catch (hashError) {
                console.error('Password hashing error:', hashError);
                return res.status(500).json({ 
                    success: false, 
                    message: 'Error processing password' 
                });
            }
        });
    } catch (error) {
        console.error('Registration error:', error);
        return res.status(500).json({ 
            success: false, 
            message: 'An error occurred during registration: ' + error.message 
        });
    }
});

// Insert default courses
function insertDefaultCourses() {
    const defaultCourses = [
        {
            id: 'web-dev',
            title: 'Full Stack Web Development',
            tag: 'FULL STACK',
            level: 'Intermediate',
            duration: '24h 30m',
            price: 89,
            lessons: 52,
            youtube_id: 'f0X1Tl8aHtA',
            thumbnail: '🌐',
            description: 'Master modern web development with React, Node.js, MongoDB, and deploy to production.'
        },
        {
            id: 'ai-python',
            title: 'AI & Machine Learning with Python',
            tag: 'AI/ML',
            level: 'Advanced',
            duration: '32h 15m',
            price: 129,
            lessons: 68,
            youtube_id: 'aircAruvnKk',
            thumbnail: '🤖',
            description: 'Deep dive into neural networks, computer vision, NLP, and deploy AI models to production.'
        },
        {
            id: 'ui-ux-pro',
            title: 'Professional UI/UX Design',
            tag: 'DESIGN',
            level: 'Intermediate',
            duration: '18h 45m',
            price: 79,
            lessons: 42,
            youtube_id: 'c9Wg6Cb_YlU',
            thumbnail: '🎨',
            description: 'Master Figma, user research, prototyping, and design systems for modern applications.'
        },
        {
            id: 'cloud-architect',
            title: 'Cloud Architecture & AWS',
            tag: 'CLOUD',
            level: 'Advanced',
            duration: '28h 20m',
            price: 119,
            lessons: 58,
            youtube_id: 'ubCNZRNjhyo',
            thumbnail: '☁️',
            description: 'Become AWS certified and build scalable cloud infrastructure with microservices.'
        },
        {
            id: 'mobile-native',
            title: 'iOS & Android Development',
            tag: 'MOBILE',
            level: 'Intermediate',
            duration: '26h 10m',
            price: 99,
            lessons: 48,
            youtube_id: 'VozPNrt-LfE',
            thumbnail: '📱',
            description: 'Build native mobile apps with Swift, Kotlin, and publish to App Store & Play Store.'
        },
        {
            id: 'blockchain-dev',
            title: 'Blockchain & Smart Contracts',
            tag: 'BLOCKCHAIN',
            level: 'Advanced',
            duration: '30h 45m',
            price: 149,
            lessons: 62,
            youtube_id: 'M576WGiDBdQ',
            thumbnail: '⛓️',
            description: 'Master Solidity, Web3, DeFi protocols, and build decentralized applications.'
        },
        {
            id: 'cybersec-expert',
            title: 'Cybersecurity & Ethical Hacking',
            tag: 'SECURITY',
            level: 'Advanced',
            duration: '25h 30m',
            price: 109,
            lessons: 54,
            youtube_id: 'U_P23SqJaDc',
            thumbnail: '🔒',
            description: 'Learn penetration testing, network security, and become a certified ethical hacker.'
        },
        {
            id: 'devops-master',
            title: 'DevOps Engineering Mastery',
            tag: 'DEVOPS',
            level: 'Advanced',
            duration: '27h 15m',
            price: 115,
            lessons: 56,
            youtube_id: 'Xrgk023l4lI',
            thumbnail: '⚙️',
            description: 'Master Docker, Kubernetes, CI/CD, monitoring, and infrastructure as code.'
        },
        {
            id: 'game-unity',
            title: '3D Game Development with Unity',
            tag: 'GAMEDEV',
            level: 'Intermediate',
            duration: '22h 40m',
            price: 85,
            lessons: 46,
            youtube_id: 'XtQMytORBmM',
            thumbnail: '🎮',
            description: 'Create immersive 3D games with Unity, C#, physics, and publish to multiple platforms.'
        },
        {
            id: 'data-analytics',
            title: 'Data Science & Analytics',
            tag: 'DATA',
            level: 'Intermediate',
            duration: '21h 25m',
            price: 89,
            lessons: 44,
            youtube_id: 'ua-CiDNNj30',
            thumbnail: '📊',
            description: 'Master Python, SQL, Tableau, and machine learning for data-driven insights.'
        },
        {
            id: 'digital-marketing-pro',
            title: 'Digital Marketing & Growth',
            tag: 'MARKETING',
            level: 'Beginner',
            duration: '16h 30m',
            price: 69,
            lessons: 38,
            youtube_id: 'bixR-KIJKYM',
            thumbnail: '📈',
            description: 'Master SEO, PPC, social media, email marketing, and growth hacking strategies.'
        },
        {
            id: 'flutter-expert',
            title: 'Flutter & Dart Mastery',
            tag: 'MOBILE',
            level: 'Advanced',
            duration: '23h 20m',
            price: 95,
            lessons: 50,
            youtube_id: 'x0uinJvhNxI',
            thumbnail: '🦋',
            description: 'Build production-ready cross-platform apps with advanced Flutter techniques.'
        },
        {
            id: 'python-backend',
            title: 'Python Backend Development',
            tag: 'BACKEND',
            level: 'Intermediate',
            duration: '20h 15m',
            price: 79,
            lessons: 42,
            youtube_id: 'rfscVS0vtbw',
            thumbnail: '🐍',
            description: 'Build scalable APIs with Django, FastAPI, PostgreSQL, and deploy to production.'
        },
        {
            id: 'react-advanced',
            title: 'Advanced React & Next.js',
            tag: 'FRONTEND',
            level: 'Advanced',
            duration: '19h 45m',
            price: 89,
            lessons: 40,
            youtube_id: 'Sklc_fQBmcs',
            thumbnail: '⚛️',
            description: 'Master React hooks, state management, SSR with Next.js, and performance optimization.'
        },
        {
            id: 'nodejs-microservices',
            title: 'Node.js Microservices',
            tag: 'BACKEND',
            level: 'Advanced',
            duration: '24h 50m',
            price: 105,
            lessons: 52,
            youtube_id: 'CnxjnoCNapc',
            thumbnail: '🟢',
            description: 'Build scalable microservices architecture with Node.js, Docker, and message queues.'
        },
        {
            id: 'typescript-pro',
            title: 'TypeScript for Professionals',
            tag: 'PROGRAMMING',
            level: 'Intermediate',
            duration: '15h 30m',
            price: 65,
            lessons: 32,
            youtube_id: 'BwuLxPH8IDs',
            thumbnail: '📘',
            description: 'Master TypeScript, advanced types, decorators, and build type-safe applications.'
        },
        {
            id: 'vue-nuxt',
            title: 'Vue.js & Nuxt.js Complete',
            tag: 'FRONTEND',
            level: 'Intermediate',
            duration: '18h 20m',
            price: 75,
            lessons: 38,
            youtube_id: 'FXpIoQ_rT_c',
            thumbnail: '💚',
            description: 'Build modern web applications with Vue 3, Composition API, and Nuxt.js framework.'
        },
        {
            id: 'rust-systems',
            title: 'Systems Programming with Rust',
            tag: 'PROGRAMMING',
            level: 'Advanced',
            duration: '22h 10m',
            price: 99,
            lessons: 46,
            youtube_id: 'zF34dRivLOw',
            thumbnail: '🦀',
            description: 'Master memory-safe systems programming with Rust for high-performance applications.'
        }
    ];
    
    defaultCourses.forEach(course => {
        const insertQuery = `
            INSERT IGNORE INTO courses 
            (id, title, tag, level, duration, price, lessons, youtube_id, thumbnail, description) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        
        db.query(insertQuery, [
            course.id, course.title, course.tag, course.level, 
            course.duration, course.price, course.lessons, 
            course.youtube_id, course.thumbnail, course.description
        ], (err) => {
            if (err) {
                console.error(`Error inserting course ${course.id}:`, err);
            }
        });
    });
}

// API endpoint to get all courses
app.get('/api/courses', (req, res) => {
    if (!db) {
        return res.status(503).json({ 
            success: false, 
            message: 'Database not ready' 
        });
    }
    
    const query = 'SELECT * FROM courses ORDER BY created_at DESC';
    db.query(query, (err, results) => {
        if (err) {
            console.error('Error fetching courses:', err);
            return res.status(500).json({ 
                success: false, 
                message: 'Error fetching courses' 
            });
        }
        
        res.json({ 
            success: true, 
            courses: results 
        });
    });
});

// API endpoint to initiate purchase (redirect to payment)
app.post('/api/purchase', (req, res) => {
    const { userId, courseId } = req.body;
    
    if (!userId || !courseId) {
        return res.status(400).json({ 
            success: false, 
            message: 'User ID and Course ID are required' 
        });
    }
    
    if (!db) {
        return res.status(503).json({ 
            success: false, 
            message: 'Database not ready' 
        });
    }
    
    // Check if course exists
    const checkCourseQuery = 'SELECT * FROM courses WHERE id = ?';
    db.query(checkCourseQuery, [courseId], (err, courseResults) => {
        if (err) {
            console.error('Error checking course:', err);
            return res.status(500).json({ 
                success: false, 
                message: 'Database error' 
            });
        }
        
        if (courseResults.length === 0) {
            return res.status(404).json({ 
                success: false, 
                message: 'Course not found' 
            });
        }
        
        // Check if user already purchased this course
        const checkPurchaseQuery = 'SELECT * FROM user_courses WHERE user_id = ? AND course_id = ?';
        db.query(checkPurchaseQuery, [userId, courseId], (err, purchaseResults) => {
            if (err) {
                console.error('Error checking purchase:', err);
                return res.status(500).json({ 
                    success: false, 
                    message: 'Database error' 
                });
            }
            
            if (purchaseResults.length > 0) {
                return res.json({ 
                    success: true, 
                    message: 'Course already purchased',
                    redirect: '/dashboard',
                    course: courseResults[0]
                });
            }
            
            // Redirect to payment page
            res.json({ 
                success: true, 
                message: 'Redirecting to payment',
                redirect: '/payment',
                course: courseResults[0]
            });
        });
    });
});

// API endpoint to process payment
app.post('/api/process-payment', (req, res) => {
    const { userId, courseId, amount, paymentMethod, cardLastFour, cardName } = req.body;
    
    if (!userId || !courseId || !amount || !paymentMethod) {
        return res.status(400).json({ 
            success: false, 
            message: 'Missing required payment information' 
        });
    }
    
    if (!db) {
        return res.status(503).json({ 
            success: false, 
            message: 'Database not ready' 
        });
    }
    
    // Generate transaction ID
    const transactionId = 'TXN_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    
    // Insert payment record
    const insertPaymentQuery = `
        INSERT INTO payments (user_id, course_id, amount, payment_method, card_last_four, status, transaction_id, completed_at) 
        VALUES (?, ?, ?, ?, ?, 'completed', ?, NOW())
    `;
    
    db.query(insertPaymentQuery, [userId, courseId, amount, paymentMethod, cardLastFour, transactionId], (err, paymentResult) => {
        if (err) {
            console.error('Error recording payment:', err);
            return res.status(500).json({ 
                success: false, 
                message: 'Payment processing failed' 
            });
        }
        
        // Insert course enrollment (ignore if already exists)
        const insertEnrollmentQuery = 'INSERT IGNORE INTO user_courses (user_id, course_id) VALUES (?, ?)';
        db.query(insertEnrollmentQuery, [userId, courseId], (err, enrollmentResult) => {
            if (err) {
                console.error('Error recording enrollment:', err);
                return res.status(500).json({ 
                    success: false, 
                    message: 'Enrollment failed: ' + err.message 
                });
            }
            
            res.json({ 
                success: true, 
                message: 'Payment successful',
                transactionId: transactionId,
                paymentId: paymentResult.insertId
            });
        });
    });
});

// API endpoint to get user's purchased courses
app.get('/api/user/:userId/courses', (req, res) => {
    const { userId } = req.params;
    
    if (!db) {
        return res.status(503).json({ 
            success: false, 
            message: 'Database not ready' 
        });
    }
    
    const query = `
        SELECT c.*, uc.purchased_at 
        FROM courses c 
        JOIN user_courses uc ON c.id = uc.course_id 
        WHERE uc.user_id = ? 
        ORDER BY uc.purchased_at DESC
    `;
    
    db.query(query, [userId], (err, results) => {
        if (err) {
            console.error('Error fetching user courses:', err);
            return res.status(500).json({ 
                success: false, 
                message: 'Error fetching purchased courses' 
            });
        }
        
        res.json({ 
            success: true, 
            courses: results 
        });
    });
});

// API endpoint to get all enrollments with user details and payment info
app.get('/api/enrollments', (req, res) => {
    if (!db) {
        return res.status(503).json({ 
            success: false, 
            message: 'Database not ready' 
        });
    }
    
    const query = `
        SELECT 
            u.id as user_id,
            u.username,
            u.email,
            c.id as course_id,
            c.title as course_title,
            c.price,
            p.transaction_id,
            p.payment_method,
            p.card_last_four,
            p.status as payment_status,
            p.completed_at as payment_date,
            uc.purchased_at
        FROM user_courses uc
        JOIN users u ON uc.user_id = u.id
        JOIN courses c ON uc.course_id = c.id
        LEFT JOIN payments p ON p.user_id = u.id AND p.course_id = c.id
        ORDER BY uc.purchased_at DESC
    `;
    
    db.query(query, (err, results) => {
        if (err) {
            console.error('Error fetching enrollments:', err);
            return res.status(500).json({ 
                success: false, 
                message: 'Error fetching enrollments' 
            });
        }
        
        res.json({ 
            success: true, 
            enrollments: results 
        });
    });
});

// Server will start after database initialization (see startServer() function)

