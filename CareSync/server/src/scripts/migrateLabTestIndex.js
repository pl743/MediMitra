import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { TestCatalog } from '../models/TestCatalog.js';

async function migrateLabTestIndex() {
  await mongoose.connect(env.MONGODB_URI);
  const collection = TestCatalog.collection;
  const indexes = await collection.indexes();
  const scopedIndexName = 'labId_1_name_1';

  await collection.createIndex(
    { labId: 1, name: 1 },
    {
      name: scopedIndexName,
      unique: true,
      partialFilterExpression: { labId: { $type: 'objectId' } },
    }
  );

  const legacyUniqueNameIndex = indexes.find((index) => (
    index.unique
    && Object.keys(index.key).length === 1
    && index.key.name === 1
  ));
  if (legacyUniqueNameIndex) {
    await collection.dropIndex(legacyUniqueNameIndex.name);
  }
}

try {
  await migrateLabTestIndex();
} finally {
  await mongoose.disconnect();
}
