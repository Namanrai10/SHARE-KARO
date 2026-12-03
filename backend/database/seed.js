require('dotenv').config();

const bcrypt = require('bcryptjs');
const { pool } = require('../src/config/database');

const categories = [
  ['books', 'Books', 'किताबें'],
  ['electronics', 'Electronics', 'इलेक्ट्रॉनिक्स'],
  ['tools', 'Tools', 'औज़ार'],
  ['sports', 'Sports', 'खेल'],
  ['stationery', 'Stationery', 'स्टेशनरी'],
  ['kitchen', 'Kitchen', 'रसोई'],
  ['lab-equipment', 'Lab Equipment', 'लैब उपकरण'],
  ['others', 'Others', 'अन्य'],
];

const users = [
  { name: 'Aarav Sharma', email: 'admin@sharekaro.in', phone: '+919876543210', city: 'Delhi', college: 'University of Delhi', role: 'admin' },
  { name: 'Ananya Verma', email: 'ananya@example.com', phone: '+919876543211', city: 'Delhi', college: 'IIT Delhi', role: 'user' },
  { name: 'Rohan Mehta', email: 'rohan@example.com', phone: '+919876543212', city: 'Mumbai', college: 'IIT Bombay', role: 'user' },
  { name: 'Priya Nair', email: 'priya@example.com', phone: '+919876543213', city: 'Bengaluru', college: 'IISc Bengaluru', role: 'user' },
  { name: 'Kabir Singh', email: 'kabir@example.com', phone: '+919876543214', city: 'Jaipur', college: 'MNIT Jaipur', role: 'user' },
  { name: 'Ishita Das', email: 'ishita@example.com', phone: '+919876543215', city: 'Kolkata', college: 'Jadavpur University', role: 'user' },
];

const items = [
  ['calc-delhi', 'ananya@example.com', 'electronics', 'Scientific calculator', 'वैज्ञानिक कैलकुलेटर', 'Casio scientific calculator, tested and ready to use.', 15, 200, 'good', 'Delhi', 'Hauz Khas'],
  ['engineering-books-delhi', 'ananya@example.com', 'books', 'Engineering mathematics books', 'इंजीनियरिंग गणित की किताबें', 'Two useful first-year engineering mathematics textbooks.', 20, 150, 'good', 'Delhi', 'Hauz Khas'],
  ['badminton-delhi', 'ananya@example.com', 'sports', 'Badminton racket', 'बैडमिंटन रैकेट', 'Lightweight racket with a protective cover.', 25, 250, 'like_new', 'Delhi', 'Green Park'],
  ['soldering-delhi', 'ananya@example.com', 'tools', 'Soldering iron kit', 'सोल्डरिंग आयरन किट', 'Basic soldering kit for small electronics projects.', 35, 400, 'good', 'Delhi', 'Saket'],
  ['labcoat-delhi', 'ananya@example.com', 'lab-equipment', 'Lab coat', 'लैब कोट', 'Clean, medium-size cotton lab coat.', 10, 100, 'good', 'Delhi', 'Kishangarh'],
  ['projector-mumbai', 'rohan@example.com', 'electronics', 'Portable mini projector', 'पोर्टेबल मिनी प्रोजेक्टर', 'HDMI mini projector for classroom presentations.', 180, 1500, 'good', 'Mumbai', 'Powai'],
  ['novels-mumbai', 'rohan@example.com', 'books', 'Hindi novel collection', 'हिंदी उपन्यास संग्रह', 'A set of three popular Hindi novels.', 12, 100, 'like_new', 'Mumbai', 'Powai'],
  ['drill-mumbai', 'rohan@example.com', 'tools', 'Cordless drill machine', 'कॉर्डलेस ड्रिल मशीन', 'Cordless drill with charger and two bits.', 90, 1000, 'good', 'Mumbai', 'Andheri East'],
  ['cricket-mumbai', 'rohan@example.com', 'sports', 'Cricket kit', 'क्रिकेट किट', 'Bat, pads, gloves, and a practice ball.', 80, 700, 'fair', 'Mumbai', 'Goregaon'],
  ['tripod-mumbai', 'rohan@example.com', 'others', 'Camera tripod', 'कैमरा ट्राइपॉड', 'Adjustable tripod that fits most small cameras.', 30, 300, 'good', 'Mumbai', 'Bandra'],
  ['arduino-bengaluru', 'priya@example.com', 'lab-equipment', 'Arduino starter kit', 'आर्डुइनो स्टार्टर किट', 'Board, breadboard, jumper wires, and basic sensors.', 60, 600, 'like_new', 'Bengaluru', 'Koramangala'],
  ['monitor-bengaluru', 'priya@example.com', 'electronics', '24-inch monitor', '24-इंच मॉनिटर', 'Full HD monitor with HDMI cable for a study desk.', 120, 1200, 'good', 'Bengaluru', 'Indiranagar'],
  ['novels-bengaluru', 'priya@example.com', 'books', 'Competitive exam books', 'प्रतियोगी परीक्षा की किताबें', 'Current edition practice books for aptitude and reasoning.', 18, 150, 'good', 'Bengaluru', 'Jayanagar'],
  ['football-bengaluru', 'priya@example.com', 'sports', 'Football', 'फुटबॉल', 'Size 5 football for a weekend game.', 20, 200, 'good', 'Bengaluru', 'HSR Layout'],
  ['keyboard-bengaluru', 'priya@example.com', 'electronics', 'USB keyboard and mouse', 'USB कीबोर्ड और माउस', 'Wired keyboard and mouse combo, tested.', 25, 250, 'good', 'Bengaluru', 'Whitefield'],
  ['guitar-jaipur', 'kabir@example.com', 'others', 'Acoustic guitar', 'अकूस्टिक गिटार', 'Beginner-friendly guitar with a soft case.', 100, 900, 'good', 'Jaipur', 'Malviya Nagar'],
  ['drawing-jaipur', 'kabir@example.com', 'stationery', 'Technical drawing set', 'टेक्निकल ड्रॉइंग सेट', 'Geometry instruments and drawing board for class.', 25, 200, 'like_new', 'Jaipur', 'Jagatpura'],
  ['pressure-cooker-jaipur', 'kabir@example.com', 'kitchen', 'Small pressure cooker', 'छोटा प्रेशर कुकर', 'Three-litre cooker, clean and in working condition.', 20, 200, 'good', 'Jaipur', 'Vaishali Nagar'],
  ['powerbank-kolkata', 'ishita@example.com', 'electronics', 'Power bank 20000 mAh', 'पावर बैंक 20000 mAh', 'Fast-charging power bank with USB-C cable.', 30, 350, 'good', 'Kolkata', 'Salt Lake'],
  ['novels-kolkata', 'ishita@example.com', 'books', 'Bengali and English novels', 'बांग्ला और अंग्रेज़ी उपन्यास', 'Choose from a small set of well-kept novels.', 10, 100, 'good', 'Kolkata', 'Jadavpur'],
];

async function seed() {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    for (const [slug, nameEn, nameHi] of categories) {
      await connection.execute(
        `INSERT INTO categories (slug, name_en, name_hi) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_hi = VALUES(name_hi)`,
        [slug, nameEn, nameHi],
      );
    }

    const passwordHash = await bcrypt.hash('Pass@123', 12);
    for (const user of users) {
      await connection.execute(
        `INSERT INTO users (name, email, phone, city, college, password_hash, role, is_verified)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)
         ON DUPLICATE KEY UPDATE name = VALUES(name), phone = VALUES(phone), city = VALUES(city),
          college = VALUES(college), role = VALUES(role), is_verified = 1`,
        [user.name, user.email, user.phone, user.city, user.college, passwordHash, user.role],
      );
    }

    for (const item of items) {
      const [seedKey, ownerEmail, categorySlug, titleEn, titleHi, description, rent, deposit, condition, city, area] = item;
      await connection.execute(
        `INSERT INTO items (seed_key, owner_id, category_id, title_en, title_hi, description,
          rent_per_day, deposit, item_condition, city, area, is_available)
         SELECT ?, u.id, c.id, ?, ?, ?, ?, ?, ?, ?, ?, 1
         FROM users u JOIN categories c ON c.slug = ? WHERE u.email = ?
         ON DUPLICATE KEY UPDATE title_en = VALUES(title_en), title_hi = VALUES(title_hi),
          description = VALUES(description), rent_per_day = VALUES(rent_per_day),
          deposit = VALUES(deposit), item_condition = VALUES(item_condition), city = VALUES(city), area = VALUES(area)`,
        [seedKey, titleEn, titleHi, description, rent, deposit, condition, city, area, categorySlug, ownerEmail],
      );
    }

    await connection.commit();
    console.log(`Seeded ${categories.length} categories, ${users.length} users, and ${items.length} items.`);
    console.log('Demo password for all seed users: Pass@123');
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
    await pool.end();
  }
}

seed().catch((error) => {
  console.error(`Database seed failed: ${error.message}`);
  process.exitCode = 1;
});
