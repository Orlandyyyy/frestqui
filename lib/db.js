// Base de datos de Frestqui (completamente aparte de las otras páginas).
// Dos modos:
//  - MONGODB_URI definido  -> MongoDB (recomendado en Render, los datos no se borran)
//  - sin MONGODB_URI       -> archivos JSON en DATA_DIR (para pruebas o un servidor con disco)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export function newId() {
  return crypto.randomBytes(12).toString('hex');
}

class FileStore {
  constructor(dir) {
    this.dir = dir;
    this.filesDir = path.join(dir, 'files');
    fs.mkdirSync(this.filesDir, { recursive: true });
    this.cache = new Map();
    this.queue = Promise.resolve();
  }
  async init() {}
  _load(col) {
    if (!/^[a-z]+$/.test(col)) throw new Error('colección inválida');
    if (!this.cache.has(col)) {
      const f = path.join(this.dir, col + '.json');
      let data = {};
      try { data = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { data = {}; }
      this.cache.set(col, data);
    }
    return this.cache.get(col);
  }
  _save(col) {
    const data = this._load(col);
    const f = path.join(this.dir, col + '.json');
    const tmp = f + '.' + process.pid + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data));
    fs.renameSync(tmp, f);
  }
  async get(col, id) {
    const d = this._load(col)[id];
    return d ? structuredClone(d) : null;
  }
  async all(col) {
    return Object.values(this._load(col)).map((d) => structuredClone(d));
  }
  async put(col, doc) {
    this._load(col)[doc.id] = structuredClone(doc);
    this._save(col);
    return doc;
  }
  async del(col, id) {
    delete this._load(col)[id];
    this._save(col);
  }
  async counter(name, start) {
    const c = this._load('counters');
    c[name] = { id: name, value: ((c[name] && c[name].value) || start) + 1 };
    this._save('counters');
    return c[name].value;
  }
  async putFile(id, meta, buf) {
    if (!/^[a-f0-9]{24}$/.test(id)) throw new Error('id inválido');
    fs.writeFileSync(path.join(this.filesDir, id), buf);
    await this.put('files', { id, ...meta, size: buf.length });
  }
  async getFile(id) {
    if (!/^[a-f0-9]{24}$/.test(id)) return null;
    const meta = await this.get('files', id);
    if (!meta) return null;
    try { return { meta, buf: fs.readFileSync(path.join(this.filesDir, id)) }; } catch { return null; }
  }
  async delFile(id) {
    if (!/^[a-f0-9]{24}$/.test(id)) return;
    try { fs.unlinkSync(path.join(this.filesDir, id)); } catch { /* ya no existe */ }
    await this.del('files', id);
  }
}

class MongoStore {
  constructor(uri, dbName) { this.uri = uri; this.dbName = dbName; }
  async init() {
    const { MongoClient } = await import('mongodb');
    this.client = new MongoClient(this.uri);
    await this.client.connect();
    this.db = this.client.db(this.dbName);
  }
  _c(col) {
    if (!/^[a-z]+$/.test(col)) throw new Error('colección inválida');
    return this.db.collection(col);
  }
  _out(d) {
    if (!d) return null;
    const { _id, ...rest } = d;
    return { id: _id, ...rest };
  }
  async get(col, id) {
    if (typeof id !== 'string') return null;
    return this._out(await this._c(col).findOne({ _id: id }));
  }
  async all(col) {
    return (await this._c(col).find({}).toArray()).map((d) => this._out(d));
  }
  async put(col, doc) {
    const { id, ...rest } = doc;
    await this._c(col).replaceOne({ _id: id }, rest, { upsert: true });
    return doc;
  }
  async del(col, id) {
    await this._c(col).deleteOne({ _id: id });
  }
  async counter(name, start) {
    const c = this._c('counters');
    await c.updateOne({ _id: name }, { $setOnInsert: { value: start } }, { upsert: true });
    const r = await c.findOneAndUpdate({ _id: name }, { $inc: { value: 1 } }, { returnDocument: 'after' });
    const doc = r && r.value !== undefined && r.value !== null && typeof r.value === 'object' ? r.value : r;
    return doc.value;
  }
  async putFile(id, meta, buf) {
    await this._c('files').replaceOne({ _id: id }, { ...meta, size: buf.length, data: buf }, { upsert: true });
  }
  async getFile(id) {
    if (typeof id !== 'string') return null;
    const d = await this._c('files').findOne({ _id: id });
    if (!d) return null;
    const { data, _id, ...meta } = d;
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(data.buffer);
    return { meta: { id: _id, ...meta }, buf };
  }
  async delFile(id) {
    await this._c('files').deleteOne({ _id: id });
  }
}

export async function openDb() {
  // limpia espacios, saltos de línea y comillas que se cuelan al pegar
  const uri = (process.env.MONGODB_URI || '').trim().replace(/^['"`]+|['"`]+$/g, '').trim();
  if (uri && !/^mongodb(\+srv)?:\/\//.test(uri)) throw new Error('MONGODB_URI no es válido: debe empezar con mongodb+srv:// (revisa lo que pegaste en Render → Environment)');
  const store = uri
    ? new MongoStore(uri, process.env.MONGODB_DB || 'frestqui')
    : new FileStore(process.env.DATA_DIR || path.resolve('data'));
  await store.init();
  console.log(uri ? '[db] Conectado a MongoDB' : '[db] Usando archivos locales en ' + (process.env.DATA_DIR || 'data/'));
  return store;
}
