const { MongoClient } = require("mongodb");

let client;
let db;

async function connectToMongo() {
  if (db) return db;

  const uri = String(process.env.MONGODB_URI || "").trim();
  if (!uri) {
    throw new Error("MONGODB_URI is missing in backend/.env");
  }

  const dbName = String(process.env.MONGODB_DB_NAME || "crowd_predictor").trim();
  client = new MongoClient(uri);
  await client.connect();
  db = client.db(dbName);
  return db;
}

function getDb() {
  if (!db) {
    throw new Error("MongoDB is not connected yet");
  }
  return db;
}

function usersCollection() {
  return getDb().collection("users");
}

async function ensureMongoIndexes() {
  const users = usersCollection();
  await users.createIndex({ id: 1 }, { unique: true });
  await users.createIndex({ email: 1 }, { unique: true });
}

module.exports = {
  connectToMongo,
  ensureMongoIndexes,
  usersCollection
};
