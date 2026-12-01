import { MongoClient, type Db, type Collection } from "mongodb";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DATABASE || "dzeck";

if (!uri) {
  throw new Error("MONGODB_URI is not set in environment");
}

export interface UserDoc {
  _id: string;
  username: string;
  passwordHash: string;
  createdAt: Date;
}

export interface ConversationDoc {
  _id: string;
  userId: string;
  title: string;
  gatewayChatId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MessageDoc {
  _id: string;
  conversationId: string;
  role: "user" | "assistant" | "system";
  content: string;
  createdAt: Date;
}

declare global {
  var _mongoClientPromise: Promise<MongoClient> | undefined;
}

const client = new MongoClient(uri, {
  serverSelectionTimeoutMS: 15_000,
  appName: "dzeck-web",
});

const clientPromise: Promise<MongoClient> =
  global._mongoClientPromise ?? (global._mongoClientPromise = client.connect());

let indexesReady = false;

async function ensureIndexes(db: Db) {
  if (indexesReady) return;
  await db
    .collection<UserDoc>("users")
    .createIndex({ username: 1 }, { unique: true });
  await db
    .collection<MessageDoc>("messages")
    .createIndex({ conversationId: 1, createdAt: 1 });
  await db
    .collection<ConversationDoc>("conversations")
    .createIndex({ userId: 1, updatedAt: -1 });
  indexesReady = true;
}

export async function getDb(): Promise<Db> {
  const c = await clientPromise;
  const db = c.db(dbName);
  await ensureIndexes(db);
  return db;
}

export async function getUsersCollection(): Promise<Collection<UserDoc>> {
  const db = await getDb();
  return db.collection<UserDoc>("users");
}

export async function getConversationsCollection(): Promise<
  Collection<ConversationDoc>
> {
  const db = await getDb();
  return db.collection<ConversationDoc>("conversations");
}

export async function getMessagesCollection(): Promise<
  Collection<MessageDoc>
> {
  const db = await getDb();
  return db.collection<MessageDoc>("messages");
}
