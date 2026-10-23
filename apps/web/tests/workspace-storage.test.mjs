import assert from 'node:assert/strict';
import test from 'node:test';
import { readWorkspaceRecords } from '../lib/workspace-storage.ts';

function storage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}
const key = 'innovagro.module.clientes.v1';

test('starts empty without generating examples', () => {
  assert.deepEqual(readWorkspaceRecords(storage(), key), []);
});

test('removes recognized demo while preserving manually created clients and a backup', () => {
  const real = { id: 1790000000000, name: 'Santé Agrícola', detail: 'Cadastro manual' };
  const raw = JSON.stringify([{ id: 1, name: 'Santé Agrícola' }, real]);
  const store = storage({ [key]: raw });
  assert.deepEqual(readWorkspaceRecords(store, key), [real]);
  assert.equal(store.getItem(`${key}.before-demo-cleanup.v1`), raw);
  assert.deepEqual(JSON.parse(store.getItem(key)), [real]);
  // Later records must never be filtered by an already applied migration.
  store.setItem(key, JSON.stringify([{ id: 1, name: 'Santé Agrícola' }, real]));
  assert.equal(readWorkspaceRecords(store, key).length, 2);
});

test('removes demo tasks even when moved, preserves new tasks with the same title', () => {
  const key = 'innovagro.projects.board.v2';
  const demo = { id: 101, title: 'Mapear jornada do produtor', project: 'Portal Santé', status: 'done' };
  const real = { ...demo, id: 1790000000000 };
  assert.deepEqual(readWorkspaceRecords(storage({ [key]: JSON.stringify([demo, real]) }), key), [real]);
});

test('preserves modified projects and unknown records', () => {
  const key = 'innovagro.projects.portfolio.v1';
  const demo = { name: 'Portal Santé', client: 'Santé Agrícola', health: 68, progress: 54, due: '02 out', hours: '78%', margin: '31%', tone: 'danger' };
  const modified = { ...demo, client: 'Cliente cadastrado' };
  assert.deepEqual(readWorkspaceRecords(storage({ [key]: JSON.stringify([demo, modified]) }), key), [modified]);
});

test('does not delete malformed data or write when backup fails', () => {
  for (const raw of ['invalid JSON', '{}']) {
    const store = storage({ [key]: raw });
    assert.throws(() => readWorkspaceRecords(store, key));
    assert.equal(store.getItem(key), raw);
  }
  const raw = JSON.stringify([{ id: 1, name: 'Santé Agrícola' }]);
  const store = storage({ [key]: raw });
  store.setItem = () => { throw new Error('Storage unavailable'); };
  assert.throws(() => readWorkspaceRecords(store, key));
  assert.equal(store.getItem(key), raw);
});
