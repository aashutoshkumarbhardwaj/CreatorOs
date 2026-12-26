const mongoose = require("mongoose");

const COLLECTION_NAME = "expressRateRecords";
let ttlIndexPromise = null;

function ensureTtlIndex(collection) {
  if (!ttlIndexPromise) {
    ttlIndexPromise = collection
      .createIndex({ expirationDate: 1 }, { expireAfterSeconds: 0 })
      .catch(() => {
        ttlIndexPromise = null;
      });
  }
  return ttlIndexPromise;
}

/**
 * Shared Mongoose-backed store for express-rate-limit v8.
 * Reuses the application's single MongoDB connection pool instead of opening
 * one separate MongoClient connection per limiter (rate-limit-mongo opened 13).
 */
class SharedMongoRateLimitStore {
  constructor(windowMs) {
    this.windowMs = windowMs;
    this.prefix = "";
  }

  init(options) {
    this.windowMs = options.windowMs || this.windowMs;
  }

  _collection() {
    if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
      return null;
    }
    const collection = mongoose.connection.db.collection(COLLECTION_NAME);
    ensureTtlIndex(collection);
    return collection;
  }

  async increment(key) {
    const collection = this._collection();
    const resetTime = new Date(Date.now() + this.windowMs);
    if (!collection) {
      return { totalHits: 1, resetTime };
    }

    try {
      const result = await collection.findOneAndUpdate(
        { _id: key },
        {
          $inc: { counter: 1 },
          $setOnInsert: { expirationDate: resetTime },
        },
        { upsert: true, returnDocument: "after" },
      );
      const doc = result?.value ?? result;
      return {
        totalHits: doc?.counter ?? 1,
        resetTime: doc?.expirationDate ? new Date(doc.expirationDate) : resetTime,
      };
    } catch (err) {
      if (err && err.code === 11000) {
        return this.increment(key);
      }
      throw err;
    }
  }

  async decrement(key) {
    const collection = this._collection();
    if (!collection) return;
    await collection.updateOne({ _id: key, counter: { $gt: 0 } }, { $inc: { counter: -1 } });
  }

  async resetKey(key) {
    const collection = this._collection();
    if (!collection) return;
    await collection.deleteOne({ _id: key });
  }
}

module.exports = { SharedMongoRateLimitStore, COLLECTION_NAME };
