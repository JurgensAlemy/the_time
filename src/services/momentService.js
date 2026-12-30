import { db } from './database';

export async function getMoments() {
  return db.moments
    .orderBy('date')
    .reverse()
    .toArray();
}

export async function createMoment(data) {
  return db.moments.add({
    ...data,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  });
}

export async function updateMoment(id, data) {
  return db.moments.update(Number(id), {
    ...data,
    updatedAt: new Date().toISOString()
  });
}

export async function deleteMoment(id) {
  return db.moments.delete(Number(id));
}